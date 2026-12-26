// Small Windows helper for test/test.mjs: windows to pin, and commands to use
// the mouse and keyboard and to ask Windows what is on top.
#include <windows.h>
#include <cstdio>
#include <cstdlib>
#include <cwchar>
#include <share.h>

static FILE* g_log;

static LRESULT CALLBACK Target(HWND window, UINT message, WPARAM w, LPARAM l) {
  if (message == WM_LBUTTONDOWN) { wchar_t title[64]; GetWindowTextW(window, title, 64); fprintf(g_log, "%ls\n", title); fflush(g_log); }
  if (message == WM_ERASEBKGND) if (const auto brush = reinterpret_cast<HBRUSH>(GetWindowLongPtrW(window, GWLP_USERDATA))) { RECT r; GetClientRect(window, &r); FillRect(reinterpret_cast<HDC>(w), &r, brush); return 1; }
  return DefWindowProcW(window, message, w, l);
}
static HWND Find(const wchar_t* title) { return FindWindowW(L"PinTarget", title); }
static void Mouse(DWORD flags) { INPUT i{}; i.type = INPUT_MOUSE; i.mi.dwFlags = flags; SendInput(1, &i, sizeof(i)); }
static void Key(WORD key, bool up) { INPUT i{}; i.type = INPUT_KEYBOARD; i.ki.wVk = key; i.ki.dwFlags = up ? KEYEVENTF_KEYUP : 0; SendInput(1, &i, sizeof(i)); }

int wmain(int argc, wchar_t** argv) {
  SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
  const wchar_t* command = argc > 1 ? argv[1] : L"";
  const auto number = [&](int i) { return i < argc ? _wtoi(argv[i]) : 0; };
  if (!wcscmp(command, L"targets")) {         // targets <log file>: three ordinary windows, One and Two overlap
    g_log = _wfsopen(argv[2], L"w", _SH_DENYNO); if (!g_log) return 1;
    WNDCLASSEXW c{}; c.cbSize = sizeof(c); c.lpfnWndProc = Target; c.hInstance = GetModuleHandleW(nullptr);
    c.lpszClassName = L"PinTarget"; c.hCursor = LoadCursorW(nullptr, IDC_ARROW); RegisterClassExW(&c);
    const struct { const wchar_t* title; int x, y, w, h; COLORREF colour; } all[] = {{L"One | first", 330, 60, 380, 260, RGB(70, 110, 160)}, {L"Two", 480, 180, 380, 280, RGB(150, 90, 80)}, {L"Three", 330, 480, 380, 200, RGB(80, 130, 90)}};
    for (const auto& t : all) {
      HWND window = CreateWindowExW(0, c.lpszClassName, t.title, WS_OVERLAPPEDWINDOW | WS_VISIBLE, t.x, t.y, t.w, t.h, nullptr, nullptr, c.hInstance, nullptr);
      SetWindowLongPtrW(window, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(CreateSolidBrush(t.colour)));
      InvalidateRect(window, nullptr, TRUE);
    }
    MSG m; while (GetMessageW(&m, nullptr, 0, 0) > 0) DispatchMessageW(&m);
  } else if (!wcscmp(command, L"keys")) {     // keys <virtual key codes>: held down together
    for (int n = 2; n < argc; n++) Key(static_cast<WORD>(number(n)), false);
    for (int n = argc - 1; n > 1; n--) Key(static_cast<WORD>(number(n)), true);
  } else if (!wcscmp(command, L"mouse")) {    // mouse x y [click]
    SetCursorPos(number(2), number(3)); Sleep(60);
    if (argc > 4) { Mouse(MOUSEEVENTF_LEFTDOWN); Sleep(40); Mouse(MOUSEEVENTF_LEFTUP); }
  } else if (!wcscmp(command, L"drag")) {     // drag x1 y1 x2 y2 [hold]: hold leaves the button down
    SetCursorPos(number(2), number(3)); Sleep(150); Mouse(MOUSEEVENTF_LEFTDOWN); Sleep(300);
    for (int n = 1; n <= 10; n++) { SetCursorPos(number(2) + (number(4) - number(2)) * n / 10, number(3) + (number(5) - number(3)) * n / 10); Mouse(MOUSEEVENTF_MOVE); Sleep(30); }
    if (argc <= 6) Mouse(MOUSEEVENTF_LEFTUP);
  } else if (!wcscmp(command, L"clear")) {    // minimizes every open window
    EnumWindows([](HWND window, LPARAM) -> BOOL { if (IsWindowVisible(window) && (GetWindowLongPtrW(window, GWL_STYLE) & WS_MINIMIZEBOX)) ShowWindowAsync(window, SW_SHOWMINNOACTIVE); return TRUE; }, 0);
    Sleep(500);
  } else if (!wcscmp(command, L"release")) Mouse(MOUSEEVENTF_LEFTUP);
  else if (!wcscmp(command, L"place")) {      // place x y, moves the app
    HWND app = FindWindowW(L"NeoPin", nullptr); if (!app) return 1;
    SetWindowPos(app, nullptr, number(2), number(3), 0, 0, SWP_NOSIZE | SWP_NOZORDER);
  } else if (!wcscmp(command, L"state")) {    // prints the app's left top right bottom minimized
    HWND app = FindWindowW(L"NeoPin", nullptr); if (!app) { puts("none"); return 0; }
    RECT r; GetWindowRect(app, &r); printf("%ld %ld %ld %ld %d\n", r.left, r.top, r.right, r.bottom, IsIconic(app) ? 1 : 0);
  } else if (!wcscmp(command, L"at")) {       // at x y: the title of the window on top there
    HWND at = WindowFromPoint(POINT{number(2), number(3)}); wchar_t title[64] = L""; if (at) GetWindowTextW(GetAncestor(at, GA_ROOT), title, 64); printf("%ls\n", title);
  } else if (!wcscmp(command, L"info")) {     // info <title>: on top?, layered?, alpha
    HWND window = Find(argv[2]); if (!window) { puts("none"); return 0; }
    const LONG_PTR style = GetWindowLongPtrW(window, GWL_EXSTYLE); COLORREF key; BYTE alpha = 255; DWORD flags; GetLayeredWindowAttributes(window, &key, &alpha, &flags);
    printf("%d %d %d\n", style & WS_EX_TOPMOST ? 1 : 0, style & WS_EX_LAYERED ? 1 : 0, alpha);
  } else if (!wcscmp(command, L"badges")) {   // the small pins that are showing: x y w h, one per line
    for (HWND b = nullptr; (b = FindWindowExW(nullptr, b, L"NeoPinBadge", nullptr)) != nullptr;) if (IsWindowVisible(b)) { RECT r; GetWindowRect(b, &r); printf("%ld %ld %ld %ld\n", r.left, r.top, r.right - r.left, r.bottom - r.top); }
  } else if (!wcscmp(command, L"set")) {      // set <title> followed by x y, or max | min | restore | lower | close
    HWND window = Find(argv[2]); if (!window) return 1; const wchar_t* what = argv[3];
    if (!wcscmp(what, L"max")) ShowWindow(window, SW_MAXIMIZE);
    else if (!wcscmp(what, L"min")) ShowWindow(window, SW_MINIMIZE);
    else if (!wcscmp(what, L"restore")) ShowWindow(window, SW_RESTORE);
    else if (!wcscmp(what, L"lower")) SetWindowPos(window, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
    else if (!wcscmp(what, L"close")) PostMessageW(window, WM_CLOSE, 0, 0);
    else SetWindowPos(window, nullptr, number(3), number(4), 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE);
  } else return 2;
  return 0;
}
