// NEO Clips: the window, hotkeys, tray icon and files. Recording itself is in engine.cpp.
// The window is a WebView2 page (ui/). The two sides talk in plain strings, "name|value|value".
#include "common.h"
#include <windowsx.h>
#include <dwmapi.h>
#include <shellapi.h>
#include <shlobj.h>
#include <mmsystem.h>
#include <shlwapi.h>
#include <wincrypt.h>
#include <algorithm>
#include <cmath>
#include <functional>
#include <thread>
#include "WebView2.h"
#include "engine.h"
#include "resource.h"

namespace {

constexpr wchar_t kClass[] = L"NEOClips", kToastClass[] = L"NEOClipsToast", kTitle[] = L"NEO Clips";
constexpr int kWidth = 1080, kHeight = 720, kMinWidth = 860, kMinHeight = 600;     // at 100% scaling
constexpr UINT WM_APP_SHOW = WM_APP + 1, WM_APP_TELL = WM_APP + 2, WM_APP_SAVED = WM_APP + 3, WM_APP_TRAY = WM_APP + 4;
enum { TIMER_STATUS = 1, TIMER_REVEAL = 2, TIMER_TOAST = 3 };
constexpr int kLengths[] = {30, 60, 120, 300, 600}, kRecordKey = 5, kHotkeys = 6;

HWND g_window = nullptr, g_toast = nullptr;
ICoreWebView2Controller* g_controller = nullptr;
ICoreWebView2* g_web = nullptr;
std::unique_ptr<Engine> g_engine;
bool g_pageReady = false, g_hidden = false;
struct Options { wstring folder; bool sound = true, toast = true, tray = true; } g_options;
wstring g_source, g_recording;             // the file being recorded, empty when not
UINT g_taskbarCreated = 0;

// ---------------------------------------------------------------- talking to the page

void Tell(const wstring& message) { if (g_web) g_web->PostWebMessageAsString(message.c_str()); }
void TellLater(wstring message) { auto* text = new wstring(std::move(message)); if (!PostMessageW(g_window, WM_APP_TELL, 0, reinterpret_cast<LPARAM>(text))) delete text; }    // from any thread

wstring Clean(wstring text) { for (wchar_t& c : text) if (c == L'|' || c < 32) c = L' '; return text; }

// ---------------------------------------------------------------- files

wstring KnownFolder(REFKNOWNFOLDERID id) { PWSTR path = nullptr; wstring folder; if (SUCCEEDED(SHGetKnownFolderPath(id, KF_FLAG_CREATE, nullptr, &path))) folder = path; CoTaskMemFree(path); return folder; }
wstring AppFolder(REFKNOWNFOLDERID id) { const wstring folder = KnownFolder(id) + L"\\NEO Clips"; CreateDirectoryW(folder.c_str(), nullptr); return folder; }
wstring DefaultFolder() { return KnownFolder(FOLDERID_Videos) + L"\\NEO Clips"; }
wstring ClipFolder() { const wstring folder = g_options.folder.empty() ? DefaultFolder() : g_options.folder; SHCreateDirectoryExW(nullptr, folder.c_str(), nullptr); return folder; }

wstring FromUtf8(const char* text, int size) {
  if (size <= 0) return L"";
  wstring out(MultiByteToWideChar(CP_UTF8, 0, text, size, nullptr, 0), L'\0');
  MultiByteToWideChar(CP_UTF8, 0, text, size, &out[0], static_cast<int>(out.size()));
  return out;
}
bool WriteUtf8(const wstring& path, const wstring& text) {
  const int size = WideCharToMultiByte(CP_UTF8, 0, text.c_str(), static_cast<int>(text.size()), nullptr, 0, nullptr, nullptr);
  std::vector<char> data(size);
  WideCharToMultiByte(CP_UTF8, 0, text.c_str(), static_cast<int>(text.size()), data.data(), size, nullptr, nullptr);
  const wstring half = path + L".new";
  const HANDLE file = CreateFileW(half.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr);
  if (file == INVALID_HANDLE_VALUE) return false;
  DWORD written = 0; const bool ok = WriteFile(file, data.data(), size, &written, nullptr) && written == static_cast<DWORD>(size);
  CloseHandle(file);
  return ok && MoveFileExW(half.c_str(), path.c_str(), MOVEFILE_REPLACE_EXISTING);
}
wstring LoadSettings() {
  const HANDLE file = CreateFileW((AppFolder(FOLDERID_RoamingAppData) + L"\\settings.json").c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr);
  if (file == INVALID_HANDLE_VALUE) return L"{}";
  std::vector<char> data(64 * 1024); DWORD read = 0;
  ReadFile(file, data.data(), static_cast<DWORD>(data.size()), &read, nullptr); CloseHandle(file);
  return FromUtf8(data.data(), static_cast<int>(read));
}

wstring FileName(wstring name) {
  for (wchar_t& c : name) if (c < 32 || wcschr(L"<>:\"/\\|?*", c)) c = L' ';
  while (!name.empty() && (name.back() == L' ' || name.back() == L'.')) name.pop_back();
  while (!name.empty() && name.front() == L' ') name.erase(0, 1);
  return name.substr(0, 120);
}
// The page only ever names a file; it can't point outside the clips folder.
bool PlainName(const wstring& name) { return !name.empty() && name == FileName(name) && name.size() > 4 && !_wcsicmp(name.c_str() + name.size() - 4, L".mp4"); }
wstring FreePath(const wstring& folder, const wstring& name) {
  wstring path = folder + L"\\" + name + L".mp4";
  for (int i = 2; GetFileAttributesW(path.c_str()) != INVALID_FILE_ATTRIBUTES; i++) path = folder + L"\\" + name + L" (" + std::to_wstring(i) + L").mp4";
  return path;
}

// What clips are called after: the game or app in front, by the name in its exe ("Rocket League").
wstring AppName() {
  const HWND front = g_source.rfind(L"window:", 0) == 0 ? Engine::FindTarget(g_source) : GetForegroundWindow();
  DWORD pid = 0; if (front) GetWindowThreadProcessId(front, &pid);
  if (!pid || pid == GetCurrentProcessId()) return L"Screen";
  const HANDLE process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid); if (!process) return L"Screen";
  wchar_t path[1024]; DWORD size = 1024; const bool known = QueryFullProcessImageNameW(process, 0, path, &size); CloseHandle(process);
  if (!known) return L"Screen";
  wstring name(path, size); name = name.substr(name.rfind(L'\\') + 1);
  if (!_wcsicmp(name.c_str(), L"explorer.exe")) return L"Screen";
  const DWORD bytes = GetFileVersionInfoSizeW(path, nullptr); std::vector<BYTE> info(bytes);
  struct { WORD language, codepage; }* languages = nullptr; UINT length = 0;
  if (bytes && GetFileVersionInfoW(path, 0, bytes, info.data()) && VerQueryValueW(info.data(), L"\\VarFileInfo\\Translation", reinterpret_cast<void**>(&languages), &length) && length >= 4)
    for (const wchar_t* field : {L"FileDescription", L"ProductName"}) {
      wchar_t query[80]; swprintf_s(query, L"\\StringFileInfo\\%04x%04x\\%s", languages->language, languages->codepage, field);
      wchar_t* text = nullptr; if (VerQueryValueW(info.data(), query, reinterpret_cast<void**>(&text), &length) && length > 1 && !FileName(text).empty()) return FileName(text).substr(0, 60);
    }
  return FileName(name.substr(0, name.rfind(L'.')));
}
wstring NewPath() {
  SYSTEMTIME t; GetLocalTime(&t); wchar_t when[40];
  swprintf_s(when, L" %04d-%02d-%02d %02d.%02d.%02d", t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond);
  return FreePath(ClipFolder(), AppName() + when);
}

