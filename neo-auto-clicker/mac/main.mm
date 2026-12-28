// Neo Auto Clicker on a Mac: presses the mouse button. The window itself is ui/, the same as on Windows, and
// what every app shares is in mac/shell.mm.
#include <mach/mach_time.h>
#include <algorithm>
#include <atomic>
#include <condition_variable>
#include <mutex>
#include <thread>
#include "../../mac/shell.h"

namespace {
enum { HOTKEY_START, HOTKEY_STOP, HOTKEY_TOGGLE };

struct Job {
  long long intervalMs = 100, count = 0;   // count 0 = until stopped
  int button = 0, clicks = 1;              // button 0 left, 1 right, 2 middle
  bool fixed = false;
  int x = 0, y = 0;
};

std::thread g_worker;
std::mutex g_lock; std::condition_variable g_wake; bool g_stop = false;
std::atomic<long long> g_count{0};
std::atomic<bool> g_blocked{false}, g_covered{false};
std::mutex g_frameLock; CGRect g_frame{};    // our own window, from the main thread

long long NowNs() { return static_cast<long long>(clock_gettime_nsec_np(CLOCK_UPTIME_RAW)); }
void WaitUntil(long long ns) {
  static const mach_timebase_info_data_t base = [] { mach_timebase_info_data_t b; mach_timebase_info(&b); return b; }();
  mach_wait_until(static_cast<uint64_t>(ns) * base.denom / base.numer);
}
CGPoint Spot(const Job& job) {
  if (job.fixed) return CGPointMake(job.x, job.y);
  CGEventRef e = CGEventCreate(nullptr); const CGPoint p = CGEventGetLocation(e); CFRelease(e); return p;
}

void SendClicks(const Job& job, CGPoint at, CGEventSourceRef source) {
  static const CGEventType down[] = {kCGEventLeftMouseDown, kCGEventRightMouseDown, kCGEventOtherMouseDown}, up[] = {kCGEventLeftMouseUp, kCGEventRightMouseUp, kCGEventOtherMouseUp};
  static const CGMouseButton button[] = {kCGMouseButtonLeft, kCGMouseButtonRight, kCGMouseButtonCenter};
  for (int i = 0; i < job.clicks * 2; i++) {
    CGEventRef e = CGEventCreateMouseEvent(source, i % 2 ? up[job.button] : down[job.button], at, button[job.button]);
    CGEventSetIntegerValueField(e, kCGMouseEventClickState, i / 2 + 1); CGEventSetFlags(e, CGEventSourceFlagsState(kCGEventSourceStateHIDSystemState));
    CGEventPost(kCGHIDEventTap, e); CFRelease(e);
  }
}

// Clicking our own window would press Stop or change the settings, so wait instead.
bool OverOurWindow(CGPoint p) { std::lock_guard<std::mutex> hold(g_frameLock); return CGRectContainsPoint(g_frame, p) && !g_covered; }

void ClickLoop(Job job, void (^finished)()) {
  pthread_set_qos_class_self_np(QOS_CLASS_USER_INTERACTIVE, 0);
  CGEventSourceRef source = CGEventSourceCreate(kCGEventSourceStateHIDSystemState);
  CGEventSourceSetLocalEventsSuppressionInterval(source, 0);      // the real mouse keeps working
  const long long ms = 1000000, interval = job.intervalMs * ms;
  long long next = NowNs(), done = 0;
  const auto stopped = [&](long long until) { std::unique_lock<std::mutex> hold(g_lock); if (until <= NowNs()) return g_stop; return g_wake.wait_for(hold, std::chrono::nanoseconds(until - NowNs()), [] { return g_stop; }); };
  while (!stopped(0)) {
    const CGPoint at = Spot(job);
    if (OverOurWindow(at)) { g_blocked = true; next = NowNs() + 15 * ms; }
    else {
      g_blocked = false;
      SendClicks(job, at, source);
      g_count = ++done;
      if (job.count && done >= job.count) break;
      // Counting from the planned time, not from now, keeps the speed exact.
      next += interval;
      if (next < NowNs() - interval) next = NowNs();
    }
    if (stopped(next - 3 * ms)) break;
    if (next > NowNs()) WaitUntil(next);
  }
  CFRelease(source);
  Soon(finished);
}
}  // namespace

