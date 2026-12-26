// NEO Macro Recorder: the native half.
// The window is a WebView2 page (ui/). This file does what a page can't: it
// records the keyboard and mouse, plays a macro back, listens for the hotkeys,
// picks a spot on the screen and keeps the files. The two sides talk in plain
// strings, "name|value|value". What a macro looks like is in ui/macro.js.
#define NOMINMAX
#include <windows.h>
#include <windowsx.h>
#include <dwmapi.h>
#include <shellapi.h>
#include <shlobj.h>
#include <timeapi.h>
#include <wincrypt.h>
#include <algorithm>
#include <atomic>
#include <cmath>
#include <set>
#include <string>
#include <thread>
#include <utility>
#include <vector>
#include "WebView2.h"
#include "resource.h"

using std::wstring;

namespace {

constexpr wchar_t kClass[] = L"NeoMacroRecorder", kTipClass[] = L"NeoMacroRecorderTip", kPillClass[] = L"NeoMacroRecorderPill", kTitle[] = L"NEO Macro Recorder";
constexpr int kWidth = 960, kHeight = 690;   // at 100% scaling
constexpr UINT WM_APP_FINISHED = WM_APP + 1, WM_APP_PICKED = WM_APP + 2, WM_APP_SHOW = WM_APP + 3, WM_APP_STOP = WM_APP + 4;
enum { TIMER_PROGRESS = 1, TIMER_REVEAL = 2, TIMER_TIP = 3 };
enum { HOTKEY_RECORD, HOTKEY_PLAY, HOTKEY_STOP, HOTKEY_COUNT, HOTKEY_CANCEL_PICK };
constexpr ULONG_PTR kOurs = 0x4E454F4D;      // marks input that this app sends
constexpr size_t kMaxEvents = 1000000;       // hours of recording; keeps a forgotten one from filling the memory

HWND g_window = nullptr;
ICoreWebView2Controller* g_controller = nullptr;
ICoreWebView2* g_web = nullptr;
bool g_pageReady = false;

enum class Mode { idle, recording, playing };
Mode g_mode = Mode::idle;                    // window thread only
bool g_wasOpen = false, g_wasInFront = false; // bring the window back afterwards

long long Ticks() { LARGE_INTEGER t; QueryPerformanceCounter(&t); return t.QuadPart; }
long long PerMs() { static const long long perMs = [] { LARGE_INTEGER f; QueryPerformanceFrequency(&f); return f.QuadPart / 1000; }(); return perMs; }

void Tell(const wstring& message) { if (g_web) g_web->PostWebMessageAsString(message.c_str()); }

// ---------------------------------------------------------------- watching the keyboard and mouse

struct Hotkey { UINT mods = 0, vk = 0; };
Hotkey g_hotkeys[HOTKEY_COUNT];

enum class Movement { screen, camera, off };
Movement g_movement = Movement::screen;

// Everything below is set before the watching thread starts and read after it ended,
// except the atomics.
struct Watch {
  std::thread thread;
  DWORD threadId = 0;
  HANDLE ready = nullptr;
  bool record = false;
  Movement movement = Movement::screen;
  Hotkey hotkeys[HOTKEY_COUNT];
  bool hotkeyDown[HOTKEY_COUNT] = {};        // still held from starting; must be let go before it can stop
  long long start = 0, lastMove = 0;
  wstring events;
  std::atomic<size_t> count{0};
  POINT pending{};                           // a movement not written down yet
  bool hasPending = false;
  std::set<int> ignored;                     // mouse buttons that went down on our own window
} g_watch;

long long WatchMs() { return (Ticks() - g_watch.start) / PerMs(); }

void Write(const wstring& event) {
  if (g_watch.count >= kMaxEvents) { PostMessageW(g_window, WM_APP_STOP, 0, 0); return; }
  if (!g_watch.events.empty()) g_watch.events += L';';
  g_watch.events += event;
  g_watch.count++;
}

wstring Join(std::initializer_list<long long> numbers) {
  wstring out;
  for (long long n : numbers) { out += L','; out += std::to_wstring(n); }
  return out;
}

void WritePending(long long now) {
  if (!g_watch.hasPending) return;
  g_watch.hasPending = false; g_watch.lastMove = now;
  Write((g_watch.movement == Movement::camera ? L"L" : L"M") + Join({now, g_watch.pending.x, g_watch.pending.y}));
}

bool Held(int vk) { return (GetAsyncKeyState(vk) & 0x8000) != 0; }
bool ModsHeld(UINT mods) {
  return (!(mods & MOD_ALT) || Held(VK_MENU)) && (!(mods & MOD_CONTROL) || Held(VK_CONTROL)) && (!(mods & MOD_SHIFT) || Held(VK_SHIFT));
}

LRESULT CALLBACK KeyboardHook(int code, WPARAM message, LPARAM data) {
  const auto& key = *reinterpret_cast<KBDLLHOOKSTRUCT*>(data);
  if (code != HC_ACTION || key.dwExtraInfo == kOurs) return CallNextHookEx(nullptr, code, message, data);
  const bool down = message == WM_KEYDOWN || message == WM_SYSKEYDOWN;
  // Any hotkey stops. Looked for here and not only with RegisterHotKey, because that one
  // misses F8 while Shift or Ctrl is held, by the macro or by the player.
  bool isHotkey = false;
  for (int i = 0; i < HOTKEY_COUNT; i++) {
    const Hotkey& h = g_watch.hotkeys[i];
    if (!h.vk || h.vk != key.vkCode) continue;
    if (!down) { if (g_watch.hotkeyDown[i]) { g_watch.hotkeyDown[i] = false; isHotkey = true; } continue; }
    if (g_watch.hotkeyDown[i]) { isHotkey = true; continue; }
    if (!ModsHeld(h.mods)) continue;
    g_watch.hotkeyDown[i] = isHotkey = true;
    PostMessageW(g_window, WM_APP_STOP, 0, 0);
  }
  if (isHotkey) return down ? 1 : CallNextHookEx(nullptr, code, message, data);
  if (g_watch.record) {
    const long long now = WatchMs();
    WritePending(now);
    Write(L"K" + Join({now, static_cast<long long>(key.vkCode), static_cast<long long>(key.scanCode), key.flags & LLKHF_EXTENDED ? 1 : 0, down ? 1 : 0}));
  }
  return CallNextHookEx(nullptr, code, message, data);
}

LRESULT CALLBACK RecordMouse(int code, WPARAM message, LPARAM data) {
  const auto& mouse = *reinterpret_cast<MSLLHOOKSTRUCT*>(data);
  if (code != HC_ACTION || mouse.dwExtraInfo == kOurs) return CallNextHookEx(nullptr, code, message, data);
  const long long now = WatchMs();
  int button = -1; bool down = false;
  switch (message) {
    case WM_LBUTTONDOWN: down = true; [[fallthrough]];
    case WM_LBUTTONUP: button = 0; break;
    case WM_RBUTTONDOWN: down = true; [[fallthrough]];
    case WM_RBUTTONUP: button = 1; break;
    case WM_MBUTTONDOWN: down = true; [[fallthrough]];
    case WM_MBUTTONUP: button = 2; break;
    case WM_XBUTTONDOWN: down = true; [[fallthrough]];
    case WM_XBUTTONUP: button = HIWORD(mouse.mouseData) == XBUTTON2 ? 4 : 3; break;
    case WM_MOUSEMOVE:
      if (g_watch.movement == Movement::screen) {
        // 125 positions a second is as smooth as a mouse needs; gaming mice send up to 8000.
        g_watch.pending = mouse.pt; g_watch.hasPending = true;
        if (now - g_watch.lastMove >= 8) WritePending(now);
      }
      break;
  }
  const bool camera = g_watch.movement == Movement::camera;   // the game holds the pointer, so its place means nothing
  if (button >= 0) {
    if (down) {
      const HWND at = WindowFromPoint(mouse.pt);
      if (at && GetAncestor(at, GA_ROOT) == g_window) g_watch.ignored.insert(button);
    }
    if (!g_watch.ignored.count(button)) {
      WritePending(now);
      wstring event = L"B" + Join({now, button, down ? 1 : 0});
      if (!camera) event += Join({mouse.pt.x, mouse.pt.y});
      Write(event);
    } else if (!down) g_watch.ignored.erase(button);
  } else if (message == WM_MOUSEWHEEL || message == WM_MOUSEHWHEEL) {
    WritePending(now);
    wstring event = L"W" + Join({now, static_cast<short>(HIWORD(mouse.mouseData)), message == WM_MOUSEHWHEEL ? 1 : 0});
    if (!camera) event += Join({mouse.pt.x, mouse.pt.y});
    Write(event);
  }
  return CallNextHookEx(nullptr, code, message, data);
}

// Games turn the camera with raw mouse movement, not with where the pointer is.
void RecordRaw(HRAWINPUT handle) {
  RAWINPUT raw{}; UINT size = sizeof(raw);
  if (GetRawInputData(handle, RID_INPUT, &raw, &size, sizeof(RAWINPUTHEADER)) == static_cast<UINT>(-1)) return;
  if (raw.header.dwType != RIM_TYPEMOUSE || (raw.data.mouse.usFlags & MOUSE_MOVE_ABSOLUTE)) return;
  if (!raw.data.mouse.lLastX && !raw.data.mouse.lLastY) return;
  const long long now = WatchMs();
  if (!g_watch.hasPending) g_watch.pending = {0, 0};
  g_watch.pending.x += raw.data.mouse.lLastX; g_watch.pending.y += raw.data.mouse.lLastY;
  g_watch.hasPending = true;
  if (now - g_watch.lastMove >= 8) WritePending(now);
}

// The hooks have their own thread, so a busy window never makes the mouse stutter.
void WatchLoop() {
  SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_TIME_CRITICAL);
  HINSTANCE instance = GetModuleHandleW(nullptr);
  MSG m; PeekMessageW(&m, nullptr, 0, 0, PM_NOREMOVE);         // makes the message queue, so WM_QUIT can't get lost
  HWND raw = nullptr;
  if (g_watch.record && g_watch.movement == Movement::camera) {
    raw = CreateWindowExW(0, L"STATIC", L"", 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, instance, nullptr);
    const RAWINPUTDEVICE device{1, 2, RIDEV_INPUTSINK, raw};    // generic desktop, mouse
    RegisterRawInputDevices(&device, 1, sizeof(device));
  }
  HHOOK keyboard = SetWindowsHookExW(WH_KEYBOARD_LL, KeyboardHook, instance, 0);
  HHOOK mouse = g_watch.record ? SetWindowsHookExW(WH_MOUSE_LL, RecordMouse, instance, 0) : nullptr;
  g_watch.threadId = GetCurrentThreadId();
  SetEvent(g_watch.ready);
  while (GetMessageW(&m, nullptr, 0, 0) > 0) {
    if (m.message == WM_INPUT) RecordRaw(reinterpret_cast<HRAWINPUT>(m.lParam));
    DispatchMessageW(&m);
  }
  if (keyboard) UnhookWindowsHookEx(keyboard);
  if (mouse) UnhookWindowsHookEx(mouse);
  if (raw) {
    const RAWINPUTDEVICE device{1, 2, RIDEV_REMOVE, nullptr};
    RegisterRawInputDevices(&device, 1, sizeof(device));
    DestroyWindow(raw);
  }
}

