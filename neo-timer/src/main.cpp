// NEO Timer: the native half.
// The window is a WebView2 page (ui/). This file does what a page can't: it
// keeps the time while the page sleeps, listens for the hotkeys, plays the
// sound, stays above other windows and stores the settings. The two sides talk
// in plain strings, "name|value|value".
#define NOMINMAX
#include <windows.h>
#include <windowsx.h>
#include <dwmapi.h>
#include <mmsystem.h>
#include <shellapi.h>
#include <shlobj.h>
#include <wincrypt.h>
#include <algorithm>
#include <atomic>
#include <string>
#include <vector>
#include "WebView2.h"
#include "chime.h"
#include "resource.h"

using std::wstring;

namespace {

constexpr wchar_t kClass[] = L"NeoTimer", kTitle[] = L"NEO Timer";
constexpr int kWidth = 320, kHeight = 248;   // at 100% scaling. The page asks for other sizes with "size"
constexpr long long kLongest = 359999000;    // 99:59:59
constexpr UINT WM_APP_SHOW = WM_APP + 1;
enum { TIMER_TICK = 1, TIMER_REVEAL = 2 };
enum { HOTKEY_TOGGLE, HOTKEY_RESET };
enum { STOPWATCH, COUNTDOWN };

HWND g_window = nullptr;
ICoreWebView2Controller* g_controller = nullptr;
ICoreWebView2* g_web = nullptr;
bool g_pageReady = false;

void Tell(const wstring& message) { if (g_web) g_web->PostWebMessageAsString(message.c_str()); }

// ---------------------------------------------------------------- the two clocks

long long NowMs() {
  static const long long perSecond = [] { LARGE_INTEGER f; QueryPerformanceFrequency(&f); return f.QuadPart; }();
  LARGE_INTEGER t; QueryPerformanceCounter(&t);
  return t.QuadPart / perSecond * 1000 + t.QuadPart % perSecond * 1000 / perSecond;
}

struct Clock {
  bool running = false;
  long long since = 0, before = 0;           // running since then, plus what was counted before that
  long long Elapsed() const { return before + (running ? NowMs() - since : 0); }
  void Start() { if (!running) { running = true; since = NowMs(); } }
  void Pause() { before = Elapsed(); running = false; }
  void Reset() { running = false; before = 0; }
};

Clock g_clocks[2];                           // both can run at once, the hotkeys work on the one you see
int g_mode = STOPWATCH;
long long g_duration = 300000;
bool g_sound = true, g_onTop = true;

void TellState() {
  const auto one = [](const Clock& c) { return std::to_wstring(c.running ? 1 : 0) + L"|" + std::to_wstring(c.Elapsed()); };
  Tell(L"state|" + std::to_wstring(g_mode) + L"|" + one(g_clocks[STOPWATCH]) + L"|" + one(g_clocks[COUNTDOWN]) + L"|" + std::to_wstring(g_duration));
}

void PlayChime() {
  static const std::vector<uint8_t> wav = Chime();   // has to stay in memory while it plays
  PlaySoundW(reinterpret_cast<LPCWSTR>(wav.data()), nullptr, SND_MEMORY | SND_ASYNC | SND_NODEFAULT);
}
void Hush() { PlaySoundW(nullptr, nullptr, 0); }

void StayOnTop() { SetWindowPos(g_window, g_onTop ? HWND_TOPMOST : HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE); }

// Wakes up once a second to keep the page right, and exactly when the countdown ends.
void Schedule() {
  const Clock& down = g_clocks[COUNTDOWN];
  if (down.running) SetTimer(g_window, TIMER_TICK, static_cast<UINT>(std::clamp(g_duration - down.Elapsed(), 10LL, 1000LL)), nullptr);
  else if (g_clocks[STOPWATCH].running) SetTimer(g_window, TIMER_TICK, 1000, nullptr);
  else KillTimer(g_window, TIMER_TICK);
}

void Changed() { Schedule(); TellState(); }

void Tick() {
  Clock& down = g_clocks[COUNTDOWN];
  if (down.running && down.Elapsed() >= g_duration) {
    down.running = false; down.before = g_duration;
    if (IsIconic(g_window)) ShowWindow(g_window, SW_SHOWNOACTIVATE);   // seen, but without taking the keyboard from a game
    if (g_onTop) StayOnTop();
    FLASHWINFO flash{sizeof(FLASHWINFO), g_window, FLASHW_TRAY | FLASHW_TIMERNOFG, 0, 0}; FlashWindowEx(&flash);
    if (g_sound) PlayChime();
    Tell(L"finished");
  }
  Changed();
}

void Toggle() {
  Clock& clock = g_clocks[g_mode];
  Hush();
  if (clock.running) clock.Pause();
  else {
    if (g_mode == COUNTDOWN) {
      if (g_duration <= 0) return;
      if (clock.before >= g_duration) clock.Reset();   // it had ended: once more
    }
    clock.Start();
  }
  Changed();
}

void Reset() { Hush(); g_clocks[g_mode].Reset(); Changed(); }

// ---------------------------------------------------------------- where the window is

RECT WorkArea(const RECT& window) {
  MONITORINFO monitor{}; monitor.cbSize = sizeof(monitor);
  GetMonitorInfoW(MonitorFromRect(&window, MONITOR_DEFAULTTONEAREST), &monitor);
  return monitor.rcWork;
}

void MoveInside(int x, int y, int w, int h) {
  const RECT area = WorkArea({x, y, x + w, y + h});
  x = std::max<int>(area.left, std::min<int>(x, area.right - w));
  y = std::max<int>(area.top, std::min<int>(y, area.bottom - h));
  SetWindowPos(g_window, nullptr, x, y, w, h, SWP_NOZORDER | SWP_NOACTIVATE);
}

void TellPlace() {
  if (IsIconic(g_window)) return;
  RECT r; GetWindowRect(g_window, &r);
  Tell(L"moved|" + std::to_wstring(r.left) + L"|" + std::to_wstring(r.top));
}

// Grows and shrinks towards the screen corner it is nearest to, so a small timer in a corner stays there.
void Resize(int width, int height) {
  RECT r; GetWindowRect(g_window, &r);
  const RECT area = WorkArea(r); const UINT dpi = GetDpiForWindow(g_window);
  const int w = MulDiv(width, dpi, 96), h = MulDiv(height, dpi, 96);
  const bool right = r.left + r.right > area.left + area.right, low = r.top + r.bottom > area.top + area.bottom;
  MoveInside(right ? r.right - w : r.left, low ? r.bottom - h : r.top, w, h);
}

void RoundCorners(HWND window) {   // Windows 11; older versions ignore it
  const int round = 2; const BOOL dark = TRUE;
  const COLORREF border = RGB(58, 62, 78);
  DwmSetWindowAttribute(window, 33 /*WINDOW_CORNER_PREFERENCE*/, &round, sizeof(round));
  DwmSetWindowAttribute(window, 20 /*USE_IMMERSIVE_DARK_MODE*/, &dark, sizeof(dark));
  DwmSetWindowAttribute(window, 34 /*BORDER_COLOR*/, &border, sizeof(border));
}

// ---------------------------------------------------------------- settings file

wstring AppFolder(REFKNOWNFOLDERID id) {
  PWSTR path = nullptr; wstring folder;
  if (SUCCEEDED(SHGetKnownFolderPath(id, KF_FLAG_CREATE, nullptr, &path))) folder = wstring(path) + L"\\NEO Timer";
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
  else if (name == L"mode") { g_mode = number(1) == COUNTDOWN ? COUNTDOWN : STOPWATCH; TellState(); }
  else if (name == L"duration") {
    if (g_clocks[COUNTDOWN].running) return;
    g_duration = std::clamp(number(1), 0LL, kLongest); g_clocks[COUNTDOWN].Reset(); Hush(); Changed();
  }
  else if (name == L"toggle") Toggle();
  else if (name == L"reset") Reset();
  else if (name == L"sound") { g_sound = number(1) != 0; if (!g_sound) Hush(); }
  else if (name == L"preview") PlayChime();
  else if (name == L"top") { g_onTop = number(1) != 0; StayOnTop(); }
  else if (name == L"size") { Resize(static_cast<int>(std::clamp(number(1), 100LL, 800LL)), static_cast<int>(std::clamp(number(2), 40LL, 800LL))); TellPlace(); }
  else if (name == L"place") { RECT r; GetWindowRect(g_window, &r); MoveInside(static_cast<int>(number(1)), static_cast<int>(number(2)), r.right - r.left, r.bottom - r.top); }
  else if (name == L"hotkey") {
    const int id = static_cast<int>(number(1)); const UINT key = static_cast<UINT>(number(3));
    if (id < HOTKEY_TOGGLE || id > HOTKEY_RESET) return;
    UnregisterHotKey(g_window, id);
    if (key && !RegisterHotKey(g_window, id, static_cast<UINT>(number(2)) | MOD_NOREPEAT, key)) Tell(L"hotkeyfailed|" + std::to_wstring(id));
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
  const int answer = MessageBoxW(nullptr, L"NEO Timer needs Microsoft Edge WebView2, which is missing on this PC.\n\nOpen Microsoft's download page?", kTitle, MB_YESNO | MB_ICONINFORMATION);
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
    case WM_TIMER:
      if (w == TIMER_TICK) Tick();
      if (w == TIMER_REVEAL) Reveal();
      return 0;
    case WM_HOTKEY:
      if (w == HOTKEY_TOGGLE) Toggle();
      else if (w == HOTKEY_RESET) Reset();
      return 0;
    case WM_GETMINMAXINFO: reinterpret_cast<MINMAXINFO*>(l)->ptMinTrackSize = {40, 30}; return 0;   // normal windows can't be this small
    case WM_EXITSIZEMOVE: TellPlace(); return 0;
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
      Hush();
      if (g_controller) g_controller->Close();
      PostQuitMessage(0);
      return 0;
  }
  return DefWindowProcW(window, message, w, l);
}

}  // namespace

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE, PWSTR, int) {
  // Opening it twice brings the first one forward: two copies would fight over the hotkeys.
  CreateMutexW(nullptr, FALSE, L"Local\\NeoTimer");
  if (GetLastError() == ERROR_ALREADY_EXISTS) {
    if (HWND other = FindWindowW(kClass, nullptr)) { if (IsIconic(other)) ShowWindow(other, SW_RESTORE); SetForegroundWindow(other); }
    return 0;
  }
  if (FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED))) return 1;

  WNDCLASSEXW c{}; c.cbSize = sizeof(c);
  c.lpfnWndProc = WindowProc; c.hInstance = instance; c.lpszClassName = kClass;
  c.hCursor = LoadCursorW(nullptr, IDC_ARROW);
  c.hIcon = LoadIconW(instance, MAKEINTRESOURCEW(IDI_APP));
  c.hIconSm = static_cast<HICON>(LoadImageW(instance, MAKEINTRESOURCEW(IDI_APP), IMAGE_ICON, GetSystemMetrics(SM_CXSMICON), GetSystemMetrics(SM_CYSMICON), 0));
  RegisterClassExW(&c);

  // Top right of the screen the mouse is on, until it has been dragged somewhere.
  POINT mouse{}; GetCursorPos(&mouse);
  MONITORINFO monitor{}; monitor.cbSize = sizeof(monitor); GetMonitorInfoW(MonitorFromPoint(mouse, MONITOR_DEFAULTTOPRIMARY), &monitor);
  const RECT& area = monitor.rcWork;
  g_window = CreateWindowExW(WS_EX_TOPMOST, kClass, kTitle, WS_CAPTION | WS_SYSMENU | WS_MINIMIZEBOX, area.left, area.top, 100, 100, nullptr, nullptr, instance, nullptr);
  if (!g_window) return 1;
  const UINT dpi = GetDpiForWindow(g_window);
  const int width = MulDiv(kWidth, dpi, 96), height = MulDiv(kHeight, dpi, 96);
  RoundCorners(g_window);
  const MARGINS shadow{0, 0, 1, 0}; DwmExtendFrameIntoClientArea(g_window, &shadow);
  const int gap = MulDiv(24, dpi, 96);
  SetWindowPos(g_window, nullptr, area.right - width - gap, area.top + gap, width, height, SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED);
  SetTimer(g_window, TIMER_REVEAL, 8000, nullptr);   // show it anyway if the page is very slow

  const HRESULT started = CreateCoreWebView2EnvironmentWithOptions(nullptr, (AppFolder(FOLDERID_LocalAppData) + L"\\WebView2").c_str(), nullptr,
    new Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler, HRESULT, ICoreWebView2Environment*>(OnEnvironmentReady));
  if (FAILED(started)) NoWebView();

  MSG m;
  while (GetMessageW(&m, nullptr, 0, 0) > 0) { TranslateMessage(&m); DispatchMessageW(&m); }
  CoUninitialize();
  return 0;
}
