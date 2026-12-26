// Small Windows helper for test/test.mjs: a window that flashes (and beeps) once a second, and commands to press keys.
#define NOMINMAX
#include <windows.h>
#include <mmsystem.h>
#include <cmath>
#include <cstdio>
#include <cwchar>
#include <string>
#include <vector>

static std::vector<BYTE> g_beep;
static bool g_sound = false, g_white = false;

static void MakeBeep() {      // 100 ms of 1000 Hz
  constexpr DWORD rate = 48000, samples = rate / 10;
  const auto put = [](DWORD v, int n) { for (int i = 0; i < n; i++) g_beep.push_back(static_cast<BYTE>(v >> 8 * i)); };
  const auto tag = [](const char* t) { g_beep.insert(g_beep.end(), t, t + 4); };
  tag("RIFF"); put(36 + samples * 2, 4); tag("WAVE"); tag("fmt "); put(16, 4); put(1, 2); put(1, 2); put(rate, 4); put(rate * 2, 4); put(2, 2); put(16, 2); tag("data"); put(samples * 2, 4);
  for (DWORD i = 0; i < samples; i++) put(static_cast<WORD>(static_cast<short>(std::sin(i * 6.283185 * 1000 / rate) * 16000)), 2);
}

static LRESULT CALLBACK Scene(HWND window, UINT message, WPARAM w, LPARAM l) {
  if (message == WM_DESTROY) { PostQuitMessage(0); return 0; }
  if (message == WM_PAINT) {
    PAINTSTRUCT ps; HDC dc = BeginPaint(window, &ps); RECT r; GetClientRect(window, &r);
    HBRUSH b = CreateSolidBrush(g_white ? RGB(255, 255, 255) : RGB(180, 40, 90)); FillRect(dc, &r, b); DeleteObject(b); EndPaint(window, &ps); return 0;
  }
  return DefWindowProcW(window, message, w, l);
}

int wmain(int argc, wchar_t** argv) {
  SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
  const wchar_t* command = argc > 1 ? argv[1] : L"";
  const auto number = [&](int i) { return i < argc ? _wtoi(argv[i]) : 0; };
  if (!wcscmp(command, L"scene")) {           // scene x y w h [sound]
    g_sound = number(6) != 0; MakeBeep(); timeBeginPeriod(1);
    WNDCLASSEXW c{}; c.cbSize = sizeof(c); c.lpfnWndProc = Scene; c.hInstance = GetModuleHandleW(nullptr); c.lpszClassName = L"FlashScene"; RegisterClassExW(&c);
    HWND window = CreateWindowExW(WS_EX_TOPMOST, c.lpszClassName, L"Flash scene", WS_POPUP, number(2), number(3), number(4), number(5), nullptr, nullptr, c.hInstance, nullptr);
    ShowWindow(window, SW_SHOWNOACTIVATE);
    const ULONGLONG start = GetTickCount64();
    for (;;) {
      MSG m; while (PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE)) { if (m.message == WM_QUIT) return 0; DispatchMessageW(&m); }
      const bool white = (GetTickCount64() - start) % 1000 < 200;
      if (white != g_white) { g_white = white; InvalidateRect(window, nullptr, FALSE); UpdateWindow(window); if (white && g_sound) PlaySoundW(reinterpret_cast<LPCWSTR>(g_beep.data()), nullptr, SND_MEMORY | SND_ASYNC); }
      Sleep(2);
    }
  } else if (!wcscmp(command, L"key")) {      // key <virtual key code> [modifier key code]
    std::vector<INPUT> keys; const auto add = [&](int vk, bool up) { INPUT i{}; i.type = INPUT_KEYBOARD; i.ki.wVk = static_cast<WORD>(vk); i.ki.dwFlags = up ? KEYEVENTF_KEYUP : 0; keys.push_back(i); };
    if (argc > 3) add(number(3), false);
    add(number(2), false); add(number(2), true);
    if (argc > 3) add(number(3), true);
    SendInput(static_cast<UINT>(keys.size()), keys.data(), sizeof(INPUT));
  } else if (!wcscmp(command, L"state")) {    // hidden, minimized, shown or none
    HWND app = FindWindowW(L"NEOClips", nullptr); puts(!app ? "none" : !IsWindowVisible(app) ? "hidden" : IsIconic(app) ? "minimized" : "shown");
  } else if (!wcscmp(command, L"closescene")) { if (HWND s = FindWindowW(L"FlashScene", nullptr)) PostMessageW(s, WM_CLOSE, 0, 0);
  } else if (!wcscmp(command, L"clipboard")) {      // is there a file on it?
    puts(IsClipboardFormatAvailable(CF_HDROP) ? "file" : "none");
  } else return 2;
  return 0;
}