void StartWatching(bool record) {
  g_watch.record = record; g_watch.movement = g_movement;
  for (int i = 0; i < HOTKEY_COUNT; i++) { g_watch.hotkeys[i] = g_hotkeys[i]; g_watch.hotkeyDown[i] = g_hotkeys[i].vk && Held(static_cast<int>(g_hotkeys[i].vk)); }
  g_watch.events.clear(); g_watch.count = 0; g_watch.hasPending = false; g_watch.lastMove = -1000; g_watch.ignored.clear();
  g_watch.start = Ticks();
  ResetEvent(g_watch.ready);
  g_watch.thread = std::thread(WatchLoop);
  WaitForSingleObject(g_watch.ready, INFINITE);
}

void StopWatching() {
  if (!g_watch.thread.joinable()) return;
  PostThreadMessageW(g_watch.threadId, WM_QUIT, 0, 0);
  g_watch.thread.join();
}

// ---------------------------------------------------------------- playing

struct Event { double at = 0; wchar_t type = L'N'; int count = 0; int v[5] = {}; };   // at = ms from the start of the loop
struct Program { std::vector<Event> events; double length = 0, speed = 1; long long loops = 1, gapMs = 0; };

Program g_program;
std::thread g_player;
HANDLE g_stop = nullptr;
std::atomic<long long> g_loop{0};
std::atomic<int> g_playedMs{0};
wstring g_debug;

// "wait,type,number,number;..." as made by toProgram in ui/macro.js
std::vector<Event> ParseEvents(const wstring& text, double& length) {
  std::vector<Event> out; double at = 0;
  const wchar_t* p = text.c_str();
  while (*p) {
    wchar_t* end; Event e;
    at += static_cast<double>(std::max(0LL, wcstoll(p, &end, 10)));
    if (end == p || *end != L',' || !end[1]) break;
    e.at = at; e.type = end[1]; p = end + 2;
    while (*p == L',' && e.count < 5) { e.v[e.count++] = static_cast<int>(wcstol(p + 1, &end, 10)); p = end; }
    out.push_back(e);
    while (*p && *p != L';') p++;
    if (*p) p++;
  }
  length = at;
  return out;
}

class Player {
 public:
  void Do(const Event& e) {
    switch (e.type) {
      case L'K': if (e.count == 4) Key(e.v[0], e.v[1], e.v[2] != 0, e.v[3] != 0); break;
      case L'B': if (e.count >= 2) { if (e.count == 4) MoveTo(e.v[2], e.v[3]); Button(e.v[0], e.v[1] != 0); } break;
      case L'M': if (e.count == 2) MoveTo(e.v[0], e.v[1]); break;
      case L'L': if (e.count == 2) Mouse(MOUSEEVENTF_MOVE, e.v[0], e.v[1], 0); break;
      case L'W': if (e.count >= 2) { if (e.count == 4) MoveTo(e.v[2], e.v[3]); Mouse(e.v[1] ? MOUSEEVENTF_HWHEEL : MOUSEEVENTF_WHEEL, 0, 0, static_cast<DWORD>(e.v[0])); } break;
    }
  }
  // Nothing may stay pressed when a macro is stopped halfway.
  void LetGo() {
    for (const auto& [vk, how] : std::exchange(keys_, {})) Key(vk, how.first, how.second, false);
    for (int button : std::exchange(buttons_, {})) Button(button, false);
  }