// Lists the folder on another thread: opening every file takes a moment when there are hundreds.
void ListClips() {
  std::thread([folder = ClipFolder(), recording = g_recording] {
    static std::mutex one; static std::vector<std::pair<wstring, wstring>> known; std::lock_guard hold(one);     // what was read before
    std::vector<std::pair<wstring, wstring>> now; wstring out = L"clips|";
    WIN32_FIND_DATAW f; const HANDLE find = FindFirstFileW((folder + L"\\*.mp4").c_str(), &f);
    if (find != INVALID_HANDLE_VALUE) do {
      const wstring name = f.cFileName, path = folder + L"\\" + name;
      if (f.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY || !_wcsicmp(path.c_str(), recording.c_str()) || !PlainName(name)) continue;
      const unsigned long long size = static_cast<unsigned long long>(f.nFileSizeHigh) << 32 | f.nFileSizeLow, time = static_cast<unsigned long long>(f.ftLastWriteTime.dwHighDateTime) << 32 | f.ftLastWriteTime.dwLowDateTime;
      const wstring key = path + L"|" + std::to_wstring(size) + L"|" + std::to_wstring(time);
      const auto old = std::find_if(known.begin(), known.end(), [&](const auto& k) { return k.first == key; });
      wstring about;
      if (old != known.end()) about = old->second;
      else {
        mp4::Reader reader; reader.open(path, false);
        about = std::to_wstring(static_cast<long long>(reader.info.seconds * 1000)) + L"|" + std::to_wstring(reader.info.width) + L"|" + std::to_wstring(reader.info.height);
      }
      now.push_back({key, about});
      out += name + L"|" + std::to_wstring(size) + L"|" + std::to_wstring(time / 10000 - 11644473600000ull) + L"|" + about + L"\n";
    } while (FindNextFileW(find, &f));
    if (find != INVALID_HANDLE_VALUE) FindClose(find);
    known = std::move(now);
    TellLater(std::move(out));
  }).detach();
}

bool ToRecycleBin(const wstring& path) {
  wstring from = path; from.push_back(L'\0');
  SHFILEOPSTRUCTW op{}; op.wFunc = FO_DELETE; op.pFrom = from.c_str(); op.fFlags = FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_SILENT | FOF_NOERRORUI;
  return SHFileOperationW(&op) == 0 && !op.fAnyOperationsAborted;
}

// Puts the file itself on the clipboard, so Ctrl+V in Discord or a folder drops the video in.
bool CopyFile(const wstring& path) {
  const size_t bytes = sizeof(DROPFILES) + (path.size() + 2) * sizeof(wchar_t);
  const HGLOBAL memory = GlobalAlloc(GHND, bytes); if (!memory) return false;
  auto* drop = static_cast<DROPFILES*>(GlobalLock(memory)); drop->pFiles = sizeof(DROPFILES); drop->fWide = TRUE;
  memcpy(drop + 1, path.c_str(), path.size() * sizeof(wchar_t)); GlobalUnlock(memory);
  if (!OpenClipboard(g_window)) { GlobalFree(memory); return false; }
  EmptyClipboard(); const bool ok = SetClipboardData(CF_HDROP, memory) != nullptr; CloseClipboard();
  if (!ok) GlobalFree(memory);
  return ok;
}

void ChooseFolder() {
  ComPtr<IFileOpenDialog> dialog; if (FAILED(CoCreateInstance(CLSID_FileOpenDialog, nullptr, CLSCTX_ALL, IID_PPV_ARGS(&dialog)))) return;
  DWORD flags = 0; dialog->GetOptions(&flags); dialog->SetOptions(flags | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM);
  ComPtr<IShellItem> item; PWSTR path = nullptr;
  if (SUCCEEDED(dialog->Show(g_window)) && SUCCEEDED(dialog->GetResult(&item)) && SUCCEEDED(item->GetDisplayName(SIGDN_FILESYSPATH, &path))) Tell(L"folder|" + wstring(path));
  CoTaskMemFree(path);
}

