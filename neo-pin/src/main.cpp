// NEO Pin: the native half.
// The window is a WebView2 page (ui/). This file does what a page can't: it
// follows the pin across the screen, keeps the chosen windows on top, fades
// them and stores the settings. The two sides talk in plain strings, "name|value|value".
#define NOMINMAX
#include <windows.h>
#include <windowsx.h>
#include <dwmapi.h>
#include <shellapi.h>
#include <shlobj.h>
#include <wincrypt.h>
#include <algorithm>
#include <atomic>
#include <memory>
#include <string>
#include <vector>
#include "WebView2.h"
#include "resource.h"

using std::wstring;

namespace {

constexpr wchar_t kClass[] = L"NeoPin", kCarryClass[] = L"NeoPinCarry", kFrameClass[] = L"NeoPinFrame", kBadgeClass[] = L"NeoPinBadge", kTitle[] = L"NEO Pin";
constexpr int kWidth = 264, kHeight = 180;   // at 100% scaling; the page then asks for the height it needs
constexpr UINT WM_APP_DROPPED = WM_APP + 1, WM_APP_SHOW = WM_APP + 2;
enum { TIMER_REVEAL = 1, TIMER_CARRY = 2, TIMER_WATCH = 3 };
enum { HOTKEY_PIN = 1, HOTKEY_CANCEL = 2 };

HWND g_window = nullptr;
ICoreWebView2Controller* g_controller = nullptr;
ICoreWebView2* g_web = nullptr;
bool g_pageReady = false;
int g_height = kHeight;

void Tell(const wstring& message) { if (g_web) g_web->PostWebMessageAsString(message.c_str()); }

// ---------------------------------------------------------------- the pin picture

struct Bytes { const BYTE* data = nullptr; DWORD size = 0; };

Bytes ResourceBytes(int id) {
  HRSRC found = FindResourceW(nullptr, MAKEINTRESOURCEW(id), MAKEINTRESOURCEW(10) /*RT_RCDATA*/);
  if (!found) return {};
  return {static_cast<const BYTE*>(LockResource(LoadResource(nullptr, found))), SizeofResource(nullptr, found)};
}

struct Picture { int width = 0, height = 0; std::vector<DWORD> pixels; } g_pin;   // 0xAARRGGBB, needle at the bottom, in the middle

// ui/pin.txt: lines with a letter and its colour, an empty line, then the drawing.
void LoadPin() {
  const Bytes b = ResourceBytes(IDR_PIN);
  const std::string text(reinterpret_cast<const char*>(b.data), b.size);
  DWORD colours[128] = {}; bool drawing = false;
  for (size_t from = 0; from < text.size();) {
    const size_t end = std::min(text.find('\n', from), text.size());
    std::string line = text.substr(from, end - from); from = end + 1;
    if (!line.empty() && line.back() == '\r') line.pop_back();
    if (line.empty()) { drawing = true; continue; }
    if (!drawing) { colours[line[0] & 127] = 0xFF000000 | strtoul(line.c_str() + 2, nullptr, 16); continue; }
    g_pin.width = static_cast<int>(line.size()); g_pin.height++;
    for (const char c : line) g_pin.pixels.push_back(colours[c & 127]);
  }
}

// Every pixel of the pin becomes this many screen pixels.
int PinScale(UINT dpi, int at100) { return std::max(1, static_cast<int>(at100 * dpi / 96)); }

// Puts the picture in a see-through window. Leaves the window where it is.
void DrawPin(HWND window, int scale) {
  const int w = g_pin.width * scale, h = g_pin.height * scale;
  BITMAPINFO info{}; info.bmiHeader.biSize = sizeof(info.bmiHeader); info.bmiHeader.biWidth = w; info.bmiHeader.biHeight = -h; info.bmiHeader.biPlanes = 1; info.bmiHeader.biBitCount = 32;
  HDC screen = GetDC(nullptr), dc = CreateCompatibleDC(screen); void* bits = nullptr;
  if (HBITMAP bitmap = CreateDIBSection(dc, &info, DIB_RGB_COLORS, &bits, nullptr, 0)) {
    DWORD* out = static_cast<DWORD*>(bits);
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) out[y * w + x] = g_pin.pixels[(y / scale) * g_pin.width + x / scale];
    HGDIOBJ old = SelectObject(dc, bitmap);
    SIZE size{w, h}; POINT zero{}; BLENDFUNCTION blend{AC_SRC_OVER, 0, 255, AC_SRC_ALPHA};
    UpdateLayeredWindow(window, screen, nullptr, &size, dc, &zero, 0, &blend, ULW_ALPHA);
    SelectObject(dc, old); DeleteObject(bitmap);
  }
  DeleteDC(dc); ReleaseDC(nullptr, screen);
}

