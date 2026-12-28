// NEO Macro Recorder on a Mac: records the keyboard and mouse, and plays them back. The window itself is ui/, the
// same as on Windows, and what every app shares is in mac/shell.mm. Macros are the same files on both: keys are
// written down by their Windows numbers and scrolling in 120ths of a notch.
#include <IOKit/hidsystem/IOLLEvent.h>
#include <mach/mach_time.h>
#include <algorithm>
#include <atomic>
#include <condition_variable>
#include <map>
#include <mutex>
#include <semaphore>
#include <set>
#include <thread>
#include <vector>
#include "../../mac/shell.h"

namespace {
enum { HOTKEY_RECORD, HOTKEY_PLAY, HOTKEY_STOP, HOTKEY_COUNT };
enum class Mode { idle, recording, playing };
enum class Movement { screen, camera, off };
constexpr int64_t kOurs = 0x4E454F4D;        // marks input that this app sends
constexpr size_t kMaxEvents = 1000000;       // hours of recording; keeps a forgotten one from filling the memory
constexpr long long kMs = 1000000;

long long Now() { return static_cast<long long>(clock_gettime_nsec_np(CLOCK_UPTIME_RAW)); }

// Modifier keys: the bit each one has for itself, and the one that says "some Shift is down".
struct Modifier { int key; CGEventFlags own, all; };
constexpr Modifier kModifiers[] = {
  {59, NX_DEVICELCTLKEYMASK, kCGEventFlagMaskControl}, {62, NX_DEVICERCTLKEYMASK, kCGEventFlagMaskControl}, {58, NX_DEVICELALTKEYMASK, kCGEventFlagMaskAlternate}, {61, NX_DEVICERALTKEYMASK, kCGEventFlagMaskAlternate},
  {56, NX_DEVICELSHIFTKEYMASK, kCGEventFlagMaskShift}, {60, NX_DEVICERSHIFTKEYMASK, kCGEventFlagMaskShift}, {55, NX_DEVICELCMDKEYMASK, kCGEventFlagMaskCommand}, {54, NX_DEVICERCMDKEYMASK, kCGEventFlagMaskCommand},
};
const Modifier* FindModifier(int key) { for (const Modifier& m : kModifiers) if (m.key == key) return &m; return nullptr; }
bool ModsHeld(int mods, CGEventFlags f) { return (!(mods & 1) || f & kCGEventFlagMaskAlternate) && (!(mods & 2) || f & kCGEventFlagMaskControl) && (!(mods & 4) || f & kCGEventFlagMaskShift); }

struct Hotkey { int mods = 0, vk = 0; };

// ---------------------------------------------------------------- watching the keyboard and mouse

// Set before the watching thread starts and read after it ended, except the atomics.
struct Watch {
  std::thread thread;
  CFRunLoopRef loop = nullptr;
  CFMachPortRef tap = nullptr;
  bool record = false;
  Movement movement = Movement::screen;
  Hotkey hotkeys[HOTKEY_COUNT];
  bool hotkeyDown[HOTKEY_COUNT] = {};        // still held from starting; must be let go before it can stop
  long long start = 0, lastMove = 0;
  std::string events;
  std::atomic<size_t> count{0};
  int pendingX = 0, pendingY = 0;            // a movement not written down yet
  bool hasPending = false;
  void (^stop)() = nil;
} g_watch;

long long WatchMs() { return (Now() - g_watch.start) / kMs; }

void Write(char type, std::initializer_list<long long> numbers) {
  if (g_watch.count >= kMaxEvents) { Soon(g_watch.stop); return; }
  if (!g_watch.events.empty()) g_watch.events += ';';
  g_watch.events += type;
  for (const long long n : numbers) { g_watch.events += ','; g_watch.events += std::to_string(n); }
  g_watch.count++;
}
void WritePending(long long now) {
  if (!g_watch.hasPending) return;
  g_watch.hasPending = false; g_watch.lastMove = now;
  Write(g_watch.movement == Movement::camera ? 'L' : 'M', {now, g_watch.pendingX, g_watch.pendingY});
}

// True when it was one of the hotkeys. Any of them stops, also while the macro or the player holds Shift.
bool IsHotkey(int vk, bool down, CGEventFlags flags) {
  bool found = false;
  for (int i = 0; i < HOTKEY_COUNT; i++) {
    const Hotkey& h = g_watch.hotkeys[i];
    if (!h.vk || h.vk != vk) continue;
    if (!down) { if (g_watch.hotkeyDown[i]) { g_watch.hotkeyDown[i] = false; found = true; } continue; }
    if (g_watch.hotkeyDown[i]) { found = true; continue; }
    if (!ModsHeld(h.mods, flags)) continue;
    g_watch.hotkeyDown[i] = found = true;
    Soon(g_watch.stop);
  }
  return found;
}

CGEventRef OnEvent(CGEventTapProxy, CGEventType type, CGEventRef e, void*) {
  if (type == kCGEventTapDisabledByTimeout || type == kCGEventTapDisabledByUserInput) { CGEventTapEnable(g_watch.tap, true); return e; }
  if (CGEventGetIntegerValueField(e, kCGEventSourceUserData) == kOurs) return e;
  const long long now = WatchMs(); const CGPoint at = CGEventGetLocation(e); const CGEventFlags flags = CGEventGetFlags(e);
  const int x = static_cast<int>(at.x), y = static_cast<int>(at.y);
  const bool camera = g_watch.movement == Movement::camera;   // the game holds the pointer, so its place means nothing
  switch (type) {
    case kCGEventKeyDown: case kCGEventKeyUp: case kCGEventFlagsChanged: {
      const int code = static_cast<int>(CGEventGetIntegerValueField(e, kCGKeyboardEventKeycode)); int vk = 0, extended = 0;
      if (!VkFromKey(code, vk, extended)) return e;
      const Modifier* modifier = FindModifier(code);
      if (type == kCGEventFlagsChanged && !modifier) {        // Caps Lock only says that it changed
        if (g_watch.record) { WritePending(now); Write('K', {now, vk, 0, extended, 1}); Write('K', {now, vk, 0, extended, 0}); }
        return e;
      }
      const bool down = modifier ? (flags & modifier->own) != 0 : type == kCGEventKeyDown;
      if (IsHotkey(vk, down, flags)) return down ? nullptr : e;
      if (!g_watch.record || (down && CGEventGetIntegerValueField(e, kCGKeyboardEventAutorepeat))) return e;
      WritePending(now); Write('K', {now, vk, 0, extended, down});
      return e;
    }
    case kCGEventMouseMoved: case kCGEventLeftMouseDragged: case kCGEventRightMouseDragged: case kCGEventOtherMouseDragged:
      if (!g_watch.record || g_watch.movement == Movement::off) return e;
      if (camera) {                                           // games turn the camera with how far the mouse went
        if (!g_watch.hasPending) g_watch.pendingX = g_watch.pendingY = 0;
        g_watch.pendingX += static_cast<int>(CGEventGetIntegerValueField(e, kCGMouseEventDeltaX)); g_watch.pendingY += static_cast<int>(CGEventGetIntegerValueField(e, kCGMouseEventDeltaY));
      } else { g_watch.pendingX = x; g_watch.pendingY = y; }
      g_watch.hasPending = true;
      if (now - g_watch.lastMove >= 8) WritePending(now);     // 125 positions a second is as smooth as a mouse needs
      return e;
    case kCGEventScrollWheel: {
      if (!g_watch.record) return e;
      const bool smooth = CGEventGetIntegerValueField(e, kCGScrollWheelEventIsContinuous) != 0;   // a trackpad, in pixels
      const auto turned = [&](CGEventField lines, CGEventField pixels) { return smooth ? CGEventGetIntegerValueField(e, pixels) * 12 : CGEventGetIntegerValueField(e, lines) * 120; };
      const long long up = turned(kCGScrollWheelEventDeltaAxis1, kCGScrollWheelEventPointDeltaAxis1), left = turned(kCGScrollWheelEventDeltaAxis2, kCGScrollWheelEventPointDeltaAxis2);
      WritePending(now);
      for (const auto& [delta, side] : {std::pair{up, 0}, std::pair{-left, 1}}) if (delta) { if (camera) Write('W', {now, delta, side}); else Write('W', {now, delta, side, x, y}); }
      return e;
    }
    default: break;
  }
  if (!g_watch.record) return e;
  const bool down = type == kCGEventLeftMouseDown || type == kCGEventRightMouseDown || type == kCGEventOtherMouseDown;
  const long long button = type == kCGEventLeftMouseDown || type == kCGEventLeftMouseUp ? 0 : type == kCGEventRightMouseDown || type == kCGEventRightMouseUp ? 1 : CGEventGetIntegerValueField(e, kCGMouseEventButtonNumber);
  if (button > 4) return e;
  WritePending(now);
  if (camera) Write('B', {now, button, down}); else Write('B', {now, button, down, x, y});
  return e;
}

// Has its own thread, so a busy window never makes the mouse stutter.
bool StartWatching(bool record, Movement movement, const Hotkey (&hotkeys)[HOTKEY_COUNT], void (^stop)()) {
  CGEventMask keys = CGEventMaskBit(kCGEventKeyDown) | CGEventMaskBit(kCGEventKeyUp) | CGEventMaskBit(kCGEventFlagsChanged), mouse = 0;
  for (const CGEventType t : {kCGEventLeftMouseDown, kCGEventLeftMouseUp, kCGEventRightMouseDown, kCGEventRightMouseUp, kCGEventOtherMouseDown, kCGEventOtherMouseUp, kCGEventMouseMoved, kCGEventLeftMouseDragged, kCGEventRightMouseDragged, kCGEventOtherMouseDragged, kCGEventScrollWheel}) mouse |= CGEventMaskBit(t);
  g_watch.tap = CGEventTapCreate(kCGSessionEventTap, kCGHeadInsertEventTap, kCGEventTapOptionDefault, record ? keys | mouse : keys, OnEvent, nullptr);
  if (!g_watch.tap) return false;
  g_watch.record = record; g_watch.movement = movement; g_watch.stop = stop;
  for (int i = 0; i < HOTKEY_COUNT; i++) { g_watch.hotkeys[i] = hotkeys[i]; const int key = hotkeys[i].vk ? KeyFromVk(hotkeys[i].vk) : -1; g_watch.hotkeyDown[i] = key >= 0 && CGEventSourceKeyState(kCGEventSourceStateHIDSystemState, static_cast<CGKeyCode>(key)); }
  int vk, extended; VkFromKey(0, vk, extended);              // reads the keyboard's layout here, on the main thread
  g_watch.events.clear(); g_watch.count = 0; g_watch.hasPending = false; g_watch.lastMove = -1000; g_watch.start = Now();
  std::binary_semaphore ready{0};
  g_watch.thread = std::thread([&ready] {
    pthread_set_qos_class_self_np(QOS_CLASS_USER_INTERACTIVE, 0);
    g_watch.loop = CFRunLoopGetCurrent();
    CFRunLoopSourceRef source = CFMachPortCreateRunLoopSource(nullptr, g_watch.tap, 0);
    CFRunLoopAddSource(g_watch.loop, source, kCFRunLoopCommonModes); CGEventTapEnable(g_watch.tap, true);
    CFRunLoopPerformBlock(g_watch.loop, kCFRunLoopCommonModes, ^{});
    ready.release();
    CFRunLoopRun();
    CGEventTapEnable(g_watch.tap, false); CFRunLoopRemoveSource(g_watch.loop, source, kCFRunLoopCommonModes); CFRelease(source);
  });
  ready.acquire();
  return true;
}
void StopWatching() {
  if (!g_watch.thread.joinable()) return;
  CFRunLoopPerformBlock(g_watch.loop, kCFRunLoopCommonModes, ^{ CFRunLoopStop(CFRunLoopGetCurrent()); }); CFRunLoopWakeUp(g_watch.loop);
  g_watch.thread.join();
  CFMachPortInvalidate(g_watch.tap); CFRelease(g_watch.tap); g_watch.tap = nullptr;
}

// ---------------------------------------------------------------- playing

struct Event { double at = 0; char type = 'N'; int count = 0; int v[5] = {}; };   // at = ms from the start of the loop
struct Program { std::vector<Event> events; double length = 0, speed = 1; long long loops = 1, gapMs = 0; };

std::thread g_player;
std::mutex g_lock; std::condition_variable g_wake; bool g_stop = false;
std::atomic<long long> g_loop{0};

// "wait,type,number,number;..." as made by toProgram in ui/macro.js
std::vector<Event> ParseEvents(const char* p, double& length) {
  std::vector<Event> out; double at = 0;
  while (*p) {
    char* end; Event e;
    at += static_cast<double>(std::max(0LL, strtoll(p, &end, 10)));
    if (end == p || *end != ',' || !end[1]) break;
    e.at = at; e.type = end[1]; p = end + 2;
    while (*p == ',' && e.count < 5) { e.v[e.count++] = static_cast<int>(strtol(p + 1, &end, 10)); p = end; }
    out.push_back(e);
    while (*p && *p != ';') p++;
    if (*p) p++;
  }
  length = at;
  return out;
}

class Player {
 public:
  Player() : source_(CGEventSourceCreate(kCGEventSourceStateHIDSystemState)) { CGEventSourceSetLocalEventsSuppressionInterval(source_, 0); }
  ~Player() { CFRelease(source_); }
  void Do(const Event& e) {
    switch (e.type) {
      case 'K': if (e.count == 4) Key(e.v[0], e.v[1], e.v[2] != 0, e.v[3] != 0); break;
      case 'B': if (e.count >= 2) Button(e.v[0], e.v[1] != 0, e.count == 4 ? CGPointMake(e.v[2], e.v[3]) : Place()); break;
      case 'M': if (e.count == 2) Move(CGPointMake(e.v[0], e.v[1]), 0, 0); break;
      case 'L': if (e.count == 2) { const CGPoint at = Place(); Move(CGPointMake(at.x + e.v[0], at.y + e.v[1]), e.v[0], e.v[1]); } break;
      case 'W': if (e.count >= 2) { if (e.count == 4) Move(CGPointMake(e.v[2], e.v[3]), 0, 0); Wheel(e.v[0], e.v[1] != 0); } break;
    }
  }
  // Nothing may stay pressed when a macro is stopped halfway.
  void LetGo() {
    for (const auto& [vk, how] : std::exchange(keys_, {})) Key(vk, how.first, how.second, false);
    for (const int button : std::exchange(buttons_, {})) Button(button, false, Place());
  }

