// NEO Timer on a Mac: keeps the time, plays the sound and stays above other windows. The window itself is
// ui/, the same as on Windows, and what every app shares is in mac/shell.mm.
#import <AVFoundation/AVFoundation.h>
#include <algorithm>
#include "../../mac/shell.h"
#include "../src/chime.h"

namespace {
constexpr long long kLongest = 359999000;    // 99:59:59
enum { STOPWATCH, COUNTDOWN };

long long NowMs() { return static_cast<long long>(clock_gettime_nsec_np(CLOCK_MONOTONIC) / 1000000); }   // also counts while the Mac sleeps

struct Clock {
  bool running = false;
  long long since = 0, before = 0;           // running since then, plus what was counted before that
  long long Elapsed() const { return before + (running ? NowMs() - since : 0); }
  void Start() { if (!running) { running = true; since = NowMs(); } }
  void Pause() { before = Elapsed(); running = false; }
  void Reset() { running = false; before = 0; }
};
}  // namespace

@interface TimerApp : NeoApp
@end
@implementation TimerApp { Clock _clocks[2]; int _mode; long long _duration; BOOL _sound, _onTop; NSTimer* _tick; AVAudioPlayer* _chime; }

- (NSSize)size { return NSMakeSize(320, 274); }
- (BOOL)floats { return YES; }

- (void)started {
  _duration = 300000; _sound = _onTop = YES;
  const std::vector<uint8_t> wav = Chime();
  _chime = [[AVAudioPlayer alloc] initWithData:[NSData dataWithBytes:wav.data() length:wav.size()] error:nil];
  [self stayOnTop];
  const NSRect area = ScreenAt(MousePoint()).visibleFrame;
  [self.window setFrameOrigin:NSMakePoint(NSMaxX(area) - 320 - 24, NSMaxY(area) - 274 - 24)];
}

- (void)stayOnTop { self.window.level = _onTop ? NSScreenSaverWindowLevel : NSNormalWindowLevel; }
- (void)hush { [_chime stop]; _chime.currentTime = 0; }
- (void)ring { [self hush]; [_chime play]; }

- (void)tellState {
  [self tell:[NSString stringWithFormat:@"state|%d|%d|%lld|%d|%lld|%lld", _mode, _clocks[0].running, _clocks[0].Elapsed(), _clocks[1].running, _clocks[1].Elapsed(), _duration]];
}

// Wakes up once a second to keep the page right, and exactly when the countdown ends.
- (void)changed {
  [_tick invalidate]; _tick = nil;
  double wait = 0;
  if (_clocks[COUNTDOWN].running) wait = std::clamp(_duration - _clocks[COUNTDOWN].Elapsed(), 1LL, 1000LL) / 1000.;
  else if (_clocks[STOPWATCH].running) wait = 1;
  if (wait) {
    _tick = [NSTimer timerWithTimeInterval:wait target:self selector:@selector(tick) userInfo:nil repeats:NO]; _tick.tolerance = 0;
    [NSRunLoop.mainRunLoop addTimer:_tick forMode:NSRunLoopCommonModes];
  }
  [self tellState];
}

- (void)tick {
  Clock& down = _clocks[COUNTDOWN];
  if (down.running && down.Elapsed() >= _duration) {
    down.running = false; down.before = _duration;
    if (self.window.miniaturized) [self.window deminiaturize:nil];
    [self.window orderFrontRegardless];                      // seen, but without taking the keyboard from a game
    [NSApp requestUserAttention:NSInformationalRequest];
    if (_sound) [self ring];
    [self tell:@"finished"];
  }
  [self changed];
}

- (void)toggle {
  Clock& clock = _clocks[_mode];
  [self hush];
  if (clock.running) clock.Pause();
  else {
    if (_mode == COUNTDOWN) {
      if (_duration <= 0) return;
      if (clock.before >= _duration) clock.Reset();          // it had ended: once more
    }
    clock.Start();
  }
  [self changed];
}
- (void)reset { [self hush]; _clocks[_mode].Reset(); [self changed]; }
- (void)hotkey:(int)number { if (number) [self reset]; else [self toggle]; }

// ---------------------------------------------------------------- where the window is

- (void)moveInside:(CGRect)r {
  const CGRect area = FromCocoa(ScreenAt(CGPointMake(CGRectGetMidX(r), CGRectGetMidY(r))).visibleFrame);
  r.origin.x = std::max(CGRectGetMinX(area), std::min(r.origin.x, CGRectGetMaxX(area) - r.size.width));
  r.origin.y = std::max(CGRectGetMinY(area), std::min(r.origin.y, CGRectGetMaxY(area) - r.size.height));
  [self.window setFrame:ToCocoa(r) display:YES];
}
- (void)placed {
  if (self.window.miniaturized) return;
  const CGRect r = FromCocoa(self.window.frame);
  [self tell:[NSString stringWithFormat:@"moved|%d|%d", static_cast<int>(r.origin.x), static_cast<int>(r.origin.y)]];
}
// Grows and shrinks towards the screen corner it is nearest to, so a small timer in a corner stays there.
- (void)resize:(CGSize)size {
  const CGRect r = FromCocoa(self.window.frame), area = FromCocoa(ScreenAt(CGPointMake(CGRectGetMidX(r), CGRectGetMidY(r))).visibleFrame);
  const bool right = CGRectGetMidX(r) > CGRectGetMidX(area), low = CGRectGetMidY(r) > CGRectGetMidY(area);
  [self moveInside:CGRectMake(right ? CGRectGetMaxX(r) - size.width : r.origin.x, low ? CGRectGetMaxY(r) - size.height : r.origin.y, size.width, size.height)];
}

- (BOOL)message:(NSString*)name parts:(NSArray<NSString*>*)part whole:(NSString*)whole {
  const auto number = [&](NSUInteger i) { return i < part.count ? part[i].longLongValue : 0LL; };
  if ([name isEqual:@"mode"]) { _mode = number(1) == COUNTDOWN ? COUNTDOWN : STOPWATCH; [self tellState]; }
  else if ([name isEqual:@"duration"]) {
    if (_clocks[COUNTDOWN].running) return YES;
    _duration = std::clamp(number(1), 0LL, kLongest); _clocks[COUNTDOWN].Reset(); [self hush]; [self changed];
  }
  else if ([name isEqual:@"toggle"]) [self toggle];
  else if ([name isEqual:@"reset"]) [self reset];
  else if ([name isEqual:@"sound"]) { _sound = number(1) != 0; if (!_sound) [self hush]; }
  else if ([name isEqual:@"preview"]) [self ring];
  else if ([name isEqual:@"top"]) { _onTop = number(1) != 0; [self stayOnTop]; }
  else if ([name isEqual:@"size"]) { [self resize:CGSizeMake(std::clamp(number(1), 100LL, 800LL), std::clamp(number(2), 40LL, 800LL))]; [self placed]; }
  else if ([name isEqual:@"place"]) { const CGSize s = self.window.frame.size; [self moveInside:CGRectMake(number(1), number(2), s.width, s.height)]; }
  else return NO;
  return YES;
}
@end

int main() { return RunApp(TimerApp.class); }