// ---------------------------------------------------------------- pinned windows

struct Pin {
  HWND window = nullptr, badge = nullptr;   // the badge is the little pin on the window's top edge
  HWINEVENTHOOK moves = nullptr;
  DWORD process = 0;
  int opacity = 100, badgeScale = 0;
  bool wasLayered = false; COLORREF oldKey = 0; BYTE oldAlpha = 255; DWORD oldFlags = 0;
};
std::vector<std::unique_ptr<Pin>> g_pins;
wstring g_toldPins;

Pin* FindPin(HWND window) {
  for (auto& p : g_pins) if (p->window == window) return p.get();
  return nullptr;
}

wstring TitleOf(HWND window) {
  wchar_t text[256] = L""; GetWindowTextW(window, text, 256);
  if (*text) return text;
  // No title: use the program's name.
  DWORD id = 0; GetWindowThreadProcessId(window, &id); wstring name = L"Window";
  if (HANDLE process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, id)) {
    wchar_t path[MAX_PATH]; DWORD size = MAX_PATH;
    if (QueryFullProcessImageNameW(process, 0, path, &size)) { name = path; name = name.substr(name.find_last_of(L'\\') + 1); name = name.substr(0, name.rfind(L'.')); }
    CloseHandle(process);
  }
  return name;
}

// The visible edges, without the invisible resize border.
RECT EdgesOf(HWND window) {
  RECT r{};
  if (FAILED(DwmGetWindowAttribute(window, DWMWA_EXTENDED_FRAME_BOUNDS, &r, sizeof(r)))) GetWindowRect(window, &r);
  return r;
}

bool OnScreen(HWND window) {
  DWORD cloaked = 0; DwmGetWindowAttribute(window, DWMWA_CLOAKED, &cloaked, sizeof(cloaked));   // on another virtual desktop
  return IsWindowVisible(window) && !IsIconic(window) && !cloaked;
}

void PlaceBadge(Pin& p) {
  const RECT r = EdgesOf(p.window);
  MONITORINFO monitor{}; monitor.cbSize = sizeof(monitor); GetMonitorInfoW(MonitorFromWindow(p.window, MONITOR_DEFAULTTONEAREST), &monitor);
  const RECT& all = monitor.rcMonitor;
  const bool fullScreen = r.left <= all.left && r.top <= all.top && r.right >= all.right && r.bottom >= all.bottom;
  if (!OnScreen(p.window) || fullScreen) { ShowWindow(p.badge, SW_HIDE); return; }
  const UINT dpi = GetDpiForWindow(p.window); const int scale = PinScale(dpi, 2);
  if (scale != p.badgeScale) { p.badgeScale = scale; DrawPin(p.badge, scale); }
  // Left of the minimize, maximize and close buttons, with just the needle in the window when there is room above it.
  const int x = std::max<int>(r.left, r.right - MulDiv(190, dpi, 96)), y = std::max<int>(all.top, r.top - (g_pin.height - 5) * scale);
  HWND above = GetWindow(p.window, GW_HWNDPREV); UINT flags = SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW;
  if (above == p.badge) flags |= SWP_NOZORDER;   // already right on top of its window
  SetWindowPos(p.badge, above ? above : HWND_TOPMOST, x, y, 0, 0, flags);
}