 private:
  static CGPoint Place() { CGEventRef e = CGEventCreate(nullptr); const CGPoint p = CGEventGetLocation(e); CFRelease(e); return p; }
  void Send(CGEventRef e) { if (!e) return; CGEventSetIntegerValueField(e, kCGEventSourceUserData, kOurs); CGEventPost(kCGHIDEventTap, e); CFRelease(e); }
  void Move(CGPoint to, int dx, int dy) {
    const CGPoint from = Place();
    if (!dx && !dy) { if (CGPointEqualToPoint(from, to)) return; dx = static_cast<int>(to.x - from.x); dy = static_cast<int>(to.y - from.y); }
    const int held = buttons_.empty() ? -1 : *buttons_.begin();
    CGEventRef e = CGEventCreateMouseEvent(source_, held < 0 ? kCGEventMouseMoved : held == 0 ? kCGEventLeftMouseDragged : held == 1 ? kCGEventRightMouseDragged : kCGEventOtherMouseDragged, to, static_cast<CGMouseButton>(std::max(0, held)));
    CGEventSetIntegerValueField(e, kCGMouseEventDeltaX, dx); CGEventSetIntegerValueField(e, kCGMouseEventDeltaY, dy); CGEventSetFlags(e, flags_);
    Send(e);
  }
  void Button(int button, bool down, CGPoint at) {
    if (button < 0 || button > 4) return;
    if (down) {
      // Apps don't count clicks themselves: the second of a double click has to say so
      const bool again = button == lastButton_ && Now() - lastDown_ < static_cast<long long>(NSEvent.doubleClickInterval * 1e9) && hypot(at.x - lastAt_.x, at.y - lastAt_.y) < 5;
      clicks_ = again ? clicks_ + 1 : 1; lastButton_ = button; lastDown_ = Now(); lastAt_ = at;
      buttons_.insert(button);
    } else buttons_.erase(button);
    const CGEventType type = button == 0 ? (down ? kCGEventLeftMouseDown : kCGEventLeftMouseUp) : button == 1 ? (down ? kCGEventRightMouseDown : kCGEventRightMouseUp) : down ? kCGEventOtherMouseDown : kCGEventOtherMouseUp;
    CGEventRef e = CGEventCreateMouseEvent(source_, type, at, static_cast<CGMouseButton>(button));
    CGEventSetIntegerValueField(e, kCGMouseEventClickState, button == lastButton_ ? clicks_ : 1); CGEventSetFlags(e, flags_);
    Send(e);
  }
  void Wheel(int delta, bool side) {
    const bool notches = delta % 120 == 0; const int n = (notches ? delta / 120 : delta / 12) * (side ? -1 : 1);
    CGEventRef e = CGEventCreateScrollWheelEvent2(source_, notches ? kCGScrollEventUnitLine : kCGScrollEventUnitPixel, 2, side ? 0 : n, side ? n : 0, 0);
    CGEventSetFlags(e, flags_); Send(e);
  }
  void Key(int vk, int letter, bool extended, bool down) {
    const std::pair<int, std::pair<int, bool>> held{vk, {letter, extended}}; const bool again = down && keys_.count(held);
    CGEventRef e;
    if (vk == 231) {                                          // typed by a program, not a key
      e = CGEventCreateKeyboardEvent(source_, 0, down); const UniChar c = static_cast<UniChar>(letter); CGEventKeyboardSetUnicodeString(e, 1, &c);
    } else {
      const int key = KeyFromVk(vk, extended); if (key < 0) return;
      e = CGEventCreateKeyboardEvent(source_, static_cast<CGKeyCode>(key), down);
      if (const Modifier* m = FindModifier(key)) {
        flags_ = down ? flags_ | m->own : flags_ & ~m->own;
        flags_ &= ~m->all; for (const Modifier& o : kModifiers) if (o.all == m->all && flags_ & o.own) flags_ |= m->all;
      }
      constexpr CGEventFlags every = kCGEventFlagMaskControl | kCGEventFlagMaskAlternate | kCGEventFlagMaskShift | kCGEventFlagMaskCommand | 0xFFFF;
      CGEventSetFlags(e, (CGEventGetFlags(e) & ~every) | flags_);
    }
    if (again) CGEventSetIntegerValueField(e, kCGKeyboardEventAutorepeat, 1);
    Send(e);
    if (down) keys_.insert(held); else keys_.erase(held);
  }
  CGEventSourceRef source_;
  CGEventFlags flags_ = 0;
  std::set<std::pair<int, std::pair<int, bool>>> keys_;
  std::set<int> buttons_;
  int lastButton_ = -1, clicks_ = 1; long long lastDown_ = 0; CGPoint lastAt_{};
};

// Waits until `when`; false if it was stopped first.
bool WaitUntil(long long when) {
  { std::unique_lock<std::mutex> hold(g_lock); if (g_stop || g_wake.wait_for(hold, std::chrono::nanoseconds(std::max(0LL, when - Now() - 3 * kMs)), [] { return g_stop; })) return false; }
  if (when > Now()) {
    static const mach_timebase_info_data_t base = [] { mach_timebase_info_data_t b; mach_timebase_info(&b); return b; }();
    mach_wait_until(static_cast<uint64_t>(when) * base.denom / base.numer);
  }
  return true;
}

void PlayLoop(Program program, int leadMs, void (^finished)()) {
  pthread_set_qos_class_self_np(QOS_CLASS_USER_INTERACTIVE, 0);
  const double scale = static_cast<double>(kMs) / program.speed;
  {
    Player player;
    bool go = WaitUntil(Now() + leadMs * kMs);
    // A Control still held from the hotkey would turn the macro's C into Control+C.
    const auto held = [] { return CGEventSourceFlagsState(kCGEventSourceStateHIDSystemState) & (kCGEventFlagMaskControl | kCGEventFlagMaskAlternate | kCGEventFlagMaskShift | kCGEventFlagMaskCommand); };
    for (int i = 0; go && i < 100 && held(); i++) go = WaitUntil(Now() + 20 * kMs);
    long long start = Now();
    while (go) {
      g_loop = g_loop + 1;
      for (const Event& e : program.events) {
        // Counting from the start of the loop, not from the last step, keeps the timing exact.
        const long long when = start + static_cast<long long>(e.at * scale), late = Now() - when;
        if (late > 250 * kMs) start += late;                  // the Mac slept or froze: carry on, don't rush
        if (!WaitUntil(when)) { go = false; break; }
        player.Do(e);
      }
      if (!go || (program.loops && g_loop >= program.loops)) break;
      // At least 1 ms, so an endless macro without any waits can't choke the Mac.
      start += static_cast<long long>(program.length * scale) + std::max(1LL, program.gapMs) * kMs;
      go = WaitUntil(start);
    }
    player.LetGo();
  }
  Soon(finished);
}
}  // namespace