 private:
  static void Mouse(DWORD flags, int x, int y, DWORD data) {
    INPUT i{}; i.type = INPUT_MOUSE;
    i.mi.dx = x; i.mi.dy = y; i.mi.mouseData = data; i.mi.dwFlags = flags; i.mi.dwExtraInfo = kOurs;
    SendInput(1, &i, sizeof(i));
  }
  static void MoveTo(int x, int y) {
    POINT now{};
    if (GetCursorPos(&now) && now.x == x && now.y == y) return;
    const long long left = GetSystemMetrics(SM_XVIRTUALSCREEN), top = GetSystemMetrics(SM_YVIRTUALSCREEN);
    const long long w = std::max(1, GetSystemMetrics(SM_CXVIRTUALSCREEN)), h = std::max(1, GetSystemMetrics(SM_CYVIRTUALSCREEN));
    // Rounded up, because Windows rounds down when it turns these 65536ths back into pixels.
    const auto part = [](long long at, long long size) { return static_cast<int>((std::clamp(at, 0LL, size - 1) * 65536 + size - 1) / size); };
    Mouse(MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK, part(x - left, w), part(y - top, h), 0);
    if (GetCursorPos(&now) && (now.x != x || now.y != y)) SetCursorPos(x, y);
  }
  void Button(int button, bool down) {
    static const DWORD press[] = {MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_XDOWN, MOUSEEVENTF_XDOWN};
    static const DWORD release[] = {MOUSEEVENTF_LEFTUP, MOUSEEVENTF_RIGHTUP, MOUSEEVENTF_MIDDLEUP, MOUSEEVENTF_XUP, MOUSEEVENTF_XUP};
    if (button < 0 || button > 4) return;
    if (down) buttons_.insert(button); else buttons_.erase(button);
    // SendInput presses physical buttons, so undo the "swap mouse buttons" setting.
    if (button < 2 && GetSystemMetrics(SM_SWAPBUTTON)) button = 1 - button;
    Mouse(down ? press[button] : release[button], 0, 0, button == 3 ? XBUTTON1 : button == 4 ? XBUTTON2 : 0);
  }
  void Key(int vk, int scan, bool extended, bool down) {
    if (vk <= 0 || vk > 254) return;
    INPUT i{}; i.type = INPUT_KEYBOARD; i.ki.dwExtraInfo = kOurs;
    if (vk == VK_PACKET) { i.ki.wScan = static_cast<WORD>(scan); i.ki.dwFlags = KEYEVENTF_UNICODE; }   // typed by a program, not a key
    else {
      // Both numbers: programs read the key, games read the place on the keyboard.
      if (!scan) scan = static_cast<int>(MapVirtualKeyW(static_cast<UINT>(vk), MAPVK_VK_TO_VSC) & 0xFF);
      i.ki.wVk = static_cast<WORD>(vk); i.ki.wScan = static_cast<WORD>(scan);
      if (extended) i.ki.dwFlags |= KEYEVENTF_EXTENDEDKEY;
    }
    if (!down) i.ki.dwFlags |= KEYEVENTF_KEYUP;
    SendInput(1, &i, sizeof(i));
    const std::pair<int, std::pair<int, bool>> held{vk, {scan, extended}};
    if (down) keys_.insert(held); else keys_.erase(held);
  }
  std::set<std::pair<int, std::pair<int, bool>>> keys_;
  std::set<int> buttons_;
};

// Waits until `when`; false if it was stopped first.
bool WaitUntil(HANDLE timer, long long when) {
  for (;;) {
    const long long left = when - Ticks();
    if (left <= 0) return WaitForSingleObject(g_stop, 0) == WAIT_TIMEOUT;
    LARGE_INTEGER due; due.QuadPart = -std::max(1LL, left * 10000 / PerMs());
    SetWaitableTimer(timer, &due, 0, nullptr, nullptr, FALSE);
    HANDLE waits[] = {g_stop, timer};
    if (WaitForMultipleObjects(2, waits, FALSE, INFINITE) == WAIT_OBJECT_0) return false;
  }
}

void PlayLoop(Program program, int leadMs) {
  SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_HIGHEST);
  timeBeginPeriod(1);
  HANDLE timer = CreateWaitableTimerExW(nullptr, nullptr, CREATE_WAITABLE_TIMER_HIGH_RESOLUTION, TIMER_ALL_ACCESS);
  if (!timer) timer = CreateWaitableTimerExW(nullptr, nullptr, 0, TIMER_ALL_ACCESS);   // before Windows 10 1803
  const double perMs = static_cast<double>(PerMs()), scale = perMs / program.speed;
  Player player;
  bool go = WaitUntil(timer, Ticks() + leadMs * PerMs());
  // A Ctrl still held from the hotkey would turn the macro's C into Ctrl+C.
  for (int i = 0; go && i < 100 && (Held(VK_CONTROL) || Held(VK_MENU) || Held(VK_SHIFT)); i++) go = WaitUntil(timer, Ticks() + 20 * PerMs());
  long long start = Ticks();
  while (go) {
    g_loop = g_loop + 1;
    for (const Event& e : program.events) {
      // Counting from the start of the loop, not from the last step, keeps the timing exact.
      const long long when = start + static_cast<long long>(e.at * scale), late = Ticks() - when;
      if (late > 250 * PerMs()) start += late;       // the PC slept or froze: carry on, don't rush
      if (!WaitUntil(timer, when)) { go = false; break; }
      const long long a = Ticks(); player.Do(e); const long long b = Ticks();
      if (g_loop < 4 && (e.type != L'M' || a - when > 5 * PerMs() || b - a > 5 * PerMs())) g_debug += L' ' + wstring(1, e.type) + std::to_wstring((a - when) * 10 / PerMs()) + L'/' + std::to_wstring((b - a) * 10 / PerMs());
      g_playedMs = static_cast<int>(std::min(e.at, 2e9));
    }
    if (!go || (program.loops && g_loop >= program.loops)) break;
    // At least 1 ms, so an endless macro without any waits can't choke the PC.
    start += static_cast<long long>(program.length * scale + static_cast<double>(std::max(1LL, program.gapMs)) * perMs);
    go = WaitUntil(timer, start);
  }
  player.LetGo();
  CloseHandle(timer);
  timeEndPeriod(1);
  PostMessageW(g_window, WM_APP_FINISHED, 0, 0);
}

// ---------------------------------------------------------------- picking a location

HWND g_tip = nullptr;
HHOOK g_hook = nullptr;
POINT g_picked{};
UINT g_waitForUp = 0;      // the button-up that ends the pick
bool g_pickCancelled = false;
wstring g_tipHint;

