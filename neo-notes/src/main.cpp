// NEO Notes: the native half.
// The window is a WebView2 page: the site's own Notes (/notes.js) with ui/ around it. This file does what a
// page can't: it puts the pins on top of every other window, lets clicks go through them, listens for the
// hotkeys, reads copied text and stores the settings. The two sides talk in plain strings, "name|value|value".
//
// The page believes it is on neoragdoll.co.uk, but every file of it comes out of the exe (see OnRequest). Only
// /api/notes, the sync, goes to the real site. So it works offline, and syncs like Notes in a browser does.
#define NOMINMAX
#include <windows.h>
#include <windowsx.h>
#include <dwmapi.h>
#include <shellapi.h>
#include <shlobj.h>
#include <shlwapi.h>
#include <wincrypt.h>
#include <algorithm>
#include <atomic>
#include <string>
#include <vector>
#include "WebView2.h"
#include "resource.h"

using std::wstring;

namespace {

constexpr wchar_t kClass[] = L"NeoNotes", kPinsClass[] = L"NeoNotesPins", kTitle[] = L"NEO Notes";
constexpr int kWidth = 460, kHeight = 640, kMinWidth = 380, kMinHeight = 420;   // at 100% scaling
constexpr int kMostCopied = 5000;            // as long as a pin can be
constexpr UINT WM_APP_SHOW = WM_APP + 1;
enum { TIMER_REVEAL = 1, TIMER_SYNC, TIMER_TOP };
enum { HOTKEY_SHOW, HOTKEY_PIN };

HWND g_window = nullptr, g_pins = nullptr;
ICoreWebView2Environment* g_environment = nullptr;
ICoreWebView2Controller* g_controller = nullptr;
ICoreWebView2* g_web = nullptr;
wstring g_site = L"https://neoragdoll.co.uk";
bool g_pageReady = false;

void Tell(const wstring& message) { if (g_web) g_web->PostWebMessageAsString(message.c_str()); }
wstring Join(const wchar_t* name, std::initializer_list<long> values) { wstring s = name; for (const long v : values) s += L"|" + std::to_wstring(v); return s; }

// ---------------------------------------------------------------- the pins

// A window that is only a picture. It never takes the keyboard, and unless the pins are being moved, clicks
// go to whatever is behind it. Its place is remembered as the corner nearest to a corner of the screen, so
// pins on the right stay on the right when a longer one comes.
struct Pins { int width = 0, height = 0; long x = 0, y = 0; bool right = false, low = false, placed = false, through = true, front = false; } g_pin;

RECT Screen(POINT p) {
  MONITORINFO monitor{}; monitor.cbSize = sizeof(monitor);
  GetMonitorInfoW(MonitorFromPoint(p, MONITOR_DEFAULTTONEAREST), &monitor);
  return monitor.rcMonitor;   // all of it, because a borderless game covers the taskbar too
}

POINT PinsPlace() {
  // Just inside the corner, so that a corner on the edge of a screen counts for that screen
  const RECT area = Screen({g_pin.x + (g_pin.right ? -1 : 1), g_pin.y + (g_pin.low ? -1 : 1)});
  const long x = g_pin.right ? g_pin.x - g_pin.width : g_pin.x, y = g_pin.low ? g_pin.y - g_pin.height : g_pin.y;
  return {std::max(area.left, std::min(x, area.right - g_pin.width)), std::max(area.top, std::min(y, area.bottom - g_pin.height))};
}

void MovePins() {
  if (!g_pin.width) return;
  const POINT p = PinsPlace();
  SetWindowPos(g_pins, HWND_TOPMOST, p.x, p.y, 0, 0, SWP_NOSIZE | SWP_NOACTIVATE);
}

void PinsThrough() {
  const LONG_PTR style = GetWindowLongPtrW(g_pins, GWL_EXSTYLE), wanted = g_pin.through && !g_pin.front ? style | WS_EX_TRANSPARENT : style & ~WS_EX_TRANSPARENT;
  if (wanted != style) SetWindowLongPtrW(g_pins, GWL_EXSTYLE, wanted);
}

void HidePins() { g_pin.width = g_pin.height = 0; ShowWindow(g_pins, SW_HIDE); KillTimer(g_window, TIMER_TOP); }

// The page sends its picture as base64, four bytes a pixel, ready for UpdateLayeredWindow.
void DrawPins(int width, int height, const wstring& base64) {
  if (width <= 0 || height <= 0 || width > 8000 || height > 8000) { HidePins(); return; }
  BITMAPINFO info{}; info.bmiHeader.biSize = sizeof(info.bmiHeader); info.bmiHeader.biWidth = width; info.bmiHeader.biHeight = -height;
  info.bmiHeader.biPlanes = 1; info.bmiHeader.biBitCount = 32; info.bmiHeader.biCompression = BI_RGB;
  void* pixels = nullptr; HDC screen = GetDC(nullptr); HDC dc = CreateCompatibleDC(screen);
  HBITMAP bitmap = CreateDIBSection(dc, &info, DIB_RGB_COLORS, &pixels, nullptr, 0);
  DWORD size = static_cast<DWORD>(width) * height * 4; const DWORD wanted = size;
  if (bitmap && CryptStringToBinaryW(base64.c_str(), static_cast<DWORD>(base64.size()), CRYPT_STRING_BASE64, static_cast<BYTE*>(pixels), &size, nullptr, nullptr) && size == wanted) {
    if (!g_pin.placed) { const RECT area = Screen({0, 0}); g_pin.x = area.left + 24; g_pin.y = area.top + 24; g_pin.placed = true; }
    g_pin.width = width; g_pin.height = height;
    HGDIOBJ old = SelectObject(dc, bitmap);
    POINT at = PinsPlace(), zero{}; SIZE whole{width, height}; BLENDFUNCTION blend{AC_SRC_OVER, 0, 255, AC_SRC_ALPHA};
    UpdateLayeredWindow(g_pins, screen, &at, &whole, dc, &zero, 0, &blend, ULW_ALPHA);
    SelectObject(dc, old);
    SetWindowPos(g_pins, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
    SetTimer(g_window, TIMER_TOP, 2000, nullptr);
  }
  if (bitmap) DeleteObject(bitmap);
  DeleteDC(dc); ReleaseDC(nullptr, screen);
}

LRESULT CALLBACK PinsProc(HWND window, UINT message, WPARAM w, LPARAM l) {
  switch (message) {
    case WM_NCHITTEST: return HTCAPTION;               // drag it anywhere
    case WM_MOUSEACTIVATE: return MA_NOACTIVATE;
    case WM_NCLBUTTONDBLCLK: return 0;
    case WM_SETCURSOR: SetCursor(LoadCursorW(nullptr, IDC_SIZEALL)); return TRUE;
    case WM_EXITSIZEMOVE: {
      RECT r; GetWindowRect(window, &r);
      const RECT area = Screen({(r.left + r.right) / 2, (r.top + r.bottom) / 2});
      g_pin.right = r.left + r.right > area.left + area.right; g_pin.low = r.top + r.bottom > area.top + area.bottom;
      g_pin.x = g_pin.right ? r.right : r.left; g_pin.y = g_pin.low ? r.bottom : r.top;
      Tell(Join(L"pinsat", {g_pin.x, g_pin.y, g_pin.right, g_pin.low}));
      MovePins();                                      // back inside, if it was dropped over the edge
      return 0;
    }
  }
  return DefWindowProcW(window, message, w, l);
}

// ---------------------------------------------------------------- copied text

wstring Copied() {
  wstring text;
  for (int i = 0; i < 5 && !OpenClipboard(g_window); i++) { if (i == 4) return text; Sleep(20); }   // another app may be using it
  if (HANDLE data = GetClipboardData(CF_UNICODETEXT)) {
    if (const wchar_t* from = static_cast<const wchar_t*>(GlobalLock(data))) { text.assign(from, wcsnlen(from, std::min<size_t>(GlobalSize(data) / sizeof(wchar_t), kMostCopied))); GlobalUnlock(data); }
  }
  CloseClipboard();
  return text;
}

// ---------------------------------------------------------------- the window

// The pixel font is only sharp at whole and half steps, so 125% is drawn at 100% and 175% at 150%.
double Scale() { return std::max(1.0, static_cast<double>(GetDpiForWindow(g_window) * 2 / 96) / 2); }

void TellWindow() {
  if (IsIconic(g_window)) return;
  RECT r; GetWindowRect(g_window, &r);
  Tell(Join(L"windowat", {r.left, r.top, r.right - r.left, r.bottom - r.top}));
}

void PlaceWindow(int x, int y, int w, int h) {
  const RECT want{x, y, x + w, y + h};
  MONITORINFO monitor{}; monitor.cbSize = sizeof(monitor); GetMonitorInfoW(MonitorFromRect(&want, MONITOR_DEFAULTTONEAREST), &monitor);
  const RECT& area = monitor.rcWork;
  w = std::min<int>(std::max<int>(w, static_cast<int>(kMinWidth * Scale())), area.right - area.left); h = std::min<int>(std::max<int>(h, static_cast<int>(kMinHeight * Scale())), area.bottom - area.top);
  x = std::max<int>(area.left, std::min<int>(x, area.right - w)); y = std::max<int>(area.top, std::min<int>(y, area.bottom - h));
  SetWindowPos(g_window, nullptr, x, y, w, h, SWP_NOZORDER | SWP_NOACTIVATE);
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
  if (SUCCEEDED(SHGetKnownFolderPath(id, KF_FLAG_CREATE, nullptr, &path))) folder = wstring(path) + L"\\NEO Notes";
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
  const auto number = [&](size_t i) { return i < part.size() ? static_cast<int>(std::clamp(_wcstoi64(part[i].c_str(), nullptr, 10), -100000LL, 100000LL)) : 0; };

  if (name == L"ready") { g_pageReady = true; Tell(L"init|" + LoadSettings()); }
  else if (name == L"shown") PostMessageW(g_window, WM_APP_SHOW, 0, 0);
  else if (name == L"pins") DrawPins(number(1), number(2), part.size() > 3 ? part[3] : L"");
  else if (name == L"pinsat") { g_pin.x = number(1); g_pin.y = number(2); g_pin.right = number(3) != 0; g_pin.low = number(4) != 0; g_pin.placed = true; MovePins(); }
  else if (name == L"through") { g_pin.through = number(1) != 0; PinsThrough(); }
  else if (name == L"window") PlaceWindow(number(1), number(2), number(3), number(4));
  else if (name == L"hotkey") {
    const int id = number(1); const UINT key = static_cast<UINT>(number(3));
    if (id < HOTKEY_SHOW || id > HOTKEY_PIN) return;
    UnregisterHotKey(g_window, id);
    if (key && !RegisterHotKey(g_window, id, static_cast<UINT>(number(2)) | MOD_NOREPEAT, key)) Tell(L"hotkeyfailed|" + std::to_wstring(id));
  }
  else if (name == L"save") SaveSettings(message.substr(5));
  else if (name == L"drag") {                          // by the title bar (2, HTCAPTION) or an edge (10 to 17)
    const int where = number(1);
    if (where != HTCAPTION && (where < HTLEFT || where > HTBOTTOMRIGHT)) return;
    ReleaseCapture(); POINT p; GetCursorPos(&p); PostMessageW(g_window, WM_NCLBUTTONDOWN, where, MAKELPARAM(p.x, p.y));
  }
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

// The files of the page, by the address the page asks for them.
struct File { const wchar_t* path; int id; const wchar_t* type; };
constexpr File kFiles[] = {
  {L"/neo-notes-app", IDR_PAGE, L"text/html; charset=utf-8"}, {L"/neo-notes-app.js", IDR_APP, L"text/javascript; charset=utf-8"},
  {L"/notes.js", IDR_NOTES, L"text/javascript; charset=utf-8"}, {L"/notes-core.js", IDR_CORE, L"text/javascript; charset=utf-8"},
  {L"/notes.css", IDR_NOTES_CSS, L"text/css; charset=utf-8"}, {L"/tool-look.css", IDR_LOOK_CSS, L"text/css; charset=utf-8"},
  {L"/neo-pixel-8.ttf", IDR_FONT, L"font/ttf"},
};

HRESULT OnRequest(ICoreWebView2*, ICoreWebView2WebResourceRequestedEventArgs* args) {
  ICoreWebView2WebResourceRequest* request = nullptr;
  if (FAILED(args->get_Request(&request)) || !request) return S_OK;
  LPWSTR uri = nullptr; request->get_Uri(&uri); request->Release();
  wstring path = uri ? uri : L""; CoTaskMemFree(uri);
  if (path.compare(0, g_site.size(), g_site) != 0) return S_OK;
  path = path.substr(g_site.size()); path = path.substr(0, path.find_first_of(L"?#"));
  for (const File& file : kFiles) if (path == file.path) {
    const Bytes b = ResourceBytes(file.id);
    IStream* stream = SHCreateMemStream(b.data, b.size); if (!stream) return S_OK;
    ICoreWebView2WebResourceResponse* response = nullptr;
    if (SUCCEEDED(g_environment->CreateWebResourceResponse(stream, 200, L"OK", (wstring(L"Content-Type: ") + file.type + L"\r\nCache-Control: no-store").c_str(), &response))) { args->put_Response(response); response->Release(); }
    stream->Release();
    return S_OK;
  }
  return S_OK;                                         // the sync goes out to the site
}

void FitPage() {
  if (!g_controller) return;
  RECT r; GetClientRect(g_window, &r);
  ICoreWebView2Controller3* scaled = nullptr;
  if (SUCCEEDED(g_controller->QueryInterface(__uuidof(ICoreWebView2Controller3), reinterpret_cast<void**>(&scaled)))) {
    scaled->put_ShouldDetectMonitorScaleChanges(FALSE);
    scaled->put_RasterizationScale(Scale());
    scaled->Release();
  }
  g_controller->put_Bounds(r);
}

void NoWebView() {
  const int answer = MessageBoxW(nullptr, L"NEO Notes needs Microsoft Edge WebView2, which is missing on this PC.\n\nOpen Microsoft's download page?", kTitle, MB_YESNO | MB_ICONINFORMATION);
  if (answer == IDYES) ShellExecuteW(nullptr, L"open", L"https://go.microsoft.com/fwlink/p/?LinkId=2124703", nullptr, nullptr, SW_SHOWNORMAL);
  DestroyWindow(g_window);
}

HRESULT OnControllerReady(HRESULT result, ICoreWebView2Controller* controller) {
  if (FAILED(result) || !controller) { NoWebView(); return S_OK; }
  g_controller = controller; g_controller->AddRef();
  g_controller->get_CoreWebView2(&g_web);
  ICoreWebView2Controller2* background = nullptr;
  if (SUCCEEDED(controller->QueryInterface(__uuidof(ICoreWebView2Controller2), reinterpret_cast<void**>(&background)))) {
    background->put_DefaultBackgroundColor(COREWEBVIEW2_COLOR{255, 5, 7, 15});   // no white flash
    background->Release();
  }
  ICoreWebView2Settings* settings = nullptr; g_web->get_Settings(&settings);
  settings->put_AreDevToolsEnabled(FALSE);
  settings->put_IsStatusBarEnabled(FALSE);
  settings->put_IsZoomControlEnabled(FALSE);
  ICoreWebView2Settings3* keys = nullptr;
  if (SUCCEEDED(settings->QueryInterface(__uuidof(ICoreWebView2Settings3), reinterpret_cast<void**>(&keys)))) {
    keys->put_AreBrowserAcceleratorKeysEnabled(FALSE);   // so F5 doesn't reload the page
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
  g_web->AddWebResourceRequestedFilter((g_site + L"/*").c_str(), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL);
  g_web->add_WebResourceRequested(new Callback<ICoreWebView2WebResourceRequestedEventHandler, ICoreWebView2*, ICoreWebView2WebResourceRequestedEventArgs*>(OnRequest), &token);
  // Nothing in the page leads anywhere else, and nothing should be able to take it there
  g_web->add_NavigationStarting(new Callback<ICoreWebView2NavigationStartingEventHandler, ICoreWebView2*, ICoreWebView2NavigationStartingEventArgs*>(
    [](ICoreWebView2*, ICoreWebView2NavigationStartingEventArgs* args) -> HRESULT {
      LPWSTR uri = nullptr; args->get_Uri(&uri);
      if (!uri || g_site + L"/neo-notes-app" != uri) args->put_Cancel(TRUE);
      CoTaskMemFree(uri);
      return S_OK;
    }), &token);
  g_web->add_NewWindowRequested(new Callback<ICoreWebView2NewWindowRequestedEventHandler, ICoreWebView2*, ICoreWebView2NewWindowRequestedEventArgs*>(
    [](ICoreWebView2*, ICoreWebView2NewWindowRequestedEventArgs* args) -> HRESULT { args->put_Handled(TRUE); return S_OK; }), &token);
  FitPage();
  g_web->Navigate((g_site + L"/neo-notes-app").c_str());
  return S_OK;
}

HRESULT OnEnvironmentReady(HRESULT result, ICoreWebView2Environment* environment) {
  if (FAILED(result) || !environment) { NoWebView(); return S_OK; }
  g_environment = environment; g_environment->AddRef();
  environment->CreateCoreWebView2Controller(g_window, new Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler, HRESULT, ICoreWebView2Controller*>(OnControllerReady));
  return S_OK;
}

// ---------------------------------------------------------------- window messages

void Reveal() {
  KillTimer(g_window, TIMER_REVEAL);
  if (IsWindowVisible(g_window)) return;
  ShowWindow(g_window, SW_SHOWNORMAL); SetForegroundWindow(g_window);
}

LRESULT CALLBACK WindowProc(HWND window, UINT message, WPARAM w, LPARAM l) {
  switch (message) {
    case WM_NCCALCSIZE: if (w) return 0; break;                 // the page draws the title bar and the edges
    case WM_NCACTIVATE: return DefWindowProcW(window, message, w, -1);
    case WM_APP_SHOW: Reveal(); return 0;
    case WM_TIMER:
      if (w == TIMER_REVEAL) Reveal();
      if (w == TIMER_SYNC) Tell(L"tick");                       // a page that isn't seen gets its own timers slowed down
      if (w == TIMER_TOP) SetWindowPos(g_pins, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);   // a game may have put itself on top
      return 0;
    case WM_HOTKEY:
      if (w == HOTKEY_SHOW) Tell(L"hotkey|0");
      else if (w == HOTKEY_PIN) Tell(L"copied|" + Copied());
      return 0;
    case WM_GETMINMAXINFO: reinterpret_cast<MINMAXINFO*>(l)->ptMinTrackSize = {static_cast<LONG>(kMinWidth * Scale()), static_cast<LONG>(kMinHeight * Scale())}; return 0;
    case WM_EXITSIZEMOVE: TellWindow(); return 0;
    case WM_DISPLAYCHANGE: MovePins(); break;
    case WM_ACTIVATE:
      g_pin.front = LOWORD(w) != WA_INACTIVE && !HIWORD(w); PinsThrough();   // the pins can be dragged while this window is in front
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
      if (g_pageReady) Tell(L"leave"); else DestroyWindow(window);   // the page saves, then says quit
      return 0;
    case WM_DESTROY:
      DestroyWindow(g_pins);
      if (g_controller) g_controller->Close();
      PostQuitMessage(0);
      return 0;
  }
  return DefWindowProcW(window, message, w, l);
}

}  // namespace

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE, PWSTR, int) {
  // Opening it twice brings the first one forward: two copies would fight over the hotkeys.
  CreateMutexW(nullptr, FALSE, L"Local\\NeoNotes");
  if (GetLastError() == ERROR_ALREADY_EXISTS) {
    if (HWND other = FindWindowW(kClass, nullptr)) { if (IsIconic(other)) ShowWindow(other, SW_RESTORE); SetForegroundWindow(other); }
    return 0;
  }
  if (FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED))) return 1;
  wchar_t site[200]{};                                          // only the test sets this, to sync with itself
  if (const DWORD n = GetEnvironmentVariableW(L"NEO_NOTES_SITE", site, 200); n > 0 && n < 200) g_site = site;