void Autostart(bool on) {
  HKEY key; if (RegCreateKeyExW(HKEY_CURRENT_USER, L"Software\\Microsoft\\Windows\\CurrentVersion\\Run", 0, nullptr, 0, KEY_SET_VALUE, nullptr, &key, nullptr)) return;
  if (on) {
    wchar_t exe[1024]; GetModuleFileNameW(nullptr, exe, 1024); const wstring command = L"\"" + wstring(exe) + L"\" --tray";
    RegSetValueExW(key, kTitle, 0, REG_SZ, reinterpret_cast<const BYTE*>(command.c_str()), static_cast<DWORD>((command.size() + 1) * sizeof(wchar_t)));
  } else RegDeleteValueW(key, kTitle);
  RegCloseKey(key);
}

// ---------------------------------------------------------------- the little message in the corner

struct { wstring text; COLORREF dot = 0; } g_message;

HFONT PixelFont(UINT dpi) { return CreateFontW(-8 * std::max(1, static_cast<int>(dpi * 2 / 96)), 0, 0, 0, FW_NORMAL, 0, 0, 0, DEFAULT_CHARSET, 0, 0, NONANTIALIASED_QUALITY, 0, L"NEO Pixel 8"); }

LRESULT CALLBACK ToastProc(HWND toast, UINT message, WPARAM w, LPARAM l) {
  if (message == WM_TIMER) { KillTimer(toast, TIMER_TOAST); ShowWindow(toast, SW_HIDE); return 0; }
  if (message == WM_NCHITTEST) return HTTRANSPARENT;
  if (message == WM_PAINT) {
    PAINTSTRUCT ps; const HDC dc = BeginPaint(toast, &ps); RECT r; GetClientRect(toast, &r);
    const UINT dpi = GetDpiForWindow(toast); const int pixel = std::max(1, static_cast<int>(dpi * 2 / 96));
    HBRUSH back = CreateSolidBrush(RGB(16, 19, 32)); FillRect(dc, &r, back); DeleteObject(back);
    HBRUSH dot = CreateSolidBrush(g_message.dot); const int size = pixel * 4, y = (r.bottom - size) / 2; const RECT d{pixel * 7, y, pixel * 7 + size, y + size}; FillRect(dc, &d, dot); DeleteObject(dot);
    const HFONT font = PixelFont(dpi); const HGDIOBJ old = SelectObject(dc, font);
    SetBkMode(dc, TRANSPARENT); SetTextColor(dc, RGB(230, 231, 234));
    TextOutW(dc, pixel * 15, (r.bottom - pixel * 8) / 2, g_message.text.c_str(), static_cast<int>(g_message.text.size()));
    SelectObject(dc, old); DeleteObject(font); EndPaint(toast, &ps); return 0;
  }
  return DefWindowProcW(toast, message, w, l);
}

// Top right of the screen in use. Shown over games, but left out of recordings.
void Toast(const wstring& text, COLORREF dot) {
  if (!g_options.toast || !g_toast) return;
  g_message = {text, dot};
  const HWND front = GetForegroundWindow();
  MONITORINFO monitor{}; monitor.cbSize = sizeof(monitor); GetMonitorInfoW(MonitorFromWindow(front, MONITOR_DEFAULTTOPRIMARY), &monitor);
  SetWindowPos(g_toast, HWND_TOPMOST, monitor.rcMonitor.left + 8, monitor.rcMonitor.top + 8, 0, 0, SWP_NOSIZE | SWP_NOACTIVATE);     // so it takes that screen's scaling
  const UINT dpi = GetDpiForWindow(g_toast); const int pixel = std::max(1, static_cast<int>(dpi * 2 / 96));
  const HDC dc = GetDC(g_toast); const HFONT font = PixelFont(dpi); const HGDIOBJ old = SelectObject(dc, font);
  SIZE size{}; GetTextExtentPoint32W(dc, text.c_str(), static_cast<int>(text.size()), &size);
  SelectObject(dc, old); DeleteObject(font); ReleaseDC(g_toast, dc);
  const int w = size.cx + pixel * 22, h = pixel * 22, gap = MulDiv(20, dpi, 96);
  SetWindowPos(g_toast, HWND_TOPMOST, monitor.rcMonitor.right - w - gap, monitor.rcMonitor.top + gap, w, h, SWP_NOACTIVATE | SWP_SHOWWINDOW);
  InvalidateRect(g_toast, nullptr, FALSE); SetTimer(g_toast, TIMER_TOAST, 2400, nullptr);
}

// Two soft notes, made here so no sound file is needed: going up when something was saved or started, down otherwise.
void Chime(bool up) {
  if (!g_options.sound) return;
  static std::vector<BYTE> waves[2];
  std::vector<BYTE>& wave = waves[up];
  if (wave.empty()) {
    constexpr int rate = 44100, samples = rate * 26 / 100;
    const auto put = [&](DWORD v, int bytes) { for (int i = 0; i < bytes; i++) wave.push_back(static_cast<BYTE>(v >> (8 * i))); };
    const auto tag = [&](const char* t) { wave.insert(wave.end(), t, t + 4); };
    tag("RIFF"); put(36 + samples * 2, 4); tag("WAVE"); tag("fmt "); put(16, 4); put(1, 2); put(1, 2); put(rate, 4); put(rate * 2, 4); put(2, 2); put(16, 2); tag("data"); put(samples * 2, 4);
    for (int i = 0; i < samples; i++) {
      double v = 0;
      for (int note = 0; note < 2; note++) { const double t = (i - note * rate * .08) / rate; if (t > 0) v += std::sin(6.28318 * (note == (up ? 0 : 1) ? 784 : 1175) * t) * std::exp(-t * 22) * std::min(1., t * 400); }
      put(static_cast<WORD>(static_cast<short>(v * 4200)), 2);
    }
  }
  PlaySoundW(reinterpret_cast<LPCWSTR>(wave.data()), nullptr, SND_MEMORY | SND_ASYNC | SND_NODEFAULT);
}