LRESULT CALLBACK MouseHook(int code, WPARAM message, LPARAM data) {
  if (code == HC_ACTION) {
    const POINT p = reinterpret_cast<MSLLHOOKSTRUCT*>(data)->pt;
    if (g_waitForUp) {
      if (message == g_waitForUp) { g_waitForUp = 0; PostMessageW(g_window, WM_APP_PICKED, !g_pickCancelled, 0); return 1; }
    } else if (message == WM_LBUTTONDOWN || message == WM_RBUTTONDOWN) {
      g_picked = p;
      g_pickCancelled = message == WM_RBUTTONDOWN;
      g_waitForUp = message == WM_LBUTTONDOWN ? WM_LBUTTONUP : WM_RBUTTONUP;
      return 1;             // the click only picks, nothing below it gets pressed
    }
  }
  return CallNextHookEx(nullptr, code, message, data);
}

// NEO Pixel 8 at 16px, rounded down so each of its pixels covers whole screen pixels.
HFONT TipFont(UINT dpi) {
  return CreateFontW(-8 * static_cast<int>(dpi * 2 / 96), 0, 0, 0, FW_NORMAL, 0, 0, 0, DEFAULT_CHARSET, 0, 0, NONANTIALIASED_QUALITY, 0, L"NEO Pixel 8");
}

void MoveTip() {
  POINT p; if (!GetCursorPos(&p)) return;
  const UINT dpi = GetDpiForWindow(g_tip);
  HDC dc = GetDC(g_tip); HFONT font = TipFont(dpi); HGDIOBJ old = SelectObject(dc, font);
  SIZE hint{}; GetTextExtentPoint32W(dc, g_tipHint.c_str(), static_cast<int>(g_tipHint.size()), &hint);
  SelectObject(dc, old); DeleteObject(font); ReleaseDC(g_tip, dc);
  const int w = std::max<int>(hint.cx, MulDiv(150, dpi, 96)) + MulDiv(28, dpi, 96), h = MulDiv(58, dpi, 96), gap = MulDiv(18, dpi, 96);
  MONITORINFO monitor{}; monitor.cbSize = sizeof(monitor); GetMonitorInfoW(MonitorFromPoint(p, MONITOR_DEFAULTTONEAREST), &monitor);
  const int x = p.x + gap + w > monitor.rcMonitor.right ? p.x - gap - w : p.x + gap;
  const int y = p.y + gap + h > monitor.rcMonitor.bottom ? p.y - gap - h : p.y + gap;
  SetWindowPos(g_tip, HWND_TOPMOST, x, y, w, h, SWP_NOACTIVATE | SWP_SHOWWINDOW);
  InvalidateRect(g_tip, nullptr, FALSE);
}

void PaintTip(HWND tip) {
  PAINTSTRUCT ps; HDC screen = BeginPaint(tip, &ps);
  RECT r; GetClientRect(tip, &r);
  HDC dc = CreateCompatibleDC(screen); HBITMAP bitmap = CreateCompatibleBitmap(screen, r.right, r.bottom); HGDIOBJ oldBitmap = SelectObject(dc, bitmap);
  HBRUSH back = CreateSolidBrush(RGB(20, 23, 34)); FillRect(dc, &r, back); DeleteObject(back);
  SetBkMode(dc, TRANSPARENT);
  const UINT dpi = GetDpiForWindow(tip); const int pad = MulDiv(14, dpi, 96);
  POINT p{}; GetCursorPos(&p);
  const wstring where = L"X " + std::to_wstring(p.x) + L"    Y " + std::to_wstring(p.y);
  HFONT font = TipFont(dpi);
  HGDIOBJ oldFont = SelectObject(dc, font); SetTextColor(dc, RGB(168, 199, 250));
  TextOutW(dc, pad, MulDiv(8, dpi, 96), where.c_str(), static_cast<int>(where.size()));
  SetTextColor(dc, RGB(170, 176, 184));
  TextOutW(dc, pad, MulDiv(32, dpi, 96), g_tipHint.c_str(), static_cast<int>(g_tipHint.size()));
  BitBlt(screen, 0, 0, r.right, r.bottom, dc, 0, 0, SRCCOPY);
  SelectObject(dc, oldFont); DeleteObject(font);
  SelectObject(dc, oldBitmap); DeleteObject(bitmap); DeleteDC(dc);
  EndPaint(tip, &ps);
}

LRESULT CALLBACK TipProc(HWND tip, UINT message, WPARAM w, LPARAM l) {
  switch (message) {
    case WM_TIMER: MoveTip(); return 0;
    case WM_PAINT: PaintTip(tip); return 0;
    case WM_NCHITTEST: return HTTRANSPARENT;
  }
  return DefWindowProcW(tip, message, w, l);
}

void RoundCorners(HWND window) {   // Windows 11; older versions ignore it
  const int round = 2; const BOOL dark = TRUE;
  const COLORREF border = RGB(58, 62, 78);
  DwmSetWindowAttribute(window, 33 /*WINDOW_CORNER_PREFERENCE*/, &round, sizeof(round));
  DwmSetWindowAttribute(window, 20 /*USE_IMMERSIVE_DARK_MODE*/, &dark, sizeof(dark));
  DwmSetWindowAttribute(window, 34 /*BORDER_COLOR*/, &border, sizeof(border));
}

void StartPicking(const wstring& hint) {
  if (g_hook || g_mode != Mode::idle) return;
  HINSTANCE instance = GetModuleHandleW(nullptr);
  g_waitForUp = 0; g_pickCancelled = false; g_tipHint = hint;
  g_hook = SetWindowsHookExW(WH_MOUSE_LL, MouseHook, instance, 0);
  if (!g_hook) return;
  RegisterHotKey(g_window, HOTKEY_CANCEL_PICK, MOD_NOREPEAT, VK_ESCAPE);
  g_tip = CreateWindowExW(WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TRANSPARENT | WS_EX_LAYERED, kTipClass, L"", WS_POPUP, 0, 0, 10, 10, nullptr, nullptr, instance, nullptr);
  SetLayeredWindowAttributes(g_tip, 0, 245, LWA_ALPHA);
  RoundCorners(g_tip);
  ShowWindow(g_window, SW_MINIMIZE);   // out of the way of what's being picked
  MoveTip();
  SetTimer(g_tip, TIMER_TIP, 15, nullptr);
}

void EndPicking(bool picked) {
  if (!g_hook) return;
  UnhookWindowsHookEx(g_hook); g_hook = nullptr;
  UnregisterHotKey(g_window, HOTKEY_CANCEL_PICK);
  DestroyWindow(g_tip); g_tip = nullptr;
  ShowWindow(g_window, SW_RESTORE); SetForegroundWindow(g_window);
  if (picked) Tell(L"picked|" + std::to_wstring(g_picked.x) + L"|" + std::to_wstring(g_picked.y));
}

// ---------------------------------------------------------------- the small sign at the top of the screen

HWND g_pill = nullptr;
wstring g_pillText, g_pillHint;

wstring Clock(long long ms) {
  wchar_t text[32]; const long long s = ms / 1000;
  swprintf_s(text, L"%02lld:%02lld", s / 60, s % 60);
  return text;
}