@interface MacroApp : NeoApp
@end
@implementation MacroApp { Mode _mode; Movement _movement; Hotkey _hotkeys[HOTKEY_COUNT]; Program _program; NSPanel* _pill; NSString *_pillText, *_pillHint; NSTimer* _progress; BOOL _wasOpen, _wasInFront; CGPoint _from; }

- (NSSize)size { return NSMakeSize(960, 690); }

// ---------------------------------------------------------------- the small sign at the top of the screen

- (void)placePill {
  const long long s = WatchMs() / 1000;
  _pillText = _mode == Mode::recording ? [NSString stringWithFormat:@"REC %02lld:%02lld", s / 60, s % 60] : [NSString stringWithFormat:_program.loops ? @"PLAY %lld/%lld" : @"PLAY %lld", std::max(1LL, g_loop.load()), _program.loops];
  NSDictionary* font = @{NSFontAttributeName: PixelFont(16)};
  const CGFloat w = ceil([_pillText sizeWithAttributes:font].width) + ceil([_pillHint sizeWithAttributes:font].width) + 66;
  NSScreen* screen = ScreenAt(_from); const CGRect r = FromCocoa(screen.frame), free = FromCocoa(screen.visibleFrame);   // under the menu bar and the camera
  [_pill setFrame:ToCocoa(CGRectMake(floor(CGRectGetMidX(r) - w / 2), std::max(r.origin.y, free.origin.y) + 10, w, 36)) display:YES];
  _pill.contentView.needsDisplay = YES;
}
- (void)drawPill:(NSRect)r {
  const bool recording = _mode == Mode::recording; const CGFloat top = (r.size.height - 10) / 2;
  [(recording ? [NSColor colorWithSRGBRed:1 green:90 / 255. blue:95 / 255. alpha:1] : [NSColor colorWithSRGBRed:109 / 255. green:213 / 255. blue:140 / 255. alpha:1]) setFill];
  if (recording) { if (WatchMs() / 500 % 2 == 0) [[NSBezierPath bezierPathWithOvalInRect:NSMakeRect(14, top, 10, 10)] fill]; }
  else { NSBezierPath* p = [NSBezierPath new]; [p moveToPoint:NSMakePoint(14, top)]; [p lineToPoint:NSMakePoint(24, top + 5)]; [p lineToPoint:NSMakePoint(14, top + 10)]; [p fill]; }
  NSDictionary* white = @{NSFontAttributeName: PixelFont(16), NSForegroundColorAttributeName: [NSColor colorWithSRGBRed:.9 green:.905 blue:.918 alpha:1]};
  NSDictionary* blue = @{NSFontAttributeName: PixelFont(16), NSForegroundColorAttributeName: [NSColor colorWithSRGBRed:.66 green:.78 blue:.98 alpha:1]};
  const NSSize hint = [_pillHint sizeWithAttributes:blue]; const CGFloat y = floor((r.size.height - hint.height) / 2);
  [_pillText drawAtPoint:NSMakePoint(34, y) withAttributes:white]; [_pillHint drawAtPoint:NSMakePoint(r.size.width - 14 - ceil(hint.width), y) withAttributes:blue];
}

