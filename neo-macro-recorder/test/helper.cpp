// Small Windows helper for test/test.mjs: a window that writes down every key,
// click, scroll and movement it gets, and commands to use the keyboard and mouse.
#include <windows.h>
#include <cstdio>
#include <cstdlib>
#include <cwchar>
#include <initializer_list>
#include <share.h>

static FILE* g_log;

static double Now() { LARGE_INTEGER t, f; QueryPerformanceCounter(&t); QueryPerformanceFrequency(&f); return t.QuadPart * 1000.0 / f.QuadPart; }
static void Log(const char* name, long a, long b) { fprintf(g_log, "%.3f %s %ld %ld\n", Now(), name, a, b); fflush(g_log); }

// When each press left the sender, seen from a thread that does nothing else. A window
// can get its first click a frame late, which says nothing about who sent it.
static LRESULT CALLBACK SentKey(int code, WPARAM w, LPARAM l) { if (code == HC_ACTION && w != WM_SYSKEYDOWN) Log("sent", reinterpret_cast<KBDLLHOOKSTRUCT*>(l)->vkCode, static_cast<long>(w)); return CallNextHookEx(nullptr, code, w, l); }
static LRESULT CALLBACK SentMouse(int code, WPARAM w, LPARAM l) { if (code == HC_ACTION && w != WM_MOUSEMOVE) Log("sent", 0, static_cast<long>(w)); return CallNextHookEx(nullptr, code, w, l); }
static DWORD WINAPI WatchSent(void*) {
  SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_TIME_CRITICAL);
  SetWindowsHookExW(WH_KEYBOARD_LL, SentKey, GetModuleHandleW(nullptr), 0); SetWindowsHookExW(WH_MOUSE_LL, SentMouse, GetModuleHandleW(nullptr), 0);
  MSG m; while (GetMessageW(&m, nullptr, 0, 0) > 0) {}
  return 0;
}

static LRESULT CALLBACK Target(HWND window, UINT message, WPARAM w, LPARAM l) {
  const char* name = nullptr;
  switch (message) {
    case WM_LBUTTONDOWN: name = "left-down"; break;
    case WM_LBUTTONUP: name = "left-up"; break;
    case WM_RBUTTONDOWN: name = "right-down"; break;
    case WM_RBUTTONUP: name = "right-up"; break;
    case WM_XBUTTONDOWN: name = "x-down"; break;
    case WM_XBUTTONUP: name = "x-up"; break;
    case WM_MOUSEMOVE: name = "move"; break;
    case WM_MOUSEWHEEL: Log("wheel", GET_WHEEL_DELTA_WPARAM(w), 0); return 0;
    case WM_KEYDOWN: case WM_SYSKEYDOWN: Log(l & (1 << 30) ? "key-repeat" : "key-down", static_cast<long>(w), (l >> 16) & 0x1FF); return 0;
    case WM_KEYUP: case WM_SYSKEYUP: Log("key-up", static_cast<long>(w), (l >> 16) & 0x1FF); return 0;
    case WM_INPUT: {
      RAWINPUT raw{}; UINT size = sizeof(raw);
      GetRawInputData(reinterpret_cast<HRAWINPUT>(l), RID_INPUT, &raw, &size, sizeof(RAWINPUTHEADER));
      if (!(raw.data.mouse.usFlags & MOUSE_MOVE_ABSOLUTE) && (raw.data.mouse.lLastX || raw.data.mouse.lLastY)) Log("raw", raw.data.mouse.lLastX, raw.data.mouse.lLastY);
      break;
    }
    case WM_DESTROY: PostQuitMessage(0); return 0;
  }
  if (name) {
    POINT p{static_cast<short>(LOWORD(l)), static_cast<short>(HIWORD(l))}; ClientToScreen(window, &p);
    Log(name, p.x, p.y);
    if (message == WM_LBUTTONDOWN) SetForegroundWindow(window);
    return 0;
  }
  return DefWindowProcW(window, message, w, l);
}

static void Mouse(DWORD flags, int x = 0, int y = 0, DWORD data = 0) { INPUT i{}; i.type = INPUT_MOUSE; i.mi.dwFlags = flags; i.mi.dx = x; i.mi.dy = y; i.mi.mouseData = data; SendInput(1, &i, sizeof(i)); }
static void Key(int vk, bool down) { INPUT i{}; i.type = INPUT_KEYBOARD; i.ki.wVk = static_cast<WORD>(vk); i.ki.wScan = static_cast<WORD>(MapVirtualKeyW(vk, MAPVK_VK_TO_VSC)); i.ki.dwFlags = down ? 0 : KEYEVENTF_KEYUP; SendInput(1, &i, sizeof(i)); }
static void MoveTo(int x, int y) { const int w = GetSystemMetrics(SM_CXSCREEN), h = GetSystemMetrics(SM_CYSCREEN); Mouse(MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE, (x * 65536 + w - 1) / w, (y * 65536 + h - 1) / h); }

