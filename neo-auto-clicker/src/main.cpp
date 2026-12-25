// Neo Auto Clicker: the native half.
// The window is a WebView2 page (ui/). This file does what a page can't: it
// sends the clicks, listens for the hotkeys, picks a spot on the screen and
// stores the settings. The two sides talk in plain strings, "name|value|value".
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
#include <string>
#include <thread>
#include <vector>
#include "WebView2.h"
#include "resource.h"

using std::wstring;

namespace {

constexpr wchar_t kClass[] = L"NeoAutoClicker", kTipClass[] = L"NeoAutoClickerTip", kTitle[] = L"Neo Auto Clicker";
constexpr int kWidth = 680, kHeight = 654;   // at 100% scaling
constexpr UINT WM_APP_FINISHED = WM_APP + 1, WM_APP_PICKED = WM_APP + 2, WM_APP_SHOW = WM_APP + 3;
enum { TIMER_COUNT = 1, TIMER_REVEAL = 2, TIMER_TIP = 3 };
enum { HOTKEY_START, HOTKEY_STOP, HOTKEY_TOGGLE, HOTKEY_CANCEL_PICK };

HWND g_window = nullptr;
ICoreWebView2Controller* g_controller = nullptr;
ICoreWebView2* g_web = nullptr;
bool g_pageReady = false;

// ---------------------------------------------------------------- clicking

struct Job {
  long long intervalMs = 100, count = 0;   // count 0 = until stopped
  int button = 0, clicks = 1;              // button 0 left, 1 right, 2 middle
  bool fixed = false;
  int x = 0, y = 0;
};

Job g_job;
std::thread g_worker;
HANDLE g_stop = nullptr;
bool g_running = false;                    // window thread only
std::atomic<long long> g_count{0};
std::atomic<bool> g_blocked{false};

long long Ticks() { LARGE_INTEGER t; QueryPerformanceCounter(&t); return t.QuadPart; }

void SendClicks(const Job& job) {
  static const DWORD down[] = {MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_MIDDLEDOWN};
  static const DWORD up[] = {MOUSEEVENTF_LEFTUP, MOUSEEVENTF_RIGHTUP, MOUSEEVENTF_MIDDLEUP};
  int button = job.button;
  // SendInput presses physical buttons, so undo the "swap mouse buttons" setting.
  if (button < 2 && GetSystemMetrics(SM_SWAPBUTTON)) button = 1 - button;
  INPUT input[4] = {};
  for (int i = 0; i < job.clicks * 2; i++) {
    input[i].type = INPUT_MOUSE;
    input[i].mi.dwFlags = i % 2 ? up[button] : down[button];
  }
  SendInput(job.clicks * 2, input, sizeof(INPUT));
}

// Clicking our own window would press Stop or change the settings, so wait instead.
bool OverOurWindow(const Job& job) {
  POINT p{job.x, job.y};
  if (!job.fixed && !GetCursorPos(&p)) return false;
  HWND at = WindowFromPoint(p);
  return at && GetAncestor(at, GA_ROOT) == g_window;
}

void ClickLoop(Job job) {
  SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_HIGHEST);
  timeBeginPeriod(1);
  HANDLE timer = CreateWaitableTimerExW(nullptr, nullptr, CREATE_WAITABLE_TIMER_HIGH_RESOLUTION, TIMER_ALL_ACCESS);
  if (!timer) timer = CreateWaitableTimerExW(nullptr, nullptr, 0, TIMER_ALL_ACCESS);   // before Windows 10 1803
  LARGE_INTEGER frequency; QueryPerformanceFrequency(&frequency);
  const long long perMs = frequency.QuadPart / 1000, interval = job.intervalMs * perMs;
  HANDLE waits[] = {g_stop, timer};
  long long next = Ticks(), done = 0;

  while (WaitForSingleObject(g_stop, 0) == WAIT_TIMEOUT) {
    if (OverOurWindow(job)) {
      g_blocked = true;
      next = Ticks() + 15 * perMs;
    } else {
      g_blocked = false;
      if (job.fixed) SetCursorPos(job.x, job.y);
      SendClicks(job);
      g_count = ++done;
      if (job.count && done >= job.count) break;
      // Counting from the planned time, not from now, keeps the speed exact.
      next += interval;
      if (next < Ticks() - interval) next = Ticks();
    }
    const long long left = next - Ticks();
    if (left <= 0) continue;
    LARGE_INTEGER due; due.QuadPart = -std::max(1LL, left * 10000 / perMs);
    SetWaitableTimer(timer, &due, 0, nullptr, nullptr, FALSE);
    if (WaitForMultipleObjects(2, waits, FALSE, INFINITE) == WAIT_OBJECT_0) break;
  }
  CloseHandle(timer);
  timeEndPeriod(1);
  PostMessageW(g_window, WM_APP_FINISHED, 0, 0);
}

// ---------------------------------------------------------------- talking to the page

void Tell(const wstring& message) { if (g_web) g_web->PostWebMessageAsString(message.c_str()); }

void TellCount() { Tell(L"count|" + std::to_wstring(g_count.load()) + (g_blocked ? L"|1" : L"|0")); }

void Start() {
  if (g_running) return;
  if (g_worker.joinable()) g_worker.join();
  g_running = true; g_count = 0; g_blocked = false;
  ResetEvent(g_stop);
  Tell(L"running|1");
  SetTimer(g_window, TIMER_COUNT, 50, nullptr);
  g_worker = std::thread(ClickLoop, g_job);
}