// ---------------------------------------------------------------- start and stop

// The window goes away while a macro is recorded or played, so it can't be in the way of a click.
- (void)begin:(Mode)mode {
  _mode = mode; _wasOpen = self.window.visible && !self.window.miniaturized; _wasInFront = _wasOpen && NSApp.active;
  _from = _wasOpen ? CGPointMake(CGRectGetMidX(FromCocoa(self.window.frame)), CGRectGetMidY(FromCocoa(self.window.frame))) : MousePoint();
  [self tell:mode == Mode::recording ? @"mode|recording" : @"mode|playing"];
  if (_wasOpen) [self hideWindow];
  __weak MacroApp* me = self; _pill = Sign(^(NSRect r) { [me drawPill:r]; });
  [self placePill]; [_pill orderFrontRegardless];
  _progress = [NSTimer timerWithTimeInterval:.1 repeats:YES block:^(NSTimer*) { [me placePill]; }]; [NSRunLoop.mainRunLoop addTimer:_progress forMode:NSRunLoopCommonModes];
}
- (void)end {
  [_progress invalidate]; _progress = nil; _mode = Mode::idle; [_pill orderOut:nil]; _pill = nil;
  if (!_wasOpen) return;
  [NSApp unhideWithoutActivation];                            // back, without taking the keyboard from what is being used
  if (_wasInFront) [self.window orderFrontRegardless]; else [self.window orderBack:nil];
}
- (void)record {
  if (_mode != Mode::idle || Picking() || !MayControl(self.name)) return;
  if (!StartWatching(true, _movement, _hotkeys, ^{ [self stop]; })) return;
  [self begin:Mode::recording];
}
- (void)play {
  if (_mode != Mode::idle || Picking()) return;
  if (_program.events.size() < 2) { [self tell:@"empty"]; return; }
  if (!MayControl(self.name)) return;
  if (g_player.joinable()) g_player.join();
  g_loop = 0; g_stop = false;
  if (!StartWatching(false, _movement, _hotkeys, ^{ [self stop]; })) return;
  [self begin:Mode::playing];
  g_player = std::thread(PlayLoop, _program, _wasOpen ? 450 : 0, ^{ [self finished]; });   // give the window below time to come forward
}
- (void)stop {
  if (_mode == Mode::playing) { { std::lock_guard<std::mutex> hold(g_lock); g_stop = true; } g_wake.notify_all(); }
  if (_mode != Mode::recording) return;
  const long long total = WatchMs();
  StopWatching(); [self end];
  [self tell:[NSString stringWithFormat:@"recorded|%lld|%@", total, Text(g_watch.events)]];
  g_watch.events = {};
}
- (void)finished {
  if (g_player.joinable()) g_player.join();
  StopWatching(); [self end];
  [self tell:[NSString stringWithFormat:@"mode|idle|%lld", g_loop.load()]];
}
- (void)closing { [self stop]; if (g_player.joinable()) g_player.join(); StopWatching(); }
- (void)hotkey:(int)number {
  if (Picking()) return;
  if (_mode != Mode::idle) [self stop]; else if (number == HOTKEY_RECORD) [self record]; else if (number == HOTKEY_PLAY) [self play];
}