int wmain(int argc, wchar_t** argv) {
  SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
  const wchar_t* command = argc > 1 ? argv[1] : L"";
  const auto number = [&](int i) { return i < argc ? _wtoi(argv[i]) : 0; };
  if (!wcscmp(command, L"target")) {          // target <log file> x y w h
    g_log = _wfsopen(argv[2], L"w", _SH_DENYNO); if (!g_log) return 1;   // the test reads it meanwhile
    CloseHandle(CreateThread(nullptr, 0, WatchSent, nullptr, 0, nullptr));
    WNDCLASSEXW c{}; c.cbSize = sizeof(c); c.lpfnWndProc = Target; c.hInstance = GetModuleHandleW(nullptr);
    c.lpszClassName = L"ClickTarget"; c.hbrBackground = CreateSolidBrush(RGB(40, 60, 90)); c.hCursor = LoadCursorW(nullptr, IDC_CROSS); RegisterClassExW(&c);
    const HWND window = CreateWindowExW(WS_EX_TOPMOST, c.lpszClassName, L"Click target", WS_POPUP | WS_VISIBLE, number(3), number(4), number(5), number(6), nullptr, nullptr, c.hInstance, nullptr);
    const RAWINPUTDEVICE device{1, 2, RIDEV_INPUTSINK, window}; RegisterRawInputDevices(&device, 1, sizeof(device));
    MSG m; while (GetMessageW(&m, nullptr, 0, 0) > 0) DispatchMessageW(&m);
  } else if (!wcscmp(command, L"do")) {       // do <step> <step> ...: +65 -65 keys, @x,y move, ~dx,dy turn, l L r R x X buttons, ^120 scroll, 250 wait
    timeBeginPeriod(1); double at = Now();
    for (int n = 2; n < argc; n++) {
      const wchar_t* s = argv[n]; const int a = _wtoi(s + 1); const wchar_t* comma = wcschr(s, L','); const int b = comma ? _wtoi(comma + 1) : 0;
      switch (*s) {
        case L'+': Key(a, true); break;
        case L'-': Key(a, false); break;
        case L'@': MoveTo(a, b); break;
        case L'~': Mouse(MOUSEEVENTF_MOVE, a, b); break;
        case L'l': Mouse(MOUSEEVENTF_LEFTDOWN); break;
        case L'L': Mouse(MOUSEEVENTF_LEFTUP); break;
        case L'r': Mouse(MOUSEEVENTF_RIGHTDOWN); break;
        case L'R': Mouse(MOUSEEVENTF_RIGHTUP); break;
        case L'x': Mouse(MOUSEEVENTF_XDOWN, 0, 0, XBUTTON2); break;
        case L'X': Mouse(MOUSEEVENTF_XUP, 0, 0, XBUTTON2); break;
        case L'^': Mouse(MOUSEEVENTF_WHEEL, 0, 0, static_cast<DWORD>(a)); break;
        default: at += _wtoi(s); while (Now() < at) Sleep(at - Now() > 2 ? 1 : 0);
      }
    }
  } else if (!wcscmp(command, L"mouse")) {    // mouse x y [click]
    SetCursorPos(number(2), number(3)); Sleep(60);
    if (argc > 4) { Mouse(MOUSEEVENTF_LEFTDOWN); Sleep(40); Mouse(MOUSEEVENTF_LEFTUP); }
  } else if (!wcscmp(command, L"drag")) {     // drag x1 y1 x2 y2
    SetCursorPos(number(2), number(3)); Sleep(100); Mouse(MOUSEEVENTF_LEFTDOWN); Sleep(200);
    for (int n = 1; n <= 10; n++) { SetCursorPos(number(2) + (number(4) - number(2)) * n / 10, number(3) + (number(5) - number(3)) * n / 10); Mouse(MOUSEEVENTF_MOVE); Sleep(30); }
    Mouse(MOUSEEVENTF_LEFTUP);
  } else if (!wcscmp(command, L"place")) {    // place x y, moves the app
    HWND app = FindWindowW(L"NeoMacroRecorder", nullptr); if (!app) return 1;
    SetWindowPos(app, nullptr, number(2), number(3), 0, 0, SWP_NOSIZE | SWP_NOZORDER);
  } else if (!wcscmp(command, L"show")) {     // show, as soon as the app has a window: what a very slow start looks like
    HWND app = nullptr; for (int n = 0; n < 5000 && !(app = FindWindowW(L"NeoMacroRecorder", nullptr)); n++) Sleep(2);
    if (!app) return 1;
    puts(IsWindowVisible(app) ? "already" : "early"); ShowWindow(app, SW_SHOWNOACTIVATE);
  } else if (!wcscmp(command, L"front")) {    // front, for a picture: above the other windows, without using it
    if (HWND app = FindWindowW(L"NeoMacroRecorder", nullptr)) for (HWND place : {HWND_TOPMOST, HWND_NOTOPMOST}) SetWindowPos(app, place, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
  } else if (!wcscmp(command, L"close")) {    // close, like Alt+F4
    if (HWND app = FindWindowW(L"NeoMacroRecorder", nullptr)) PostMessageW(app, WM_CLOSE, 0, 0);
  } else if (!wcscmp(command, L"state")) {    // prints left top right bottom minimized
    HWND app = FindWindowW(L"NeoMacroRecorder", nullptr); if (!app) { puts("none"); return 0; }
    RECT r; GetWindowRect(app, &r); printf("%ld %ld %ld %ld %d\n", r.left, r.top, r.right, r.bottom, IsIconic(app) ? 1 : 0);
  } else return 2;
  return 0;
}
