// Small Windows helper for test/test.mjs: a window that writes down every
// click it gets, and commands to press keys and move the mouse.
#include <windows.h>
#include <cstdio>
#include <cstdlib>
#include <cwchar>
#include <share.h>

static FILE* g_log;

static LRESULT CALLBACK Target(HWND window, UINT message, WPARAM w, LPARAM l) {
  const char* name = nullptr;
  switch (message) {
    case WM_LBUTTONDOWN: name = "left"; break;
    case WM_RBUTTONDOWN: case WM_RBUTTONDBLCLK: name = "right"; break;
    case WM_MBUTTONDOWN: case WM_MBUTTONDBLCLK: name = "middle"; break;
    case WM_LBUTTONDBLCLK: name = "left-double"; break;
    case WM_DESTROY: PostQuitMessage(0); return 0;
  }
  if (name) {
    POINT p{static_cast<short>(LOWORD(l)), static_cast<short>(HIWORD(l))}; ClientToScreen(window, &p);
    LARGE_INTEGER t, f; QueryPerformanceCounter(&t); QueryPerformanceFrequency(&f);
    fprintf(g_log, "%s %ld %ld %.3f\n", name, p.x, p.y, t.QuadPart * 1000.0 / f.QuadPart); fflush(g_log);
    return 0;
  }
  return DefWindowProcW(window, message, w, l);
}

static void Mouse(DWORD flags) { INPUT i{}; i.type = INPUT_MOUSE; i.mi.dwFlags = flags; SendInput(1, &i, sizeof(i)); }

int wmain(int argc, wchar_t** argv) {
  SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
  const wchar_t* command = argc > 1 ? argv[1] : L"";
  const auto number = [&](int i) { return i < argc ? _wtoi(argv[i]) : 0; };
  if (!wcscmp(command, L"target")) {          // target <log file> x y w h
    g_log = _wfsopen(argv[2], L"w", _SH_DENYNO); if (!g_log) return 1;   // the test reads it meanwhile
    WNDCLASSEXW c{}; c.cbSize = sizeof(c); c.style = CS_DBLCLKS; c.lpfnWndProc = Target; c.hInstance = GetModuleHandleW(nullptr);
    c.lpszClassName = L"ClickTarget"; c.hbrBackground = CreateSolidBrush(RGB(40, 60, 90)); c.hCursor = LoadCursorW(nullptr, IDC_CROSS); RegisterClassExW(&c);
    CreateWindowExW(WS_EX_TOPMOST | WS_EX_NOACTIVATE, c.lpszClassName, L"Click target", WS_POPUP | WS_VISIBLE, number(3), number(4), number(5), number(6), nullptr, nullptr, c.hInstance, nullptr);
    MSG m; while (GetMessageW(&m, nullptr, 0, 0) > 0) DispatchMessageW(&m);
  } else if (!wcscmp(command, L"key")) {      // key <virtual key code>
    INPUT i[2]{}; for (int n = 0; n < 2; n++) { i[n].type = INPUT_KEYBOARD; i[n].ki.wVk = static_cast<WORD>(number(2)); i[n].ki.dwFlags = n ? KEYEVENTF_KEYUP : 0; }
    SendInput(2, i, sizeof(INPUT));
  } else if (!wcscmp(command, L"mouse")) {    // mouse x y [click]
    SetCursorPos(number(2), number(3)); Sleep(60);
    if (argc > 4) { Mouse(MOUSEEVENTF_LEFTDOWN); Sleep(40); Mouse(MOUSEEVENTF_LEFTUP); }
  } else if (!wcscmp(command, L"drag")) {     // drag x1 y1 x2 y2
    SetCursorPos(number(2), number(3)); Sleep(100); Mouse(MOUSEEVENTF_LEFTDOWN); Sleep(200);
    for (int n = 1; n <= 10; n++) { SetCursorPos(number(2) + (number(4) - number(2)) * n / 10, number(3) + (number(5) - number(3)) * n / 10); Mouse(MOUSEEVENTF_MOVE); Sleep(30); }
    Mouse(MOUSEEVENTF_LEFTUP);
  } else if (!wcscmp(command, L"place")) {    // place x y, moves the app
    HWND app = FindWindowW(L"NeoAutoClicker", nullptr); if (!app) return 1;
    SetWindowPos(app, nullptr, number(2), number(3), 0, 0, SWP_NOSIZE | SWP_NOZORDER);
  } else if (!wcscmp(command, L"show")) {     // show, as soon as the app has a window: what a very slow start looks like
    HWND app = nullptr; for (int n = 0; n < 5000 && !(app = FindWindowW(L"NeoAutoClicker", nullptr)); n++) Sleep(2);
    if (!app) return 1;
    puts(IsWindowVisible(app) ? "already" : "early"); ShowWindow(app, SW_SHOWNOACTIVATE);
  } else if (!wcscmp(command, L"state")) {    // prints left top right bottom minimized
    HWND app = FindWindowW(L"NeoAutoClicker", nullptr); if (!app) { puts("none"); return 0; }
    RECT r; GetWindowRect(app, &r); printf("%ld %ld %ld %ld %d\n", r.left, r.top, r.right, r.bottom, IsIconic(app) ? 1 : 0);
  } else return 2;
  return 0;
}