wstring Length(double seconds) {
  const int s = std::max(1, static_cast<int>(seconds + .5));
  if (s < 60) return std::to_wstring(s) + (s == 1 ? L" second" : L" seconds");
  if (s % 60 == 0) return std::to_wstring(s / 60) + (s == 60 ? L" minute" : L" minutes");
  return std::to_wstring(s / 60) + L" min " + std::to_wstring(s % 60) + L" s";
}

// ---------------------------------------------------------------- tray icon

void Tray(DWORD action) {
  NOTIFYICONDATAW icon{}; icon.cbSize = sizeof(icon); icon.hWnd = g_window; icon.uID = 1; icon.uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP; icon.uCallbackMessage = WM_APP_TRAY;
  const bool recording = g_engine && g_engine->Recording();
  icon.hIcon = static_cast<HICON>(LoadImageW(GetModuleHandleW(nullptr), MAKEINTRESOURCEW(recording ? IDI_RECORDING : IDI_APP), IMAGE_ICON, GetSystemMetrics(SM_CXSMICON), GetSystemMetrics(SM_CYSMICON), LR_SHARED));
  wcscpy_s(icon.szTip, recording ? L"NEO Clips: recording" : g_engine && g_engine->Replay() ? L"NEO Clips: replay is on" : L"NEO Clips");
  Shell_NotifyIconW(action, &icon);
}

void ShowPage(bool on) { g_hidden = !on; if (g_controller) g_controller->put_IsVisible(on); if (on) SetTimer(g_window, TIMER_STATUS, 250, nullptr); else KillTimer(g_window, TIMER_STATUS); }

void ShowMain() {
  if (IsIconic(g_window)) ShowWindow(g_window, SW_RESTORE); else ShowWindow(g_window, SW_SHOW);
  SetForegroundWindow(g_window); ShowPage(true); ListClips();
}

// ---------------------------------------------------------------- recording

void Save(int seconds) {
  const EngineStatus s = g_engine->Status();
  if (s.state != EngineState::Running || !g_engine->Replay()) { Chime(false); Toast(L"Replay is off, nothing saved", RGB(255, 211, 106)); Tell(L"off"); return; }
  g_engine->SaveReplay(seconds, NewPath());
}

void Record(bool on) {
  if (on == g_engine->Recording()) return;
  if (on) { g_recording = NewPath(); g_engine->StartRecording(g_recording); Chime(true); Toast(L"Recording", RGB(255, 51, 70)); }
  else g_engine->StopRecording();
  Tray(NIM_MODIFY); if (g_web) SendMessageW(g_window, WM_TIMER, TIMER_STATUS, 0);
}

struct SavedClip { bool recording, ok; wstring path; double seconds; };

void OnSaved(const SavedClip& s) {
  if (s.recording) { g_recording.clear(); Tray(NIM_MODIFY); }
  Chime(s.ok);
  if (s.ok) Toast(s.recording ? L"Recording saved, " + Length(s.seconds) : L"Saved the last " + Length(s.seconds), RGB(79, 212, 107));
  else Toast(s.recording ? L"The recording could not be saved" : L"The clip could not be saved", RGB(255, 211, 106));
  Tell(wstring(L"saved|") + (s.recording ? L"1|" : L"0|") + (s.ok ? L"1|" : L"0|") + s.path.substr(s.path.rfind(L'\\') + 1) + L"|" + std::to_wstring(s.seconds));
  ListClips();
}

void TellStatus() {
  if (!g_pageReady || g_hidden) return;
  const EngineStatus s = g_engine->Status(); const Audio::Levels& l = g_engine->levels;
  static const wchar_t* names[] = {L"off", L"starting", L"running", L"waiting", L"failed"};
  wchar_t text[600];
  swprintf_s(text, L"status|%s|%s|%s|%d|%d|%d|%d|%d|%.2f|%.2f|%llu|%lld|%lld|%.3f|%.3f|%d|%d", names[static_cast<int>(s.state)], Clean(s.problem).c_str(), Clean(s.encoder).c_str(), s.hardware, s.recording, s.width, s.height, s.fps, s.buffered, s.recorded, static_cast<unsigned long long>(s.memory), s.pictures, s.dropped,
    l.systemPeak.load(), l.micPeak.load(), l.micBlocked.load(), g_engine->Replay());
  Tell(text);
}

wstring Sources() {
  wstring out = L"sources|";
  struct Screens { wstring* out; int count; } screens{&out, 0};
  EnumDisplayMonitors(nullptr, nullptr, [](HMONITOR m, HDC, LPRECT, LPARAM p) -> BOOL {
    auto& s = *reinterpret_cast<Screens*>(p); MONITORINFOEXW info{}; info.cbSize = sizeof(info); if (!GetMonitorInfoW(m, &info)) return TRUE;
    const bool main = info.dwFlags & MONITORINFOF_PRIMARY; const RECT& r = info.rcMonitor;
    *s.out += wstring(L"screen:") + (main ? L"" : info.szDevice) + L"\t" + (main ? L"Main screen" : L"Screen " + std::to_wstring(++s.count + 1)) + L" (" + std::to_wstring(r.right - r.left) + L" x " + std::to_wstring(r.bottom - r.top) + L")\n";
    return TRUE; }, reinterpret_cast<LPARAM>(&screens));
  EnumWindows([](HWND w, LPARAM p) -> BOOL {
    wchar_t title[200]; DWORD pid = 0; GetWindowThreadProcessId(w, &pid); int cloaked = 0;
    DwmGetWindowAttribute(w, DWMWA_CLOAKED, &cloaked, sizeof(cloaked));
    if (!IsWindowVisible(w) || cloaked || pid == GetCurrentProcessId() || GetWindow(w, GW_OWNER) || GetWindowLongW(w, GWL_EXSTYLE) & WS_EX_TOOLWINDOW || !GetWindowTextW(w, title, 200)) return TRUE;
    const HANDLE process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid); if (!process) return TRUE;
    wchar_t path[1024]; DWORD size = 1024; const bool known = QueryFullProcessImageNameW(process, 0, path, &size); CloseHandle(process); if (!known) return TRUE;
    const wstring whole(path, size), exe = whole.substr(whole.rfind(L'\\') + 1);
    if (!wcscmp(title, L"Program Manager")) return TRUE;
    *reinterpret_cast<wstring*>(p) += L"window:" + std::to_wstring(reinterpret_cast<intptr_t>(w)) + L":" + exe + L"\t" + Clean(title) + L"\n";
    return TRUE; }, reinterpret_cast<LPARAM>(&out));
  return out;
}