// ---------------------------------------------------------------- files

- (NSString*)macros { NSString* path = [self.folder stringByAppendingPathComponent:@"macros"]; [NSFileManager.defaultManager createDirectoryAtPath:path withIntermediateDirectories:YES attributes:nil error:nil]; return path; }
// Nothing when the name can't be a file in our folder.
- (NSString*)pathFor:(NSString*)name {
  if (!name.length || name.length > 80 || [name hasPrefix:@"."] || [name rangeOfCharacterFromSet:[NSCharacterSet characterSetWithCharactersInString:@"\\/:*?\"<>|"]].length || [name rangeOfCharacterFromSet:NSCharacterSet.controlCharacterSet].length) return nil;
  return [self.macros stringByAppendingPathComponent:[name stringByAppendingString:@".json"]];
}

- (BOOL)message:(NSString*)name parts:(NSArray<NSString*>*)part whole:(NSString*)whole {
  const auto number = [&](NSUInteger i) { return i < part.count ? part[i].longLongValue : 0LL; };
  const auto after = [&](int bars) { NSUInteger at = 0; while (bars--) at = [whole rangeOfString:@"|" options:0 range:NSMakeRange(at, whole.length - at)].location + 1; return [whole substringFromIndex:at]; };
  NSFileManager* files = NSFileManager.defaultManager;
  if ([name isEqual:@"ready"]) {
    // What the page can't know: how this keyboard repeats and what its symbol keys are called.
    [self tell:[NSString stringWithFormat:@"keyboard|%d|%d|%@", static_cast<int>(NSEvent.keyRepeatDelay * 1000), std::max(5, static_cast<int>(NSEvent.keyRepeatInterval * 1000)), SymbolKeys()]];
    for (NSString* file in [files contentsOfDirectoryAtPath:self.macros error:nil]) {
      NSString* of = file.stringByDeletingPathExtension; if (![file.pathExtension isEqual:@"json"] || ![self pathFor:of]) continue;
      if (NSString* text = [NSString stringWithContentsOfFile:[self pathFor:of] encoding:NSUTF8StringEncoding error:nil]) [self tell:[NSString stringWithFormat:@"macro|%@|%@", of.precomposedStringWithCanonicalMapping, text]];
    }
    return NO;                                                // the settings come after them
  }
  if ([name isEqual:@"program"] && part.count >= 5) {         // program|loops|speed in %|gap|events
    if (_mode != Mode::idle) return YES;
    _program.loops = std::max(0LL, number(1)); _program.speed = std::clamp(static_cast<double>(number(2)) / 100, .05, 100.); _program.gapMs = std::max(0LL, number(3));
    _program.events = ParseEvents(part[4].UTF8String, _program.length);
  }
  else if ([name isEqual:@"movement"] && part.count > 1) _movement = [part[1] isEqual:@"camera"] ? Movement::camera : [part[1] isEqual:@"off"] ? Movement::off : Movement::screen;
  else if ([name isEqual:@"record"]) [self record];
  else if ([name isEqual:@"play"]) [self play];
  else if ([name isEqual:@"stop"]) [self stop];
  else if ([name isEqual:@"hint"] && part.count > 1) _pillHint = after(1);
  else if ([name isEqual:@"hotkey"]) { const long long id = number(1); if (id >= 0 && id < HOTKEY_COUNT) _hotkeys[id] = {static_cast<int>(number(2)) & 7, static_cast<int>(number(3))}; return NO; }
  else if ([name isEqual:@"savemacro"] && part.count > 2) { NSString* path = [self pathFor:part[1]]; [self tell:path && [after(2) writeToFile:path atomically:YES encoding:NSUTF8StringEncoding error:nil] ? @"saved|1" : @"saved|0"]; }
  else if ([name isEqual:@"renamemacro"] && part.count == 3) {
    NSString *from = [self pathFor:part[1]], *to = [self pathFor:part[2]];
    // rename, because moveItem refuses to change only capitals
    if (!from || !to || ([files fileExistsAtPath:to] && [from caseInsensitiveCompare:to] != NSOrderedSame) || rename(from.fileSystemRepresentation, to.fileSystemRepresentation)) [self tell:@"saved|0"];
  }
  else if ([name isEqual:@"deletemacro"] && part.count == 2) { NSString* path = [self pathFor:part[1]]; if (!path || ![files removeItemAtPath:path error:nil]) [self tell:@"saved|0"]; }
  else if ([name isEqual:@"folder"]) [NSWorkspace.sharedWorkspace openURL:[NSURL fileURLWithPath:self.macros]];
  else if ([name isEqual:@"pick"]) {
    if (_mode != Mode::idle || Picking()) return YES;
    [self hideWindow];
    PickPlace(part.count > 1 ? part[1] : @"", [self](CGPoint at, bool picked) { [self showWindow]; if (picked) [self tell:[NSString stringWithFormat:@"picked|%d|%d", static_cast<int>(at.x), static_cast<int>(at.y)]]; });
  }
  else return NO;
  return YES;
}
@end

int main() { return RunApp(MacroApp.class); }