int TextWidth(HDC dc, const wstring& text) { SIZE size{}; GetTextExtentPoint32W(dc, text.c_str(), static_cast<int>(text.size()), &size); return size.cx; }

void PlacePill() {
  if (!g_pill) return;
  g_pillText = g_mode == Mode::recording ? L"REC " + Clock(WatchMs())
    : L"PLAY " + std::to_wstring(std::max(1LL, g_loop.load())) + (g_program.loops ? L"/" + std::to_wstring(g_program.loops) : L"");
  const UINT dpi = GetDpiForWindow(g_pill);
  HDC dc = GetDC(g_pill); HFONT font = TipFont(dpi); HGDIOBJ old = SelectObject(dc, font);
  const int w = TextWidth(dc, g_pillText) + TextWidth(dc, g_pillHint) + MulDiv(66, dpi, 96);
  SelectObject(dc, old); DeleteObject(font); ReleaseDC(g_pill, dc);
  MONITORINFO monitor{}; monitor.cbSize = sizeof(monitor); GetMonitorInfoW(MonitorFromWindow(g_pill, MONITOR_DEFAULTTOPRIMARY), &monitor);
  const RECT& r = monitor.rcMonitor;
  SetWindowPos(g_pill, HWND_TOPMOST, r.left + (r.right - r.left - w) / 2, r.top + MulDiv(10, dpi, 96), w, MulDiv(36, dpi, 96), SWP_NOACTIVATE | SWP_SHOWWINDOW);
  InvalidateRect(g_pill, nullptr, FALSE);
}

void PaintPill(HWND pill) {
  PAINTSTRUCT ps; HDC screen = BeginPaint(pill, &ps);
  RECT r; GetClientRect(pill, &r);
  HDC dc = CreateCompatibleDC(screen); HBITMAP bitmap = CreateCompatibleBitmap(screen, r.right, r.bottom); HGDIOBJ oldBitmap = SelectObject(dc, bitmap);
  HBRUSH back = CreateSolidBrush(RGB(20, 23, 34)); FillRect(dc, &r, back); DeleteObject(back);
  const UINT dpi = GetDpiForWindow(pill); const int size = MulDiv(10, dpi, 96), left = MulDiv(14, dpi, 96), top = (r.bottom - size) / 2;
  const bool recording = g_mode == Mode::recording;
  HBRUSH colour = CreateSolidBrush(recording ? RGB(255, 90, 95) : RGB(109, 213, 140));
  HGDIOBJ oldBrush = SelectObject(dc, colour), oldPen = SelectObject(dc, GetStockObject(NULL_PEN));
  if (recording) { if (WatchMs() / 500 % 2 == 0) Ellipse(dc, left, top, left + size + 1, top + size + 1); }
  else { const POINT play[] = {{left, top}, {left + size, top + size / 2}, {left, top + size}}; Polygon(dc, play, 3); }
  SelectObject(dc, oldBrush); SelectObject(dc, oldPen); DeleteObject(colour);
  HFONT font = TipFont(dpi); HGDIOBJ oldFont = SelectObject(dc, font);
  SetBkMode(dc, TRANSPARENT);
  TEXTMETRICW metric{}; GetTextMetricsW(dc, &metric);
  const int y = (r.bottom - metric.tmHeight) / 2, x = left + size + MulDiv(10, dpi, 96);
  SetTextColor(dc, RGB(230, 231, 234)); TextOutW(dc, x, y, g_pillText.c_str(), static_cast<int>(g_pillText.size()));
  const wstring hint = g_pillHint;
  SetTextColor(dc, RGB(168, 199, 250)); TextOutW(dc, r.right - left - TextWidth(dc, hint), y, hint.c_str(), static_cast<int>(hint.size()));
  BitBlt(screen, 0, 0, r.right, r.bottom, dc, 0, 0, SRCCOPY);
  SelectObject(dc, oldFont); DeleteObject(font);
  SelectObject(dc, oldBitmap); DeleteObject(bitmap); DeleteDC(dc);
  EndPaint(pill, &ps);
}

LRESULT CALLBACK PillProc(HWND pill, UINT message, WPARAM w, LPARAM l) {
  switch (message) {
    case WM_PAINT: PaintPill(pill); return 0;
    case WM_NCHITTEST: return HTTRANSPARENT;
  }
  return DefWindowProcW(pill, message, w, l);
}

// ---------------------------------------------------------------- start and stop

// The window goes away while a macro is recorded or played, so it can't be in the way of a click.
void Begin(Mode mode) {
  g_mode = mode;
  g_wasOpen = !IsIconic(g_window) && IsWindowVisible(g_window);
  g_wasInFront = g_wasOpen && GetForegroundWindow() == g_window;
  Tell(mode == Mode::recording ? L"mode|recording" : L"mode|playing");
  RECT at; GetWindowRect(g_window, &at);
  if (g_wasOpen) ShowWindow(g_window, g_wasInFront ? SW_MINIMIZE : SW_SHOWMINNOACTIVE);
  g_pill = CreateWindowExW(WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TRANSPARENT | WS_EX_LAYERED, kPillClass, L"", WS_POPUP, g_wasOpen ? at.left : 0, g_wasOpen ? at.top : 0, 10, 10, nullptr, nullptr, GetModuleHandleW(nullptr), nullptr);
  SetLayeredWindowAttributes(g_pill, 0, 235, LWA_ALPHA);
  RoundCorners(g_pill);
}