  WNDCLASSEXW c{}; c.cbSize = sizeof(c);
  c.lpfnWndProc = WindowProc; c.hInstance = instance; c.lpszClassName = kClass;
  c.hCursor = LoadCursorW(nullptr, IDC_ARROW);
  c.hIcon = LoadIconW(instance, MAKEINTRESOURCEW(IDI_APP));
  c.hIconSm = static_cast<HICON>(LoadImageW(instance, MAKEINTRESOURCEW(IDI_APP), IMAGE_ICON, GetSystemMetrics(SM_CXSMICON), GetSystemMetrics(SM_CYSMICON), 0));
  RegisterClassExW(&c);
  WNDCLASSEXW p{}; p.cbSize = sizeof(p); p.lpfnWndProc = PinsProc; p.hInstance = instance; p.lpszClassName = kPinsClass;
  RegisterClassExW(&p);

  POINT mouse{}; GetCursorPos(&mouse);
  MONITORINFO monitor{}; monitor.cbSize = sizeof(monitor); GetMonitorInfoW(MonitorFromPoint(mouse, MONITOR_DEFAULTTOPRIMARY), &monitor);
  const RECT& area = monitor.rcWork;
  g_window = CreateWindowExW(0, kClass, kTitle, WS_CAPTION | WS_SYSMENU | WS_MINIMIZEBOX | WS_THICKFRAME, area.left, area.top, 100, 100, nullptr, nullptr, instance, nullptr);
  if (!g_window) return 1;
  // Not owned by the main window, because then they would go away when it is minimised
  g_pins = CreateWindowExW(WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_LAYERED | WS_EX_TRANSPARENT, kPinsClass, L"NEO Notes pins", WS_POPUP, 0, 0, 1, 1, nullptr, nullptr, instance, nullptr);
  if (!g_pins) return 1;
  const int width = static_cast<int>(kWidth * Scale()), height = std::min<int>(static_cast<int>(kHeight * Scale()), area.bottom - area.top);
  RoundCorners(g_window);
  const MARGINS shadow{0, 0, 1, 0}; DwmExtendFrameIntoClientArea(g_window, &shadow);
  SetWindowPos(g_window, nullptr, (area.left + area.right - width) / 2, (area.top + area.bottom - height) / 2, width, height, SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED);
  SetTimer(g_window, TIMER_REVEAL, 8000, nullptr);   // show it anyway if the page is very slow
  SetTimer(g_window, TIMER_SYNC, 20000, nullptr);

  const HRESULT started = CreateCoreWebView2EnvironmentWithOptions(nullptr, (AppFolder(FOLDERID_LocalAppData) + L"\\WebView2").c_str(), nullptr,
    new Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler, HRESULT, ICoreWebView2Environment*>(OnEnvironmentReady));
  if (FAILED(started)) NoWebView();

  MSG m;
  while (GetMessageW(&m, nullptr, 0, 0) > 0) { TranslateMessage(&m); DispatchMessageW(&m); }
  CoUninitialize();
  return 0;
}