// ---------------------------------------------------------------- messages from the page

void Leave() { DestroyWindow(g_window); }

void OnPageMessage(const wstring& message) {
  std::vector<wstring> part;
  for (size_t from = 0;;) {
    const size_t bar = message.find(L'|', from);
    part.push_back(message.substr(from, bar == wstring::npos ? bar : bar - from));
    if (bar == wstring::npos) break;
    from = bar + 1;
  }
  const wstring name = part[0]; part.resize(16);
  const auto number = [&](size_t i) { return _wcstoi64(part[i].c_str(), nullptr, 10); };
  const auto clip = [&](size_t i) { return PlainName(part[i]) ? ClipFolder() + L"\\" + part[i] : wstring(); };
  const auto answer = [&](const wchar_t* what, bool ok, const wstring& about = L"") { Tell(wstring(L"did|") + what + (ok ? L"|1|" : L"|0|") + about); };

  if (name == L"ready") {
    g_pageReady = true;
    Tell(L"about|" + FromUtf8(APP_VERSION, sizeof(APP_VERSION) - 1) + L"|" + DefaultFolder()); Tell(L"init|" + LoadSettings());
  }
  else if (name == L"shown") PostMessageW(g_window, WM_APP_SHOW, 0, 0);
  else if (name == L"config") {
    EngineConfig c; c.source = g_source = part[1]; c.fps = std::clamp<int>(static_cast<int>(number(2)), 30, 120); c.height = static_cast<int>(number(3)); c.quality = static_cast<int>(number(4)); c.cursor = number(5) != 0; c.mic = part[6];
    Audio::Levels& l = g_engine->levels;
    l.system = number(7) != 0; l.systemVolume = number(8) / 100.f; l.mic = number(9) != 0; l.micVolume = number(10) / 100.f;
    g_engine->SetBuffer(std::clamp<int>(static_cast<int>(number(11)), 30, 600)); g_engine->Configure(c);
  }
  else if (name == L"options") { g_options = {part[1], number(2) != 0, number(3) != 0, number(4) != 0}; Autostart(number(5) != 0); ListClips(); }
  else if (name == L"replay") { g_engine->SetReplay(number(1) != 0); Tray(NIM_MODIFY); TellStatus(); }
  else if (name == L"save") Save(static_cast<int>(number(1)));
  else if (name == L"record") Record(number(1) != 0);
  else if (name == L"store") { if (!WriteUtf8(AppFolder(FOLDERID_RoamingAppData) + L"\\settings.json", message.substr(6))) answer(L"store", false); }
  else if (name == L"hotkey") {
    const int id = static_cast<int>(number(1)); const UINT key = static_cast<UINT>(number(3)); if (id < 0 || id >= kHotkeys) return;
    UnregisterHotKey(g_window, id);
    if (key && !RegisterHotKey(g_window, id, static_cast<UINT>(number(2)) | MOD_NOREPEAT, key)) Tell(L"hotkeyfailed|" + std::to_wstring(id));
  }
  else if (name == L"sources") Tell(Sources());
  else if (name == L"mics") { wstring out = L"mics|"; for (const AudioDevice& d : Microphones()) out += d.id + L"\t" + Clean(d.name) + L"\n"; Tell(out); }
  else if (name == L"list") ListClips();
  else if (name == L"openfolder") ShellExecuteW(g_window, L"open", ClipFolder().c_str(), nullptr, nullptr, SW_SHOWNORMAL);
  else if (name == L"choosefolder") ChooseFolder();
  else if (name == L"reveal" && !clip(1).empty()) {
    if (PIDLIST_ABSOLUTE item = ILCreateFromPathW(clip(1).c_str())) { SHOpenFolderAndSelectItems(item, 0, nullptr, 0); ILFree(item); }
  }
  else if (name == L"copy" && !clip(1).empty()) answer(L"copy", CopyFile(clip(1)));
  else if (name == L"delete" && !clip(1).empty()) { answer(L"delete", ToRecycleBin(clip(1))); ListClips(); }
  else if (name == L"rename" && !clip(1).empty()) {
    const wstring wanted = FileName(part[2]); const wstring to = ClipFolder() + L"\\" + wanted + L".mp4";
    const bool ok = !wanted.empty() && (!_wcsicmp(to.c_str(), clip(1).c_str()) || GetFileAttributesW(to.c_str()) == INVALID_FILE_ATTRIBUTES) && MoveFileW(clip(1).c_str(), to.c_str());
    answer(L"rename", ok, wanted + L".mp4"); ListClips();
  }
  else if (name == L"trim" && !clip(1).empty()) {
    const wstring from = clip(1), to = FreePath(ClipFolder(), part[1].substr(0, part[1].size() - 4) + L" trimmed"); const double start = number(2) / 1000., end = number(3) / 1000.;
    std::thread([=] {
      const bool ok = mp4::trim(from, to, start, end); if (!ok) DeleteFileW(to.c_str());
      TellLater(wstring(L"did|trim|") + (ok ? L"1|" : L"0|") + to.substr(to.rfind(L'\\') + 1)); PostMessageW(g_window, WM_APP_TELL, 1, 0);
    }).detach();
  }
  else if (name == L"drag") { ReleaseCapture(); POINT p; GetCursorPos(&p); PostMessageW(g_window, WM_NCLBUTTONDOWN, HTCAPTION, MAKELPARAM(p.x, p.y)); }
  else if (name == L"minimize") ShowWindow(g_window, SW_MINIMIZE);
  else if (name == L"maximize") ShowWindow(g_window, IsZoomed(g_window) ? SW_RESTORE : SW_MAXIMIZE);
  else if (name == L"close") PostMessageW(g_window, WM_CLOSE, 0, 0);
  else if (name == L"quit") Leave();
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

struct Resource { const BYTE* data = nullptr; DWORD size = 0; };
Resource LoadBytes(int id) {
  const HRSRC found = FindResourceW(nullptr, MAKEINTRESOURCEW(id), MAKEINTRESOURCEW(10) /*RT_RCDATA*/); if (!found) return {};
  return {static_cast<const BYTE*>(LockResource(LoadResource(nullptr, found))), SizeofResource(nullptr, found)};
}
wstring LoadText(int id) { const Resource b = LoadBytes(id); return FromUtf8(reinterpret_cast<const char*>(b.data), static_cast<int>(b.size)); }
wstring LoadBase64(int id) {
  const Resource b = LoadBytes(id); constexpr DWORD format = CRYPT_STRING_BASE64 | CRYPT_STRING_NOCRLF; DWORD length = 0;
  if (!b.size || !CryptBinaryToStringW(b.data, b.size, format, nullptr, &length)) return L"";
  wstring out(length, L'\0'); if (!CryptBinaryToStringW(b.data, b.size, format, &out[0], &length)) return L"";
  out.resize(length); return out;      // the first call counted the ending zero
}

// The page is written to a file because only a page from disk may play videos from disk.
wstring PageFile() {
  wstring page = LoadText(IDR_PAGE);
  const auto put = [&](const wstring& mark, const wstring& text) { const size_t at = page.find(mark); if (at != wstring::npos) page.replace(at, mark.size(), text); };
  put(L"/*APP*/", LoadText(IDR_APP)); put(L"/*FONT*/", LoadBase64(IDR_FONT));
  const wstring path = AppFolder(FOLDERID_LocalAppData) + L"\\window.html"; WriteUtf8(path, page);
  return path;
}

void FitPage() {
  if (!g_controller) return;
  RECT r; GetClientRect(g_window, &r);
  ICoreWebView2Controller3* scaled = nullptr;
  if (SUCCEEDED(g_controller->QueryInterface(__uuidof(ICoreWebView2Controller3), reinterpret_cast<void**>(&scaled)))) {
    // Follow the screen's scaling only. The "text size" setting would make the page too big for its window.
    scaled->put_ShouldDetectMonitorScaleChanges(FALSE); scaled->put_RasterizationScale(GetDpiForWindow(g_window) / 96.0); scaled->Release();
  }
  g_controller->put_Bounds(r);
}

void NoWebView() {
  const int answer = MessageBoxW(nullptr, L"NEO Clips needs Microsoft Edge WebView2, which is missing on this PC.\n\nOpen Microsoft's download page?", kTitle, MB_YESNO | MB_ICONINFORMATION);
  if (answer == IDYES) ShellExecuteW(nullptr, L"open", L"https://go.microsoft.com/fwlink/p/?LinkId=2124703", nullptr, nullptr, SW_SHOWNORMAL);
  Leave();
}

HRESULT OnControllerReady(HRESULT result, ICoreWebView2Controller* controller) {
  if (FAILED(result) || !controller) { NoWebView(); return S_OK; }
  g_controller = controller; g_controller->AddRef(); g_controller->get_CoreWebView2(&g_web);
  ICoreWebView2Controller2* background = nullptr;
  if (SUCCEEDED(controller->QueryInterface(__uuidof(ICoreWebView2Controller2), reinterpret_cast<void**>(&background)))) { background->put_DefaultBackgroundColor(COREWEBVIEW2_COLOR{255, 0, 0, 0}); background->Release(); }   // no white flash
  ICoreWebView2Settings* settings = nullptr; g_web->get_Settings(&settings);
  settings->put_AreDefaultContextMenusEnabled(FALSE); settings->put_AreDevToolsEnabled(FALSE); settings->put_IsStatusBarEnabled(FALSE); settings->put_IsZoomControlEnabled(FALSE);
  ICoreWebView2Settings3* keys = nullptr;
  if (SUCCEEDED(settings->QueryInterface(__uuidof(ICoreWebView2Settings3), reinterpret_cast<void**>(&keys)))) { keys->put_AreBrowserAcceleratorKeysEnabled(FALSE); keys->Release(); }     // so F5, F7 and friends can be hotkeys
  settings->Release();
  EventRegistrationToken token;
  g_web->add_WebMessageReceived(new Callback<ICoreWebView2WebMessageReceivedEventHandler, ICoreWebView2*, ICoreWebView2WebMessageReceivedEventArgs*>(
    [](ICoreWebView2*, ICoreWebView2WebMessageReceivedEventArgs* args) -> HRESULT {
      LPWSTR text = nullptr; if (SUCCEEDED(args->TryGetWebMessageAsString(&text)) && text) OnPageMessage(text);
      CoTaskMemFree(text); return S_OK;
    }), &token);
  // Only our own page, even if a file is dropped on the window
  g_web->add_NavigationStarting(new Callback<ICoreWebView2NavigationStartingEventHandler, ICoreWebView2*, ICoreWebView2NavigationStartingEventArgs*>(
    [](ICoreWebView2*, ICoreWebView2NavigationStartingEventArgs* args) -> HRESULT { static bool first = true; if (!first) args->put_Cancel(TRUE); first = false; return S_OK; }), &token);
  FitPage();
  wchar_t url[2100]; DWORD length = 2100;
  if (FAILED(UrlCreateFromPathW(PageFile().c_str(), url, &length, 0))) { NoWebView(); return S_OK; }
  g_web->Navigate(url);
  return S_OK;
}

HRESULT OnEnvironmentReady(HRESULT result, ICoreWebView2Environment* environment) {
  if (FAILED(result) || !environment) { NoWebView(); return S_OK; }
  environment->CreateCoreWebView2Controller(g_window, new Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler, HRESULT, ICoreWebView2Controller*>(OnControllerReady));
  return S_OK;
}

// ---------------------------------------------------------------- window

void TrayMenu() {
  const HMENU menu = CreatePopupMenu(); const bool recording = g_engine->Recording(), replay = g_engine->Replay();
  AppendMenuW(menu, MF_STRING, 1, L"Open NEO Clips");
  AppendMenuW(menu, MF_STRING | (replay ? 0 : MF_GRAYED), 2, L"Save the last 30 seconds");
  AppendMenuW(menu, MF_STRING, 3, recording ? L"Stop recording" : L"Start recording");
  AppendMenuW(menu, MF_STRING, 4, L"Open the clips folder");
  AppendMenuW(menu, MF_SEPARATOR, 0, nullptr); AppendMenuW(menu, MF_STRING, 5, L"Quit");
  SetMenuDefaultItem(menu, 1, FALSE);
  POINT p; GetCursorPos(&p); SetForegroundWindow(g_window);
  switch (TrackPopupMenu(menu, TPM_RETURNCMD | TPM_NONOTIFY | TPM_RIGHTBUTTON, p.x, p.y, 0, g_window, nullptr)) {
    case 1: ShowMain(); break; case 2: Save(30); break; case 3: Record(!recording); break;
    case 4: ShellExecuteW(g_window, L"open", ClipFolder().c_str(), nullptr, nullptr, SW_SHOWNORMAL); break; case 5: Leave(); break;
  }
  DestroyMenu(menu);
}

bool g_startHidden = false;
void Reveal() { KillTimer(g_window, TIMER_REVEAL); if (g_startHidden) { g_startHidden = false; ShowPage(false); return; } if (!IsWindowVisible(g_window)) { ShowWindow(g_window, SW_SHOWNORMAL); SetForegroundWindow(g_window); } ShowPage(true); }

LRESULT CALLBACK WindowProc(HWND window, UINT message, WPARAM w, LPARAM l) {
  if (g_taskbarCreated && message == g_taskbarCreated) { Tray(NIM_ADD); return 0; }      // Explorer restarted
  switch (message) {
    case WM_NCCALCSIZE:
      if (w) {      // The page draws the title bar. The thin invisible edges stay, for resizing.
        RECT& r = reinterpret_cast<NCCALCSIZE_PARAMS*>(l)->rgrc[0]; const UINT dpi = GetDpiForWindow(window);
        const int edge = GetSystemMetricsForDpi(SM_CXFRAME, dpi) + GetSystemMetricsForDpi(SM_CXPADDEDBORDER, dpi);
        r.left += edge; r.right -= edge; r.bottom -= edge; if (IsZoomed(window)) r.top += edge;
        return 0;
      }
      break;
    case WM_GETMINMAXINFO: { const UINT dpi = GetDpiForWindow(window); reinterpret_cast<MINMAXINFO*>(l)->ptMinTrackSize = {MulDiv(kMinWidth, dpi, 96), MulDiv(kMinHeight, dpi, 96)}; return 0; }
    case WM_APP_SHOW: Reveal(); Tell(L"shown"); return 0;     // told even if the timer already showed the window on a slow start
    case WM_APP_TELL: if (w == 1) ListClips(); else { const std::unique_ptr<wstring> text(reinterpret_cast<wstring*>(l)); Tell(*text); } return 0;
    case WM_APP_SAVED: { const std::unique_ptr<SavedClip> clip(reinterpret_cast<SavedClip*>(l)); OnSaved(*clip); return 0; }
    case WM_APP_TRAY: if (l == WM_LBUTTONUP) ShowMain(); else if (l == WM_RBUTTONUP) TrayMenu(); return 0;
    case WM_TIMER: if (w == TIMER_STATUS) TellStatus(); if (w == TIMER_REVEAL) Reveal(); return 0;
    case WM_HOTKEY:
      if (w == kRecordKey) Record(!g_engine->Recording()); else if (w < kRecordKey) Save(kLengths[w]);
      return 0;
    case WM_ACTIVATE: Tell(LOWORD(w) == WA_INACTIVE ? L"active|0" : L"active|1"); break;
    case WM_NCACTIVATE: return DefWindowProcW(window, message, w, -1);
    case WM_SETFOCUS: if (g_controller) g_controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC); return 0;
    case WM_SIZE:
      if (g_pageReady && IsWindowVisible(window)) ShowPage(w != SIZE_MINIMIZED);      // nothing is drawn while you play
      if (w != SIZE_MINIMIZED) { FitPage(); Tell(w == SIZE_MAXIMIZED ? L"zoomed|1" : L"zoomed|0"); }
      return 0;
    case WM_MOVE: if (g_controller) g_controller->NotifyParentWindowPositionChanged(); return 0;
    case WM_DPICHANGED: { const RECT* r = reinterpret_cast<RECT*>(l); SetWindowPos(window, nullptr, r->left, r->top, r->right - r->left, r->bottom - r->top, SWP_NOZORDER | SWP_NOACTIVATE); FitPage(); return 0; }
    case WM_ERASEBKGND: { RECT r; GetClientRect(window, &r); FillRect(reinterpret_cast<HDC>(w), &r, static_cast<HBRUSH>(GetStockObject(BLACK_BRUSH))); return 1; }
    case WM_CLOSE:
      if (!g_options.tray || !g_pageReady) { Leave(); return 0; }
      ShowWindow(window, SW_HIDE); ShowPage(false);
      { static bool told = false; if (!told) Toast(L"Still running, next to the clock", RGB(168, 199, 250)); told = true; }
      return 0;
    case WM_QUERYENDSESSION: return TRUE;
    case WM_ENDSESSION: if (w) Leave(); return 0;       // shutting down: finish the recording first
    case WM_DESTROY:
      Tray(NIM_DELETE); if (g_controller) g_controller->Close();
      g_engine.reset(); PostQuitMessage(0); return 0;
  }
  return DefWindowProcW(window, message, w, l);
}