void End() {
  KillTimer(g_window, TIMER_PROGRESS);
  g_mode = Mode::idle;
  if (g_pill) { DestroyWindow(g_pill); g_pill = nullptr; }
  if (g_wasOpen) ShowWindow(g_window, SW_SHOWNOACTIVATE);   // back, without taking the keyboard from what is being used
  if (g_wasInFront)                                         // and on top, unless it was behind something, like a game
    for (HWND place : {HWND_TOPMOST, HWND_NOTOPMOST}) SetWindowPos(g_window, place, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
}

void Record() {
  if (g_mode != Mode::idle || g_hook) return;
  Begin(Mode::recording);
  StartWatching(true);
  PlacePill();
  SetTimer(g_window, TIMER_PROGRESS, 100, nullptr);
}

void Play() {
  if (g_mode != Mode::idle || g_hook) return;
  if (g_program.events.size() < 2) { Tell(L"empty"); return; }
  if (g_player.joinable()) g_player.join();
  Begin(Mode::playing);
  g_loop = 0; g_playedMs = 0;
  ResetEvent(g_stop);
  StartWatching(false);
  PlacePill();
  SetTimer(g_window, TIMER_PROGRESS, 100, nullptr);
  g_player = std::thread(PlayLoop, g_program, g_wasOpen ? 450 : 0);   // give the window below time to come forward
}

void Stop() {
  if (g_mode == Mode::playing) SetEvent(g_stop);
  if (g_mode != Mode::recording) return;
  const long long total = WatchMs();
  StopWatching();
  End();
  Tell(L"recorded|" + std::to_wstring(total) + L"|" + g_watch.events);
  g_watch.events.clear(); g_watch.events.shrink_to_fit();
}

void Finished() {
  if (g_player.joinable()) g_player.join();
  StopWatching();
  End();
  Tell(L"debug|" + g_debug); g_debug.clear();
  Tell(L"mode|idle|" + std::to_wstring(g_loop.load()));
}

// ---------------------------------------------------------------- files

wstring AppFolder(REFKNOWNFOLDERID id) {
  PWSTR path = nullptr; wstring folder;
  if (SUCCEEDED(SHGetKnownFolderPath(id, KF_FLAG_CREATE, nullptr, &path))) folder = wstring(path) + L"\\NEO Macro Recorder";
  CoTaskMemFree(path);
  if (!folder.empty()) CreateDirectoryW(folder.c_str(), nullptr);
  return folder;
}

wstring FromUtf8(const char* text, int size) {
  if (size <= 0) return L"";
  wstring out(MultiByteToWideChar(CP_UTF8, 0, text, size, nullptr, 0), L'\0');
  MultiByteToWideChar(CP_UTF8, 0, text, size, &out[0], static_cast<int>(out.size()));
  return out;
}

wstring DataFolder() { return AppFolder(FOLDERID_RoamingAppData); }
wstring MacroFolder() { const wstring folder = DataFolder() + L"\\macros"; CreateDirectoryW(folder.c_str(), nullptr); return folder; }

wstring ReadText(const wstring& path) {
  HANDLE file = CreateFileW(path.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr);
  if (file == INVALID_HANDLE_VALUE) return L"";
  LARGE_INTEGER size{}; GetFileSizeEx(file, &size);
  std::vector<char> data(static_cast<size_t>(std::min(size.QuadPart, 256LL * 1024 * 1024))); DWORD read = 0;
  if (!data.empty()) ReadFile(file, data.data(), static_cast<DWORD>(data.size()), &read, nullptr);
  CloseHandle(file);
  const int skip = read >= 3 && !memcmp(data.data(), "\xEF\xBB\xBF", 3) ? 3 : 0;   // Notepad's invisible first character
  return FromUtf8(data.data() + skip, static_cast<int>(read) - skip);
}

// Written next to the old file first, so a crash never leaves half a macro.
bool WriteText(const wstring& path, const wstring& text) {
  const int size = WideCharToMultiByte(CP_UTF8, 0, text.c_str(), static_cast<int>(text.size()), nullptr, 0, nullptr, nullptr);
  std::vector<char> data(size);
  WideCharToMultiByte(CP_UTF8, 0, text.c_str(), static_cast<int>(text.size()), data.data(), size, nullptr, nullptr);
  const wstring half = path + L".new";
  HANDLE file = CreateFileW(half.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
  if (file == INVALID_HANDLE_VALUE) return false;
  DWORD written = 0; const bool ok = WriteFile(file, data.data(), size, &written, nullptr) && written == static_cast<DWORD>(size);
  CloseHandle(file);
  return ok && MoveFileExW(half.c_str(), path.c_str(), MOVEFILE_REPLACE_EXISTING);
}

// Empty when the name can't be a file in our folder.
wstring MacroPath(const wstring& name) {
  if (name.empty() || name.size() > 80 || name[0] == L'.' || name.find_first_of(L"\\/:*?\"<>|") != wstring::npos) return L"";
  if (std::any_of(name.begin(), name.end(), [](wchar_t c) { return c < 32; })) return L"";
  return MacroFolder() + L"\\" + name + L".json";
}

void TellMacros() {
  WIN32_FIND_DATAW found{};
  HANDLE search = FindFirstFileW((MacroFolder() + L"\\*.json").c_str(), &found);
  if (search != INVALID_HANDLE_VALUE) {
    do {
      const wstring file = found.cFileName, name = file.size() > 5 ? file.substr(0, file.size() - 5) : L"";
      const wstring path = MacroPath(name);
      if (!(found.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) && !path.empty()) Tell(L"macro|" + name + L"|" + ReadText(path));
    } while (FindNextFileW(search, &found));
    FindClose(search);
  }
}

// What the page can't know: how this keyboard repeats and what its symbol keys are called.
wstring KeyboardFacts() {
  int delay = 1; DWORD speed = 31;
  SystemParametersInfoW(SPI_GETKEYBOARDDELAY, 0, &delay, 0); SystemParametersInfoW(SPI_GETKEYBOARDSPEED, 0, &speed, 0);
  wstring out = std::to_wstring((delay + 1) * 250) + L"|" + std::to_wstring(static_cast<int>(1000 / (2.5 + speed * 27.5 / 31)));
  for (UINT vk = 0xBA; vk <= 0xE2; vk++)
    if (const UINT c = MapVirtualKeyW(vk, MAPVK_VK_TO_CHAR) & 0xFFFF; c > 32) out += L"|" + std::to_wstring(vk) + L"," + std::to_wstring(c);
  return out;
}

// ---------------------------------------------------------------- messages from the page

void OnPageMessage(const wstring& message) {
  // At most six parts: the last one keeps its bars, it may be a file.
  std::vector<wstring> part;
  for (size_t from = 0;;) {
    const size_t bar = part.size() < 5 ? message.find(L'|', from) : wstring::npos;
    part.push_back(message.substr(from, bar == wstring::npos ? bar : bar - from));
    if (bar == wstring::npos) break;
    from = bar + 1;
  }
  const wstring& name = part[0];
  const auto number = [&](size_t i) { return i < part.size() ? _wcstoi64(part[i].c_str(), nullptr, 10) : 0LL; };
  const auto after = [&](size_t bars) { size_t at = 0; while (bars--) at = message.find(L'|', at) + 1; return message.substr(at); };

  if (name == L"ready") {
    g_pageReady = true;
    Tell(L"keyboard|" + KeyboardFacts());
    TellMacros();
    const wstring settings = ReadText(DataFolder() + L"\\settings.json");
    Tell(L"init|" + (settings.empty() ? L"{}" : settings));
  }
  else if (name == L"shown") PostMessageW(g_window, WM_APP_SHOW, 0, 0);
  else if (name == L"program" && part.size() >= 5 && g_mode == Mode::idle) {   // program|loops|speed in %|gap|events
    g_program.loops = std::max(0LL, number(1));
    g_program.speed = std::clamp(static_cast<double>(number(2)) / 100, .05, 100.);
    g_program.gapMs = std::max(0LL, number(3));
    g_program.events = ParseEvents(part[4], g_program.length);
  }
  else if (name == L"movement" && part.size() > 1) g_movement = part[1] == L"camera" ? Movement::camera : part[1] == L"off" ? Movement::off : Movement::screen;
  else if (name == L"record") Record();
  else if (name == L"play") Play();
  else if (name == L"stop") Stop();
  else if (name == L"hint" && part.size() > 1) g_pillHint = after(1);
  else if (name == L"hotkey") {
    const int id = static_cast<int>(number(1)); const UINT mods = static_cast<UINT>(number(2)) & 7, key = static_cast<UINT>(number(3));
    if (id < 0 || id >= HOTKEY_COUNT) return;
    UnregisterHotKey(g_window, id);
    g_hotkeys[id] = {mods, key};
    if (key && !RegisterHotKey(g_window, id, mods | MOD_NOREPEAT, key)) { g_hotkeys[id] = {}; Tell(L"hotkeyfailed|" + std::to_wstring(id)); }
  }
  else if (name == L"save") Tell(WriteText(DataFolder() + L"\\settings.json", after(1)) ? L"saved|1" : L"saved|0");
  else if (name == L"savemacro" && part.size() > 2) { const wstring path = MacroPath(part[1]); Tell(!path.empty() && WriteText(path, after(2)) ? L"saved|1" : L"saved|0"); }
  else if (name == L"renamemacro" && part.size() == 3) { const wstring from = MacroPath(part[1]), to = MacroPath(part[2]); if (from.empty() || to.empty() || !MoveFileExW(from.c_str(), to.c_str(), 0)) Tell(L"saved|0"); }
  else if (name == L"deletemacro" && part.size() == 2) { const wstring path = MacroPath(part[1]); if (path.empty() || !DeleteFileW(path.c_str())) Tell(L"saved|0"); }
  else if (name == L"folder") ShellExecuteW(nullptr, L"open", MacroFolder().c_str(), nullptr, nullptr, SW_SHOWNORMAL);
  else if (name == L"pick") StartPicking(part.size() > 1 ? part[1] : L"");
  else if (name == L"drag") { ReleaseCapture(); POINT p; GetCursorPos(&p); PostMessageW(g_window, WM_NCLBUTTONDOWN, HTCAPTION, MAKELPARAM(p.x, p.y)); }
  else if (name == L"minimize") ShowWindow(g_window, SW_MINIMIZE);
  else if (name == L"quit") DestroyWindow(g_window);
}

// ---------------------------------------------------------------- WebView2

// A COM callback around a lambda.
template <class Interface, class A, class B>
struct Callback final : Interface {
  using Function = HRESULT (*)(A, B);
  explicit Callback(Function f) : run(f) {}
  HRESULT STDMETHODCALLTYPE QueryInterface(REFIID id, void** out) override {
    if (id != __uuidof(Interface) && id != IID_IUnknown) { *out = nullptr; return E_NOINTERFACE; }
    *out = this; AddRef(); return S_OK;
  }
  ULONG STDMETHODCALLTYPE AddRef() override { return ++count; }
  ULONG STDMETHODCALLTYPE Release() override { const ULONG left = --count; if (!left) delete this; return left; }
  HRESULT STDMETHODCALLTYPE Invoke(A a, B b) override { return run(a, b); }
  std::atomic<ULONG> count{0};
  Function run;
};

struct Bytes { const BYTE* data = nullptr; DWORD size = 0; };

Bytes ResourceBytes(int id) {
  HRSRC found = FindResourceW(nullptr, MAKEINTRESOURCEW(id), MAKEINTRESOURCEW(10) /*RT_RCDATA*/);
  if (!found) return {};
  return {static_cast<const BYTE*>(LockResource(LoadResource(nullptr, found))), SizeofResource(nullptr, found)};
}

wstring Resource(int id) {
  const Bytes b = ResourceBytes(id);
  return FromUtf8(reinterpret_cast<const char*>(b.data), static_cast<int>(b.size));
}

wstring ResourceBase64(int id) {
  const Bytes b = ResourceBytes(id);
  constexpr DWORD format = CRYPT_STRING_BASE64 | CRYPT_STRING_NOCRLF;
  DWORD length = 0;
  if (!b.size || !CryptBinaryToStringW(b.data, b.size, format, nullptr, &length)) return L"";
  wstring out(length, L'\0');
  if (!CryptBinaryToStringW(b.data, b.size, format, &out[0], &length)) return L"";
  out.resize(length);   // the first call counted the ending zero
  return out;
}

wstring Page() {
  wstring page = Resource(IDR_PAGE);
  const auto put = [&](const wstring& mark, const wstring& text) { const size_t at = page.find(mark); if (at != wstring::npos) page.replace(at, mark.size(), text); };
  put(L"/*MACRO*/", Resource(IDR_MACRO));
  put(L"/*APP*/", Resource(IDR_APP));
  put(L"/*FONT*/", ResourceBase64(IDR_FONT));
  return page;
}

void FitPage() {
  if (!g_controller) return;
  RECT r; GetClientRect(g_window, &r);
  ICoreWebView2Controller3* scaled = nullptr;
  if (SUCCEEDED(g_controller->QueryInterface(__uuidof(ICoreWebView2Controller3), reinterpret_cast<void**>(&scaled)))) {
    // Follow the screen's scaling only. The "text size" setting would make the page too big for its window.
    scaled->put_ShouldDetectMonitorScaleChanges(FALSE);
    scaled->put_RasterizationScale(GetDpiForWindow(g_window) / 96.0);
    scaled->Release();
  }
  g_controller->put_Bounds(r);
}

void NoWebView() {
  const int answer = MessageBoxW(nullptr, L"NEO Macro Recorder needs Microsoft Edge WebView2, which is missing on this PC.\n\nOpen Microsoft's download page?", kTitle, MB_YESNO | MB_ICONINFORMATION);
  if (answer == IDYES) ShellExecuteW(nullptr, L"open", L"https://go.microsoft.com/fwlink/p/?LinkId=2124703", nullptr, nullptr, SW_SHOWNORMAL);
  DestroyWindow(g_window);
}

HRESULT OnControllerReady(HRESULT result, ICoreWebView2Controller* controller) {
  if (FAILED(result) || !controller) { NoWebView(); return S_OK; }
  g_controller = controller; g_controller->AddRef();
  g_controller->get_CoreWebView2(&g_web);
  ICoreWebView2Controller2* background = nullptr;
  if (SUCCEEDED(controller->QueryInterface(__uuidof(ICoreWebView2Controller2), reinterpret_cast<void**>(&background)))) {
    background->put_DefaultBackgroundColor(COREWEBVIEW2_COLOR{255, 0, 0, 0});   // no white flash
    background->Release();
  }
  ICoreWebView2Settings* settings = nullptr; g_web->get_Settings(&settings);
  settings->put_AreDefaultContextMenusEnabled(FALSE);
  settings->put_AreDevToolsEnabled(FALSE);
  settings->put_IsStatusBarEnabled(FALSE);
  settings->put_IsZoomControlEnabled(FALSE);
  ICoreWebView2Settings3* keys = nullptr;
  if (SUCCEEDED(settings->QueryInterface(__uuidof(ICoreWebView2Settings3), reinterpret_cast<void**>(&keys)))) {
    keys->put_AreBrowserAcceleratorKeysEnabled(FALSE);   // so F5, F7 and friends can be hotkeys
    keys->Release();
  }
  settings->Release();
  EventRegistrationToken token;
  g_web->add_WebMessageReceived(new Callback<ICoreWebView2WebMessageReceivedEventHandler, ICoreWebView2*, ICoreWebView2WebMessageReceivedEventArgs*>(
    [](ICoreWebView2*, ICoreWebView2WebMessageReceivedEventArgs* args) -> HRESULT {
      LPWSTR text = nullptr;
      if (SUCCEEDED(args->TryGetWebMessageAsString(&text)) && text) OnPageMessage(text);
      CoTaskMemFree(text);
      return S_OK;
    }), &token);
  FitPage();
  g_web->NavigateToString(Page().c_str());
  return S_OK;
}

HRESULT OnEnvironmentReady(HRESULT result, ICoreWebView2Environment* environment) {
  if (FAILED(result) || !environment) { NoWebView(); return S_OK; }
  environment->CreateCoreWebView2Controller(g_window, new Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler, HRESULT, ICoreWebView2Controller*>(OnControllerReady));
  return S_OK;
}

// ---------------------------------------------------------------- window

void Reveal() {
  KillTimer(g_window, TIMER_REVEAL);
  if (IsWindowVisible(g_window)) return;
  ShowWindow(g_window, SW_SHOWNORMAL); SetForegroundWindow(g_window);
}

LRESULT CALLBACK WindowProc(HWND window, UINT message, WPARAM w, LPARAM l) {
  switch (message) {
    case WM_NCCALCSIZE: if (w) return 0; break;                 // the page draws the title bar
    case WM_NCACTIVATE: return DefWindowProcW(window, message, w, -1);
    case WM_APP_SHOW: Reveal(); Tell(L"shown"); return 0;   // told even if the timer already showed the window on a slow start
    case WM_APP_FINISHED: Finished(); return 0;
    case WM_APP_STOP: Stop(); return 0;
    case WM_APP_PICKED: EndPicking(w != 0); return 0;
    case WM_TIMER:
      if (w == TIMER_PROGRESS) PlacePill();
      if (w == TIMER_REVEAL) Reveal();
      return 0;
    case WM_HOTKEY:
      if (w == HOTKEY_CANCEL_PICK) EndPicking(false);
      else if (g_hook) return 0;
      else if (g_mode != Mode::idle) Stop();
      else if (w == HOTKEY_RECORD) Record();
      else if (w == HOTKEY_PLAY) Play();
      return 0;
    case WM_ACTIVATE:
      Tell(LOWORD(w) == WA_INACTIVE ? L"active|0" : L"active|1");
      break;
    case WM_SETFOCUS:
      if (g_controller) g_controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
      return 0;
    case WM_SIZE:
      if (g_controller) g_controller->put_IsVisible(w != SIZE_MINIMIZED);
      if (w != SIZE_MINIMIZED) FitPage();
      return 0;
    case WM_MOVE:
      if (g_controller) g_controller->NotifyParentWindowPositionChanged();
      return 0;
    case WM_DPICHANGED: {
      const RECT* r = reinterpret_cast<RECT*>(l);
      SetWindowPos(window, nullptr, r->left, r->top, r->right - r->left, r->bottom - r->top, SWP_NOZORDER | SWP_NOACTIVATE);
      FitPage();
      return 0;
    }
    case WM_ERASEBKGND: { RECT r; GetClientRect(window, &r); FillRect(reinterpret_cast<HDC>(w), &r, static_cast<HBRUSH>(GetStockObject(BLACK_BRUSH))); return 1; }
    case WM_CLOSE:
      if (g_pageReady && !IsIconic(window)) Tell(L"leave"); else DestroyWindow(window);   // the page fades out, then says quit
      return 0;
    case WM_DESTROY:
      if (g_hook) { UnhookWindowsHookEx(g_hook); g_hook = nullptr; }
      g_mode = Mode::idle;
      SetEvent(g_stop); if (g_player.joinable()) g_player.join();
      StopWatching();
      if (g_controller) g_controller->Close();
      PostQuitMessage(0);
      return 0;
  }
  return DefWindowProcW(window, message, w, l);
}

}  // namespace

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE, PWSTR, int) {
  // Opening it twice brings the first one forward: two copies would fight over the hotkeys.
  CreateMutexW(nullptr, FALSE, L"Local\\NeoMacroRecorder");
  if (GetLastError() == ERROR_ALREADY_EXISTS) {
    if (HWND other = FindWindowW(kClass, nullptr)) { if (IsIconic(other)) ShowWindow(other, SW_RESTORE); SetForegroundWindow(other); }
    return 0;
  }
  if (FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED))) return 1;
  g_stop = CreateEventW(nullptr, TRUE, FALSE, nullptr);
  g_watch.ready = CreateEventW(nullptr, TRUE, FALSE, nullptr);

  WNDCLASSEXW c{}; c.cbSize = sizeof(c);
  c.lpfnWndProc = WindowProc; c.hInstance = instance; c.lpszClassName = kClass;
  c.hCursor = LoadCursorW(nullptr, IDC_ARROW);
  c.hIcon = LoadIconW(instance, MAKEINTRESOURCEW(IDI_APP));
  c.hIconSm = static_cast<HICON>(LoadImageW(instance, MAKEINTRESOURCEW(IDI_APP), IMAGE_ICON, GetSystemMetrics(SM_CXSMICON), GetSystemMetrics(SM_CYSMICON), 0));
  RegisterClassExW(&c);
  c.lpfnWndProc = TipProc; c.lpszClassName = kTipClass;
  RegisterClassExW(&c);
  c.lpfnWndProc = PillProc; c.lpszClassName = kPillClass;
  RegisterClassExW(&c);

  // For the two small signs. The page gets its own copy.
  const Bytes font = ResourceBytes(IDR_FONT); DWORD fonts = 0;
  AddFontMemResourceEx(const_cast<BYTE*>(font.data), font.size, nullptr, &fonts);

  // Middle of the screen the mouse is on.
  POINT mouse{}; GetCursorPos(&mouse);
  MONITORINFO monitor{}; monitor.cbSize = sizeof(monitor); GetMonitorInfoW(MonitorFromPoint(mouse, MONITOR_DEFAULTTOPRIMARY), &monitor);
  const RECT& area = monitor.rcWork;
  g_window = CreateWindowExW(0, kClass, kTitle, WS_CAPTION | WS_SYSMENU | WS_MINIMIZEBOX, area.left, area.top, 100, 100, nullptr, nullptr, instance, nullptr);
  if (!g_window) return 1;
  const UINT dpi = GetDpiForWindow(g_window);
  const int width = MulDiv(kWidth, dpi, 96), height = MulDiv(kHeight, dpi, 96);
  RoundCorners(g_window);
  const MARGINS shadow{0, 0, 1, 0}; DwmExtendFrameIntoClientArea(g_window, &shadow);
  SetWindowPos(g_window, nullptr, area.left + (area.right - area.left - width) / 2, area.top + std::max<int>(0, (area.bottom - area.top - height) / 2), width, height, SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED);
  SetTimer(g_window, TIMER_REVEAL, 8000, nullptr);   // show it anyway if the page is very slow

  const HRESULT started = CreateCoreWebView2EnvironmentWithOptions(nullptr, (AppFolder(FOLDERID_LocalAppData) + L"\\WebView2").c_str(), nullptr,
    new Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler, HRESULT, ICoreWebView2Environment*>(OnEnvironmentReady));
  if (FAILED(started)) NoWebView();

  MSG m;
  while (GetMessageW(&m, nullptr, 0, 0) > 0) { TranslateMessage(&m); DispatchMessageW(&m); }
  CloseHandle(g_stop);
  CoUninitialize();
  return 0;
}