void Stop() { if (g_running) SetEvent(g_stop); }

void Finished() {
  if (g_worker.joinable()) g_worker.join();
  KillTimer(g_window, TIMER_COUNT);
  g_running = false;
  TellCount();
  Tell(L"running|0");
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

// NEO Pixel 8 at 16px, rounded down so each of its pixels covers whole screen pixels. It has no Arabic.
HFONT TipFont(UINT dpi) {
  const bool arabic = std::any_of(g_tipHint.begin(), g_tipHint.end(), [](wchar_t c) { return c >= 0x0600 && c < 0x0700; });
  if (arabic) return CreateFontW(-MulDiv(13, dpi, 96), 0, 0, 0, FW_NORMAL, 0, 0, 0, DEFAULT_CHARSET, 0, 0, CLEARTYPE_QUALITY, 0, L"Segoe UI");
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
  if (g_hook || g_running) return;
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

// ---------------------------------------------------------------- settings file

wstring AppFolder(REFKNOWNFOLDERID id) {
  PWSTR path = nullptr; wstring folder;
  if (SUCCEEDED(SHGetKnownFolderPath(id, KF_FLAG_CREATE, nullptr, &path))) folder = wstring(path) + L"\\Neo Auto Clicker";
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

// ---------------------------------------------------------------- messages from the page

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

  if (name == L"ready") { g_pageReady = true; Tell(L"init|" + LoadSettings()); }
  else if (name == L"shown") PostMessageW(g_window, WM_APP_SHOW, 0, 0);
  else if (name == L"config" && part.size() == 8) {
    g_job.intervalMs = std::max(1LL, number(1));
    g_job.count = std::max(0LL, number(2));
    g_job.button = part[3] == L"right" ? 1 : part[3] == L"middle" ? 2 : 0;
    g_job.clicks = number(4) == 2 ? 2 : 1;
    g_job.fixed = number(5) != 0;
    g_job.x = static_cast<int>(number(6)); g_job.y = static_cast<int>(number(7));
  }
  else if (name == L"start") { if (!g_hook) Start(); }
  else if (name == L"stop") Stop();
  else if (name == L"toggle") { if (g_running) Stop(); else if (!g_hook) Start(); }
  else if (name == L"hotkey") {
    const int id = static_cast<int>(number(1)); const UINT key = static_cast<UINT>(number(3));
    if (id < HOTKEY_START || id > HOTKEY_TOGGLE) return;
    UnregisterHotKey(g_window, id);
    if (key && !RegisterHotKey(g_window, id, static_cast<UINT>(number(2)) | MOD_NOREPEAT, key)) Tell(L"hotkeyfailed|" + std::to_wstring(id));
  }
  else if (name == L"save") Tell(SaveSettings(message.substr(5)) ? L"saved|1" : L"saved|0");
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
  put(L"/*STRINGS*/", Resource(IDR_STRINGS));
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
  const int answer = MessageBoxW(nullptr, L"Neo Auto Clicker needs Microsoft Edge WebView2, which is missing on this PC.\n\nOpen Microsoft's download page?", kTitle, MB_YESNO | MB_ICONINFORMATION);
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
    case WM_APP_PICKED: EndPicking(w != 0); return 0;
    case WM_TIMER:
      if (w == TIMER_COUNT) TellCount();
      if (w == TIMER_REVEAL) Reveal();
      return 0;
    case WM_HOTKEY:
      if (w == HOTKEY_CANCEL_PICK) EndPicking(false);
      else if (g_hook) return 0;
      else if (w == HOTKEY_START) Start();
      else if (w == HOTKEY_STOP) Stop();
      else if (w == HOTKEY_TOGGLE) { if (g_running) Stop(); else Start(); }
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
      SetEvent(g_stop); if (g_worker.joinable()) g_worker.join();
      if (g_controller) g_controller->Close();
      PostQuitMessage(0);
      return 0;
  }
  return DefWindowProcW(window, message, w, l);
}

}  // namespace

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE, PWSTR, int) {
  // Opening it twice brings the first one forward: two copies would fight over the hotkeys.
  CreateMutexW(nullptr, FALSE, L"Local\\NeoAutoClicker");
  if (GetLastError() == ERROR_ALREADY_EXISTS) {
    if (HWND other = FindWindowW(kClass, nullptr)) { if (IsIconic(other)) ShowWindow(other, SW_RESTORE); SetForegroundWindow(other); }
    return 0;
  }
  if (FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED))) return 1;
  g_stop = CreateEventW(nullptr, TRUE, FALSE, nullptr);

  WNDCLASSEXW c{}; c.cbSize = sizeof(c);
  c.lpfnWndProc = WindowProc; c.hInstance = instance; c.lpszClassName = kClass;
  c.hCursor = LoadCursorW(nullptr, IDC_ARROW);
  c.hIcon = LoadIconW(instance, MAKEINTRESOURCEW(IDI_APP));
  c.hIconSm = static_cast<HICON>(LoadImageW(instance, MAKEINTRESOURCEW(IDI_APP), IMAGE_ICON, GetSystemMetrics(SM_CXSMICON), GetSystemMetrics(SM_CYSMICON), 0));
  RegisterClassExW(&c);
  c.lpfnWndProc = TipProc; c.lpszClassName = kTipClass;
  RegisterClassExW(&c);

  // For the hint while picking a spot. The page gets its own copy.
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