void RoundCorners(HWND window) {   // Windows 11; older versions ignore it
  const int round = 2; const BOOL dark = TRUE; const COLORREF border = RGB(58, 62, 78);
  DwmSetWindowAttribute(window, 33 /*WINDOW_CORNER_PREFERENCE*/, &round, sizeof(round)); DwmSetWindowAttribute(window, 20 /*USE_IMMERSIVE_DARK_MODE*/, &dark, sizeof(dark)); DwmSetWindowAttribute(window, 34 /*BORDER_COLOR*/, &border, sizeof(border));
}

}  // namespace

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE, PWSTR arguments, int) {
  g_taskbarCreated = RegisterWindowMessageW(L"TaskbarCreated");
  const UINT open = RegisterWindowMessageW(L"NEOClipsOpen");
  // Opening it twice brings the first one forward: two copies would fight over the hotkeys.
  CreateMutexW(nullptr, FALSE, L"Local\\NEOClips");
  if (GetLastError() == ERROR_ALREADY_EXISTS) { if (const HWND other = FindWindowW(kClass, nullptr)) { AllowSetForegroundWindow(ASFW_ANY); PostMessageW(other, open, 0, 0); } return 0; }
  if (FAILED(OleInitialize(nullptr))) return 1;
  g_startHidden = wcsstr(arguments, L"--tray") != nullptr;
  g_options.folder = DefaultFolder();

  WNDCLASSEXW c{}; c.cbSize = sizeof(c); c.lpfnWndProc = WindowProc; c.hInstance = instance; c.lpszClassName = kClass; c.hCursor = LoadCursorW(nullptr, IDC_ARROW);
  c.hIcon = LoadIconW(instance, MAKEINTRESOURCEW(IDI_APP)); c.hIconSm = static_cast<HICON>(LoadImageW(instance, MAKEINTRESOURCEW(IDI_APP), IMAGE_ICON, GetSystemMetrics(SM_CXSMICON), GetSystemMetrics(SM_CYSMICON), 0));
  RegisterClassExW(&c);
  c.lpfnWndProc = ToastProc; c.lpszClassName = kToastClass; RegisterClassExW(&c);
  const Resource font = LoadBytes(IDR_FONT); DWORD fonts = 0; AddFontMemResourceEx(const_cast<BYTE*>(font.data), font.size, nullptr, &fonts);     // for the corner messages

  // Middle of the screen the mouse is on.
  POINT mouse{}; GetCursorPos(&mouse); MONITORINFO monitor{}; monitor.cbSize = sizeof(monitor); GetMonitorInfoW(MonitorFromPoint(mouse, MONITOR_DEFAULTTOPRIMARY), &monitor);
  const RECT& area = monitor.rcWork;
  g_window = CreateWindowExW(0, kClass, kTitle, WS_OVERLAPPEDWINDOW, area.left, area.top, 100, 100, nullptr, nullptr, instance, nullptr);
  if (!g_window) return 1;
  const UINT dpi = GetDpiForWindow(g_window);
  const int width = std::min<int>(MulDiv(kWidth, dpi, 96), area.right - area.left), height = std::min<int>(MulDiv(kHeight, dpi, 96), area.bottom - area.top);
  RoundCorners(g_window); const MARGINS shadow{0, 0, 1, 0}; DwmExtendFrameIntoClientArea(g_window, &shadow);
  SetWindowPos(g_window, nullptr, area.left + (area.right - area.left - width) / 2, area.top + (area.bottom - area.top - height) / 2, width, height, SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED);
  g_toast = CreateWindowExW(WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TRANSPARENT | WS_EX_LAYERED, kToastClass, L"", WS_POPUP, 0, 0, 10, 10, nullptr, nullptr, instance, nullptr);
  SetLayeredWindowAttributes(g_toast, 0, 240, LWA_ALPHA); RoundCorners(g_toast); SetWindowDisplayAffinity(g_toast, 0x11 /*WDA_EXCLUDEFROMCAPTURE*/);

  g_engine = std::make_unique<Engine>([](bool recording, bool ok, const wstring& path, double seconds) { auto* clip = new SavedClip{recording, ok, path, seconds}; if (!PostMessageW(g_window, WM_APP_SAVED, 0, reinterpret_cast<LPARAM>(clip))) delete clip; });
  Tray(NIM_ADD);
  SetTimer(g_window, TIMER_REVEAL, 8000, nullptr);   // show it anyway if the page is very slow

  const HRESULT started = CreateCoreWebView2EnvironmentWithOptions(nullptr, (AppFolder(FOLDERID_LocalAppData) + L"\\WebView2").c_str(), nullptr,
    new Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler, HRESULT, ICoreWebView2Environment*>(OnEnvironmentReady));
  if (FAILED(started)) NoWebView();

  MSG m;
  while (GetMessageW(&m, nullptr, 0, 0) > 0) { if (m.message == open && m.hwnd == g_window) { ShowMain(); continue; } TranslateMessage(&m); DispatchMessageW(&m); }
  OleUninitialize();
  return 0;
}
