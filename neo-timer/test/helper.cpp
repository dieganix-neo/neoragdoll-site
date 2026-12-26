// Small Windows helper for test/test.mjs: presses keys, moves the mouse, opens
// another window over the app and tells where the app is.
#include <windows.h>
#include <cstdio>
#include <cstdlib>
#include <cwchar>

static LRESULT CALLBACK Cover(HWND window, UINT message, WPARAM w, LPARAM l) {
  if (message == WM_DESTROY) { PostQuitMessage(0); return 0; }
  return DefWindowProcW(window, message, w, l);
}

static void Mouse(DWORD flags) { INPUT i{}; i.type = INPUT_MOUSE; i.mi.dwFlags = flags; SendInput(1, &i, sizeof(i)); }

int wmain(int argc, wchar_t** argv) {
  SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
  const wchar_t* command = argc > 1 ? argv[1] : L"";
  const auto number = [&](int i) { return i < argc ? _wtoi(argv[i]) : 0; };
  HWND app = FindWindowW(L"NeoTimer", nullptr);
  if (!wcscmp(command, L"cover")) {           // cover x y w h: a normal window in front, like a borderless game
    WNDCLASSEXW c{}; c.cbSize = sizeof(c); c.lpfnWndProc = Cover; c.hInstance = GetModuleHandleW(nullptr);
    c.lpszClassName = L"Cover"; c.hbrBackground = CreateSolidBrush(RGB(40, 90, 60)); c.hCursor = LoadCursorW(nullptr, IDC_ARROW); RegisterClassExW(&c);
    HWND window = CreateWindowExW(0, c.lpszClassName, L"Cover", WS_POPUP | WS_VISIBLE, number(2), number(3), number(4), number(5), nullptr, nullptr, c.hInstance, nullptr);
    SetForegroundWindow(window);
    MSG m; while (GetMessageW(&m, nullptr, 0, 0) > 0) DispatchMessageW(&m);
  } else if (!wcscmp(command, L"holdkey")) {  // holdkey <virtual key code>: another app that owns a hotkey, until killed
    puts(RegisterHotKey(nullptr, 1, MOD_NOREPEAT, static_cast<UINT>(number(2))) ? "held" : "failed"); fflush(stdout);
    Sleep(INFINITE);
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
  } else if (!wcscmp(command, L"at")) {       // at x y: is the app what you see there?
    HWND there = WindowFromPoint({number(2), number(3)}); puts(app && there && GetAncestor(there, GA_ROOT) == app ? "app" : "other");
  } else if (!wcscmp(command, L"front")) {    // does the app have the keyboard?
    puts(app && GetForegroundWindow() == app ? "app" : "other");
  } else if (!wcscmp(command, L"state")) {    // prints left top right bottom minimized
    if (!app) { puts("none"); return 0; }
    RECT r; GetWindowRect(app, &r); printf("%ld %ld %ld %ld %d\n", r.left, r.top, r.right, r.bottom, IsIconic(app) ? 1 : 0);
  } else return 2;
  return 0;
}