@interface ClickerApp : NeoApp
@end
@implementation ClickerApp { Job _job; BOOL _running; NSTimer *_counting, *_watching; }

- (NSSize)size { return NSMakeSize(680, 654); }
- (void)tellCount { [self tell:[NSString stringWithFormat:@"count|%lld|%d", g_count.load(), g_blocked ? 1 : 0]]; }

- (void)watch {
  const CGPoint p = _job.fixed ? CGPointMake(_job.x, _job.y) : MousePoint();
  g_covered = !self.window.visible || [NSWindow windowNumberAtPoint:Flip(p) belowWindowWithWindowNumber:0] != self.window.windowNumber;
  std::lock_guard<std::mutex> hold(g_frameLock); g_frame = self.window.visible ? FromCocoa(self.window.frame) : CGRectZero;
}

- (void)start {
  if (_running || Picking() || !MayControl(self.name)) return;
  if (g_worker.joinable()) g_worker.join();
  _running = YES; g_count = 0; g_blocked = false; g_stop = false;
  [self watch]; [self tell:@"running|1"];
  _counting = [NSTimer timerWithTimeInterval:.05 repeats:YES block:^(NSTimer*) { [self tellCount]; }];
  _watching = [NSTimer timerWithTimeInterval:.02 repeats:YES block:^(NSTimer*) { [self watch]; }];
  for (NSTimer* t in @[_counting, _watching]) [NSRunLoop.mainRunLoop addTimer:t forMode:NSRunLoopCommonModes];
  g_worker = std::thread(ClickLoop, _job, ^{ [self finished]; });
}
- (void)stop { { std::lock_guard<std::mutex> hold(g_lock); g_stop = true; } g_wake.notify_all(); }
- (void)finished {
  if (g_worker.joinable()) g_worker.join();
  [_counting invalidate]; [_watching invalidate]; _running = NO;
  [self tellCount]; [self tell:@"running|0"];
}
- (void)closing { [self stop]; if (g_worker.joinable()) g_worker.join(); }

- (void)hotkey:(int)number {
  if (Picking()) return;
  if (number == HOTKEY_START || (number == HOTKEY_TOGGLE && !_running)) [self start]; else [self stop];
}

- (BOOL)message:(NSString*)name parts:(NSArray<NSString*>*)part whole:(NSString*)whole {
  const auto number = [&](NSUInteger i) { return i < part.count ? part[i].longLongValue : 0LL; };
  if ([name isEqual:@"config"] && part.count == 8) {
    _job.intervalMs = std::max(1LL, number(1)); _job.count = std::max(0LL, number(2));
    _job.button = [part[3] isEqual:@"right"] ? 1 : [part[3] isEqual:@"middle"] ? 2 : 0;
    _job.clicks = number(4) == 2 ? 2 : 1; _job.fixed = number(5) != 0;
    _job.x = static_cast<int>(number(6)); _job.y = static_cast<int>(number(7));
  }
  else if ([name isEqual:@"start"]) [self start];
  else if ([name isEqual:@"stop"]) [self stop];
  else if ([name isEqual:@"toggle"]) { if (_running) [self stop]; else [self start]; }
  else if ([name isEqual:@"pick"]) {
    if (_running || Picking()) return YES;
    [self hideWindow];                                     // out of the way of what's being picked
    PickPlace(part.count > 1 ? part[1] : @"", [self](CGPoint at, bool picked) {
      [self showWindow];
      if (picked) [self tell:[NSString stringWithFormat:@"picked|%d|%d", static_cast<int>(at.x), static_cast<int>(at.y)]];
    });
  }
  else return NO;
  return YES;
}
@end

int main() { return RunApp(ClickerApp.class); }