void TellPins() {
  wstring list;
  for (auto& p : g_pins) {
    if (!list.empty()) list += L'\x1e';
    list += std::to_wstring(reinterpret_cast<uintptr_t>(p->window)) + L'\x1f' + std::to_wstring(p->opacity) + L'\x1f' + TitleOf(p->window);
  }
  if (list == g_toldPins) return;
  g_toldPins = list; Tell(L"pins|" + list);
}

void CALLBACK OnMoved(HWINEVENTHOOK, DWORD, HWND window, LONG object, LONG, DWORD, DWORD) {
  if (object != OBJID_WINDOW || !window) return;
  if (Pin* p = FindPin(window)) PlaceBadge(*p);
}
void CALLBACK OnFront(HWINEVENTHOOK, DWORD, HWND, LONG, LONG, DWORD, DWORD) { for (auto& p : g_pins) PlaceBadge(*p); }

void Fade(Pin& p, int opacity) {
  p.opacity = std::clamp(opacity, 20, 100);
  const LONG_PTR style = GetWindowLongPtrW(p.window, GWL_EXSTYLE);
  if (p.opacity == 100) {   // back to exactly how it was
    if (p.wasLayered) { if (p.oldFlags) SetLayeredWindowAttributes(p.window, p.oldKey, p.oldAlpha, p.oldFlags); }
    else if (style & WS_EX_LAYERED) {
      SetWindowLongPtrW(p.window, GWL_EXSTYLE, style & ~WS_EX_LAYERED);
      RedrawWindow(p.window, nullptr, nullptr, RDW_ERASE | RDW_INVALIDATE | RDW_FRAME | RDW_ALLCHILDREN);
    }
    return;
  }
  if (!(style & WS_EX_LAYERED)) SetWindowLongPtrW(p.window, GWL_EXSTYLE, style | WS_EX_LAYERED);
  SetLayeredWindowAttributes(p.window, p.oldKey, static_cast<BYTE>(p.opacity * 255 / 100), (p.oldFlags & LWA_COLORKEY) | LWA_ALPHA);
}

void RemovePin(HWND window) {
  const auto at = std::find_if(g_pins.begin(), g_pins.end(), [&](auto& p) { return p->window == window; });
  if (at == g_pins.end()) return;
  const std::unique_ptr<Pin> p = std::move(*at); g_pins.erase(at);
  if (p->moves) UnhookWinEvent(p->moves);
  DestroyWindow(p->badge);
  DWORD process = 0; GetWindowThreadProcessId(window, &process);
  if (process == p->process) {   // still open
    if (p->opacity < 100) Fade(*p, 100);
    SetWindowPos(window, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS);
  }
  if (g_pins.empty()) KillTimer(g_window, TIMER_WATCH);
  TellPins();
}

bool IsDesktop(HWND window) {   // the wallpaper, the taskbar and our own little windows
  wchar_t name[64] = L""; GetClassNameW(window, name, 64);
  for (const wchar_t* other : {L"Progman", L"WorkerW", L"Shell_TrayWnd", L"Shell_SecondaryTrayWnd", kCarryClass, kFrameClass}) if (!wcscmp(name, other)) return true;
  return window == GetShellWindow() || window == GetDesktopWindow();
}

void AddPin(HWND window) {
  if (FindPin(window)) { Tell(L"note|already"); return; }
  if (IsHungAppWindow(window)) { Tell(L"note|hung"); return; }
  SetWindowPos(window, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
  if (!(GetWindowLongPtrW(window, GWL_EXSTYLE) & WS_EX_TOPMOST)) { Tell(L"note|refused"); return; }   // it runs as administrator and we don't
  auto p = std::make_unique<Pin>();
  p->window = window;
  const DWORD thread = GetWindowThreadProcessId(window, &p->process);
  p->wasLayered = (GetWindowLongPtrW(window, GWL_EXSTYLE) & WS_EX_LAYERED) != 0;
  if (p->wasLayered && !GetLayeredWindowAttributes(window, &p->oldKey, &p->oldAlpha, &p->oldFlags)) p->oldFlags = 0;
  p->badge = CreateWindowExW(WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_LAYERED, kBadgeClass, L"", WS_POPUP, 0, 0, 1, 1, nullptr, nullptr, GetModuleHandleW(nullptr), nullptr);
  SetWindowLongPtrW(p->badge, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(window));
  p->moves = SetWinEventHook(EVENT_OBJECT_LOCATIONCHANGE, EVENT_OBJECT_LOCATIONCHANGE, nullptr, OnMoved, p->process, thread, WINEVENT_OUTOFCONTEXT);
  PlaceBadge(*p);
  g_pins.push_back(std::move(p));
  SetTimer(g_window, TIMER_WATCH, 250, nullptr);
  TellPins(); Tell(L"note|pinned");
}

// Closed windows leave the list, and an app that takes itself off the top is put back.
void Watch() {
  std::vector<HWND> gone;
  for (auto& p : g_pins) {
    DWORD process = 0; GetWindowThreadProcessId(p->window, &process);
    if (process != p->process) { gone.push_back(p->window); continue; }
    if (!(GetWindowLongPtrW(p->window, GWL_EXSTYLE) & WS_EX_TOPMOST)) SetWindowPos(p->window, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS);
    PlaceBadge(*p);
  }
  for (HWND window : gone) RemovePin(window);
  TellPins();
}

void TogglePinOnFront() {
  HWND window = GetForegroundWindow(); if (window) window = GetAncestor(window, GA_ROOT);
  if (!window || window == g_window || IsDesktop(window)) return;
  if (FindPin(window)) { RemovePin(window); Tell(L"note|unpinned"); } else AddPin(window);
}

LRESULT CALLBACK BadgeProc(HWND badge, UINT message, WPARAM w, LPARAM l) {
  switch (message) {
    case WM_MOUSEACTIVATE: return MA_NOACTIVATE;
    case WM_LBUTTONUP: RemovePin(reinterpret_cast<HWND>(GetWindowLongPtrW(badge, GWLP_USERDATA))); return 0;
  }
  return DefWindowProcW(badge, message, w, l);
}

// ---------------------------------------------------------------- carrying the pin to a window

HWND g_carry = nullptr, g_frame = nullptr, g_framed = nullptr;
RECT g_framedAt{};
HHOOK g_hook = nullptr;
bool g_dragging = false;    // the mouse button is held; otherwise the pin sticks to the mouse until the next click
POINT g_from{}, g_drop{};
UINT g_waitForUp = 0;       // the button-up that belongs to a click we swallowed
bool g_cancelled = false;

bool Moved(POINT p) { return std::abs(p.x - g_from.x) > 8 || std::abs(p.y - g_from.y) > 8; }

LRESULT CALLBACK MouseHook(int code, WPARAM message, LPARAM data) {
  if (code == HC_ACTION) {
    const POINT p = reinterpret_cast<MSLLHOOKSTRUCT*>(data)->pt;
    if (g_waitForUp) {
      if (message == g_waitForUp) { g_waitForUp = 0; PostMessageW(g_window, WM_APP_DROPPED, !g_cancelled, 0); return 1; }
    } else if (g_dragging) {
      if (message == WM_LBUTTONUP) {
        g_dragging = false;       // the page gets this one, it is waiting for it
        if (Moved(p)) { g_drop = p; PostMessageW(g_window, WM_APP_DROPPED, 1, 0); }
      }
    } else if (message == WM_LBUTTONDOWN || message == WM_RBUTTONDOWN) {
      g_drop = p; g_cancelled = message == WM_RBUTTONDOWN;
      g_waitForUp = message == WM_LBUTTONDOWN ? WM_LBUTTONUP : WM_RBUTTONUP;
      return 1;                   // the click only pins, nothing below it gets pressed
    }
  }
  return CallNextHookEx(nullptr, code, message, data);
}

// The window a pin dropped here would go on. Null for the desktop and for NEO Pin itself.
HWND WindowUnder(POINT p) {
  HWND at = WindowFromPoint(p); if (!at) return nullptr;
  at = GetAncestor(at, GA_ROOT);
  if (HWND owner = reinterpret_cast<HWND>(GetWindowLongPtrW(at, GWLP_USERDATA))) {
    wchar_t name[64] = L""; GetClassNameW(at, name, 64);
    if (!wcscmp(name, kBadgeClass)) at = owner;
  }
  return at == g_window || IsDesktop(at) ? nullptr : at;
}

// A line around the window that would be pinned.
void Frame(HWND window) {
  if (!window) { ShowWindow(g_frame, SW_HIDE); g_framed = nullptr; return; }
  const RECT r = EdgesOf(window);
  if (window == g_framed && EqualRect(&r, &g_framedAt)) return;
  g_framed = window; g_framedAt = r;
  const int w = r.right - r.left, h = r.bottom - r.top, line = PinScale(GetDpiForWindow(window), 3);
  HRGN outer = CreateRectRgn(0, 0, w, h), inner = CreateRectRgn(line, line, w - line, h - line);
  CombineRgn(outer, outer, inner, RGN_DIFF); DeleteObject(inner);
  SetWindowRgn(g_frame, outer, TRUE);
  SetWindowPos(g_frame, HWND_TOPMOST, r.left, r.top, w, h, SWP_NOACTIVATE | SWP_SHOWWINDOW);
}

void Carry() {
  POINT p; if (!GetCursorPos(&p)) return;
  Frame(WindowUnder(p));
  const int scale = PinScale(GetDpiForWindow(g_window), 4);
  // The needle's tip is at the tip of the mouse pointer.
  SetWindowPos(g_carry, HWND_TOPMOST, p.x - g_pin.width * scale / 2, p.y - g_pin.height * scale, 0, 0, SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
}

void PickUp() {
  if (g_hook) return;
  HINSTANCE instance = GetModuleHandleW(nullptr);
  g_waitForUp = 0; g_cancelled = false; GetCursorPos(&g_from);
  g_dragging = GetAsyncKeyState(GetSystemMetrics(SM_SWAPBUTTON) ? VK_RBUTTON : VK_LBUTTON) < 0;
  g_hook = SetWindowsHookExW(WH_MOUSE_LL, MouseHook, instance, 0);
  if (!g_hook) return;
  RegisterHotKey(g_window, HOTKEY_CANCEL, MOD_NOREPEAT, VK_ESCAPE);
  constexpr DWORD style = WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TRANSPARENT | WS_EX_LAYERED;
  g_frame = CreateWindowExW(style, kFrameClass, L"", WS_POPUP, 0, 0, 1, 1, nullptr, nullptr, instance, nullptr);
  SetLayeredWindowAttributes(g_frame, 0, 255, LWA_ALPHA);
  g_carry = CreateWindowExW(style, kCarryClass, L"", WS_POPUP, 0, 0, 1, 1, nullptr, nullptr, instance, nullptr);
  DrawPin(g_carry, PinScale(GetDpiForWindow(g_window), 4));
  Carry();
  SetTimer(g_window, TIMER_CARRY, 10, nullptr);
  Tell(L"carrying|1");
}

void Drop(bool pin) {
  if (!g_hook) return;
  UnhookWindowsHookEx(g_hook); g_hook = nullptr;
  KillTimer(g_window, TIMER_CARRY); UnregisterHotKey(g_window, HOTKEY_CANCEL);
  DestroyWindow(g_carry); DestroyWindow(g_frame); g_carry = g_frame = g_framed = nullptr;
  Tell(L"carrying|0");
  if (!pin) return;
  if (HWND window = WindowUnder(g_drop)) AddPin(window);
  else { HWND at = WindowFromPoint(g_drop); if (at && GetAncestor(at, GA_ROOT) != g_window) Tell(L"note|nothing"); }
}

// ---------------------------------------------------------------- settings file

wstring AppFolder(REFKNOWNFOLDERID id) {
  PWSTR path = nullptr; wstring folder;
  if (SUCCEEDED(SHGetKnownFolderPath(id, KF_FLAG_CREATE, nullptr, &path))) folder = wstring(path) + L"\\NEO Pin";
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

wstring LoadSettings() {
  HANDLE file = CreateFileW((AppFolder(FOLDERID_RoamingAppData) + L"\\settings.json").c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr);
  if (file == INVALID_HANDLE_VALUE) return L"{}";
  std::vector<char> data(64 * 1024); DWORD read = 0;
  ReadFile(file, data.data(), static_cast<DWORD>(data.size()), &read, nullptr);
  CloseHandle(file);
  return FromUtf8(data.data(), static_cast<int>(read));
}

bool SaveSettings(const wstring& text) {
  const int size = WideCharToMultiByte(CP_UTF8, 0, text.c_str(), static_cast<int>(text.size()), nullptr, 0, nullptr, nullptr);
  std::vector<char> data(size);
  WideCharToMultiByte(CP_UTF8, 0, text.c_str(), static_cast<int>(text.size()), data.data(), size, nullptr, nullptr);
  const wstring path = AppFolder(FOLDERID_RoamingAppData) + L"\\settings.json", half = path + L".new";
  HANDLE file = CreateFileW(half.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
  if (file == INVALID_HANDLE_VALUE) return false;
  DWORD written = 0; const bool ok = WriteFile(file, data.data(), size, &written, nullptr) && written == static_cast<DWORD>(size);
  CloseHandle(file);
  return ok && MoveFileExW(half.c_str(), path.c_str(), MOVEFILE_REPLACE_EXISTING);
}

void RoundCorners(HWND window) {   // Windows 11; older versions ignore it
  const int round = 2; const BOOL dark = TRUE;
  const COLORREF border = RGB(58, 62, 78);
  DwmSetWindowAttribute(window, 33 /*WINDOW_CORNER_PREFERENCE*/, &round, sizeof(round));
  DwmSetWindowAttribute(window, 20 /*USE_IMMERSIVE_DARK_MODE*/, &dark, sizeof(dark));
  DwmSetWindowAttribute(window, 34 /*BORDER_COLOR*/, &border, sizeof(border));
}

// ---------------------------------------------------------------- messages from the page

void FitHeight() {   // as tall as the page asks, and still on the screen
  RECT r; GetWindowRect(g_window, &r);
  MONITORINFO monitor{}; monitor.cbSize = sizeof(monitor); GetMonitorInfoW(MonitorFromWindow(g_window, MONITOR_DEFAULTTONEAREST), &monitor);
  const int height = MulDiv(g_height, GetDpiForWindow(g_window), 96);
  const int top = r.top + height > monitor.rcWork.bottom ? std::max<int>(monitor.rcWork.top, monitor.rcWork.bottom - height) : r.top;
  SetWindowPos(g_window, nullptr, r.left, top, r.right - r.left, height, SWP_NOZORDER | SWP_NOACTIVATE);
}

void OnPageMessage(const wstring& message) {
  std::vector<wstring> part;
  for (size_t from = 0;;) {
    const size_t bar = message.find(L'|', from);
    part.push_back(message.substr(from, bar == wstring::npos ? bar : bar - from));
    if (bar == wstring::npos) break;
    from = bar + 1;
  }
  const wstring& name = part[0];
  const auto number = [&](size_t i) { return i < part.size() ? _wcstoi64(part[i].c_str(), nullptr, 10) : 0LL; };
  const auto window = [&](size_t i) { return reinterpret_cast<HWND>(static_cast<intptr_t>(number(i))); };

  if (name == L"ready") { g_pageReady = true; Tell(L"init|" + LoadSettings()); }
  else if (name == L"shown") PostMessageW(g_window, WM_APP_SHOW, 0, 0);
  else if (name == L"height") { g_height = static_cast<int>(std::clamp(number(1), 80LL, 600LL)); FitHeight(); }
  else if (name == L"pickup") PickUp();
  else if (name == L"unpin") RemovePin(window(1));
  else if (name == L"fade") { if (Pin* p = FindPin(window(1))) { Fade(*p, static_cast<int>(number(2))); TellPins(); } }
  else if (name == L"hotkey") {
    const UINT key = static_cast<UINT>(number(2));
    UnregisterHotKey(g_window, HOTKEY_PIN);
    if (key && !RegisterHotKey(g_window, HOTKEY_PIN, static_cast<UINT>(number(1)) | MOD_NOREPEAT, key)) Tell(L"note|taken");
  }
  else if (name == L"save") SaveSettings(message.substr(5));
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
  put(L"/*PIN*/", Resource(IDR_PIN));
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
  const int answer = MessageBoxW(nullptr, L"NEO Pin needs Microsoft Edge WebView2, which is missing on this PC.\n\nOpen Microsoft's download page?", kTitle, MB_YESNO | MB_ICONINFORMATION);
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
    keys->put_AreBrowserAcceleratorKeysEnabled(FALSE);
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
    case WM_APP_DROPPED: Drop(w != 0); return 0;
    case WM_TIMER:
      if (w == TIMER_CARRY) Carry();
      if (w == TIMER_WATCH) Watch();
      if (w == TIMER_REVEAL) Reveal();
      return 0;
    case WM_HOTKEY:
      if (w == HOTKEY_CANCEL) Drop(false);
      else if (w == HOTKEY_PIN && !g_hook) TogglePinOnFront();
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
      SetWindowPos(window, nullptr, r->left, r->top, r->right - r->left, MulDiv(g_height, HIWORD(w), 96), SWP_NOZORDER | SWP_NOACTIVATE);
      FitPage();
      return 0;
    }
    case WM_ERASEBKGND: { RECT r; GetClientRect(window, &r); FillRect(reinterpret_cast<HDC>(w), &r, static_cast<HBRUSH>(GetStockObject(BLACK_BRUSH))); return 1; }
    case WM_CLOSE:
      if (g_pageReady && !IsIconic(window)) Tell(L"leave"); else DestroyWindow(window);   // the page fades out, then says quit
      return 0;
    case WM_DESTROY:
      if (g_hook) { UnhookWindowsHookEx(g_hook); g_hook = nullptr; }
      while (!g_pins.empty()) RemovePin(g_pins.back()->window);   // nothing stays stuck on top without a way to unpin it
      if (g_controller) g_controller->Close();
      PostQuitMessage(0);
      return 0;
  }
  return DefWindowProcW(window, message, w, l);
}

}  // namespace

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE, PWSTR, int) {
  // Opening it twice brings the first one forward: two copies would fight over the hotkey.
  CreateMutexW(nullptr, FALSE, L"Local\\NeoPin");
  if (GetLastError() == ERROR_ALREADY_EXISTS) {
    if (HWND other = FindWindowW(kClass, nullptr)) { if (IsIconic(other)) ShowWindow(other, SW_RESTORE); SetForegroundWindow(other); }
    return 0;
  }
  if (FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED))) return 1;
  LoadPin();

  WNDCLASSEXW c{}; c.cbSize = sizeof(c);
  c.lpfnWndProc = WindowProc; c.hInstance = instance; c.lpszClassName = kClass;
  c.hCursor = LoadCursorW(nullptr, IDC_ARROW);
  c.hIcon = LoadIconW(instance, MAKEINTRESOURCEW(IDI_APP));
  c.hIconSm = static_cast<HICON>(LoadImageW(instance, MAKEINTRESOURCEW(IDI_APP), IMAGE_ICON, GetSystemMetrics(SM_CXSMICON), GetSystemMetrics(SM_CYSMICON), 0));
  RegisterClassExW(&c);
  c.lpfnWndProc = DefWindowProcW; c.lpszClassName = kCarryClass;
  RegisterClassExW(&c);
  c.lpszClassName = kFrameClass; c.hbrBackground = CreateSolidBrush(RGB(168, 199, 250));
  RegisterClassExW(&c);
  c.lpfnWndProc = BadgeProc; c.lpszClassName = kBadgeClass; c.hbrBackground = nullptr; c.hCursor = LoadCursorW(nullptr, IDC_HAND);
  RegisterClassExW(&c);
  // Another window coming to the front can cover a pin's badge.
  HWINEVENTHOOK front = SetWinEventHook(EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_MINIMIZEEND, nullptr, OnFront, 0, 0, WINEVENT_OUTOFCONTEXT);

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
  UnhookWinEvent(front);
  CoUninitialize();
  return 0;
}
