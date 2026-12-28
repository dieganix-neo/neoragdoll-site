// NEO Pin on a Mac. macOS lets no app keep another app's window on top, so a pinned window that gets covered is
// shown again by a live picture of it, in the same place and above everything. Clicking the picture brings the
// window itself to the front. The window is ui/, the same as on Windows; what every app shares is in mac/shell.mm.
#import <QuartzCore/QuartzCore.h>
#import <ScreenCaptureKit/ScreenCaptureKit.h>
#include <algorithm>
#include <cmath>
#include <memory>
#include <vector>
#include "../../mac/shell.h"

namespace {
enum { HOTKEY_PIN = 1 };
constexpr int kWidth = 264, kHeight = 180;   // the page then asks for the height it needs
constexpr CGFloat kNear = 8;                 // the mouse moved less than this: a click, not a drag

struct Seen { CGWindowID id = 0; pid_t pid = 0; int layer = 0; CGRect at{}; NSString* title = nil; NSString* owner = nil; };

NSArray<NSDictionary*>* WindowList() { return CFBridgingRelease(CGWindowListCopyWindowInfo(kCGWindowListOptionOnScreenOnly | kCGWindowListExcludeDesktopElements, kCGNullWindowID)); }
Seen Read(NSDictionary* w) {
  Seen s; s.id = [w[(id)kCGWindowNumber] unsignedIntValue]; s.pid = [w[(id)kCGWindowOwnerPID] intValue]; s.layer = [w[(id)kCGWindowLayer] intValue];
  s.owner = w[(id)kCGWindowOwnerName] ?: @""; s.title = w[(id)kCGWindowName];
  CGRectMakeWithDictionaryRepresentation((__bridge CFDictionaryRef)w[(id)kCGWindowBounds], &s.at);
  return s;
}
// Every window that can be seen, front to back. Without the parts of macOS itself: the Dock's window covers the whole screen.
std::vector<Seen> SeenWindows() {
  static NSSet* const system = [NSSet setWithArray:@[@"Dock", @"Window Server", @"Control Center", @"Notification Center", @"SystemUIServer", @"Spotlight"]];
  std::vector<Seen> out;
  for (NSDictionary* w in WindowList()) if (const Seen s = Read(w); [w[(id)kCGWindowAlpha] doubleValue] > 0 && s.layer >= 0 && ![system containsObject:s.owner]) out.push_back(s);
  return out;
}
bool Exists(CGWindowID id, Seen& s) {        // also when it is minimized or on another desktop
  const void* one[] = {reinterpret_cast<const void*>(static_cast<uintptr_t>(id))};
  CFArrayRef ids = CFArrayCreate(nullptr, one, 1, nullptr); NSArray<NSDictionary*>* found = CFBridgingRelease(CGWindowListCreateDescriptionFromArray(ids)); CFRelease(ids);
  if (!found.count) return false;
  s = Read(found[0]); return true;
}
bool Fills(CGRect r) { return CGRectContainsRect(CGRectInset(r, -1, -1), FromCocoa(ScreenAt(CGPointMake(CGRectGetMidX(r), CGRectGetMidY(r))).frame)); }
}  // namespace

// ---------------------------------------------------------------- the pin picture

// ui/pin.txt: lines with a letter and its colour, an empty line, then the drawing. One pixel per letter.
static CGImageRef PinPicture() {
  static CGImageRef image = nullptr; if (image) return image;
  NSString* text = [NSString stringWithContentsOfURL:[NSBundle.mainBundle URLForResource:@"pin" withExtension:@"txt"] encoding:NSUTF8StringEncoding error:nil];
  NSArray<NSString*>* half = [[text stringByReplacingOccurrencesOfString:@"\r" withString:@""] componentsSeparatedByString:@"\n\n"];
  uint32_t colours[128] = {};
  for (NSString* line in [half[0] componentsSeparatedByString:@"\n"]) if (line.length > 2) colours[[line characterAtIndex:0] & 127] = 0xFF000000 | static_cast<uint32_t>(strtoul([line substringFromIndex:2].UTF8String, nullptr, 16));
  NSArray<NSString*>* rows = [[half[1] stringByTrimmingCharactersInSet:NSCharacterSet.newlineCharacterSet] componentsSeparatedByString:@"\n"];
  const size_t w = rows[0].length, h = rows.count; NSMutableData* pixels = [NSMutableData dataWithLength:w * h * 4]; auto* out = static_cast<uint32_t*>(pixels.mutableBytes);
  for (size_t y = 0; y < h; y++) for (size_t x = 0; x < w && x < rows[y].length; x++) out[y * w + x] = colours[[rows[y] characterAtIndex:x] & 127];
  CGDataProviderRef from = CGDataProviderCreateWithCFData((__bridge CFDataRef)pixels); CGColorSpaceRef colors = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
  image = CGImageCreate(w, h, 8, 32, w * 4, colors, static_cast<CGBitmapInfo>(kCGImageAlphaPremultipliedFirst) | kCGBitmapByteOrder32Little, from, nullptr, false, kCGRenderingIntentDefault);
  CGColorSpaceRelease(colors); CGDataProviderRelease(from);
  return image;
}
static CGSize PinSize(CGFloat scale) { return CGSizeMake(CGImageGetWidth(PinPicture()) * scale, CGImageGetHeight(PinPicture()) * scale); }

@interface ClickView : NSView
@property(copy) void (^clicked)();
@end
@implementation ClickView
- (BOOL)acceptsFirstMouse:(NSEvent*)e { return YES; }
- (void)mouseDown:(NSEvent*)e {}
- (void)mouseUp:(NSEvent*)e { void (^then)() = self.clicked; if (then) Soon(^{ then(); }); }
@end

static NSPanel* PinPanel(CGFloat scale, void (^clicked)()) {
  NSPanel* p = SignPanel(clicked == nil); const CGSize size = PinSize(scale);
  ClickView* view = [ClickView new]; view.clicked = clicked; view.wantsLayer = YES; view.layer.magnificationFilter = kCAFilterNearest; view.layer.contents = (__bridge id)PinPicture();
  p.contentView = view; [p setContentSize:size];
  return p;
}

// ---------------------------------------------------------------- a pinned window

@interface Pin : NSObject <SCStreamOutput, SCStreamDelegate>
@property(readonly) CGWindowID window;
@property(readonly) pid_t pid;
@property(readonly) NSPanel* picture;
@property(readonly) NSPanel* badge;
@property(copy) NSString* title;
@property(nonatomic) int opacity;
@property(copy) void (^clicked)();           // the picture
@end
@implementation Pin { SCStream* _stream; dispatch_queue_t _queue; CGSize _streamed; CGFloat _scale; bool _starting, _hasPicture, _over; NSTimeInterval _tryAgain; }

- (instancetype)initWith:(const Seen&)s unpin:(void (^)())unpin {
  if (!(self = [super init])) return nil;
  _window = s.id; _pid = s.pid; _opacity = 100; _queue = dispatch_queue_create("pin", DISPATCH_QUEUE_SERIAL);
  _picture = SignPanel(false); _picture.level = NSFloatingWindowLevel; _picture.hasShadow = YES; _picture.title = @"NEO Pin picture";
  ClickView* view = [ClickView new]; view.wantsLayer = YES; view.layer.contentsGravity = kCAGravityResize; _picture.contentView = view;
  __weak Pin* me = self; view.clicked = ^{ if (Pin* p = me; p.clicked) p.clicked(); };
  _badge = PinPanel(2, unpin); _badge.level = NSFloatingWindowLevel + 1; _badge.title = @"NEO Pin badge";
  return self;
}
- (void)setOpacity:(int)opacity { _opacity = std::clamp(opacity, 20, 100); _picture.alphaValue = _opacity / 100.; }

- (SCStreamConfiguration*)setup:(CGSize)size {
  SCStreamConfiguration* c = [SCStreamConfiguration new];
  c.width = static_cast<size_t>(std::max(2., round(size.width * _scale))); c.height = static_cast<size_t>(std::max(2., round(size.height * _scale)));
  c.minimumFrameInterval = CMTimeMake(1, 60); c.showsCursor = NO; c.pixelFormat = kCVPixelFormatType_32BGRA; c.queueDepth = 5;
  if (@available(macOS 14.0, *)) { c.ignoreShadowsSingleWindow = YES; c.captureResolution = SCCaptureResolutionBest; }
  return c;
}
- (void)film:(CGRect)at {
  const CGFloat scale = ScreenAt(CGPointMake(CGRectGetMidX(at), CGRectGetMidY(at))).backingScaleFactor;
  if (_stream) {
    if (CGSizeEqualToSize(at.size, _streamed) && scale == _scale) return;
    _streamed = at.size; _scale = scale; [_stream updateConfiguration:[self setup:at.size] completionHandler:nil];
    return;
  }
  if (_starting || NSProcessInfo.processInfo.systemUptime < _tryAgain) return;
  _starting = true; _streamed = at.size; _scale = scale;
  [SCShareableContent getShareableContentExcludingDesktopWindows:NO onScreenWindowsOnly:NO completionHandler:^(SCShareableContent* all, NSError*) {
    Soon(^{
      if (!self->_starting) return;                         // unpinned meanwhile
      SCWindow* found = nil; for (SCWindow* w in all.windows) if (w.windowID == self->_window) found = w;
      if (!found) { self->_starting = false; self->_tryAgain = NSProcessInfo.processInfo.systemUptime + 1; return; }
      SCStream* stream = [[SCStream alloc] initWithFilter:[[SCContentFilter alloc] initWithDesktopIndependentWindow:found] configuration:[self setup:self->_streamed] delegate:self];
      [stream addStreamOutput:self type:SCStreamOutputTypeScreen sampleHandlerQueue:self->_queue error:nil];
      self->_stream = stream; self->_starting = false;
      [stream startCaptureWithCompletionHandler:^(NSError* error) { if (error) [self stopped:stream]; }];
    });
  }];
}
- (void)stream:(SCStream*)stream didOutputSampleBuffer:(CMSampleBufferRef)sample ofType:(SCStreamOutputType)type {
  NSArray* notes = (__bridge NSArray*)CMSampleBufferGetSampleAttachmentsArray(sample, NO);
  if ([notes.firstObject[SCStreamFrameInfoStatus] integerValue] != SCFrameStatusComplete) return;
  CVPixelBufferRef pixels = CMSampleBufferGetImageBuffer(sample); IOSurfaceRef surface = pixels ? CVPixelBufferGetIOSurface(pixels) : nullptr; if (!surface) return;
  id picture = (__bridge id)surface;
  Soon(^{
    if (stream != self->_stream) return;
    [CATransaction begin]; [CATransaction setDisableActions:YES]; self->_picture.contentView.layer.contents = picture; [CATransaction commit];
    self->_hasPicture = true;
  });
}
- (void)stopped:(SCStream*)stream { Soon(^{ if (stream == self->_stream) { self->_stream = nil; self->_tryAgain = NSProcessInfo.processInfo.systemUptime + 1; } }); }
- (void)stream:(SCStream*)stream didStopWithError:(NSError*)error { [self stopped:stream]; }

// Puts the picture and the little pin where the window is. `covered`: something is in front of it.
- (void)place:(CGRect)at covered:(bool)covered seen:(bool)seen {
  if (seen) [self film:at];
  const bool over = covered && _hasPicture;
  if (over) { if (const NSRect r = ToCocoa(at); !NSEqualRects(r, _picture.frame)) [_picture setFrame:r display:YES]; }
  if (over != _over) { _over = over; if (over) [_picture orderFrontRegardless]; else [_picture orderOut:nil]; }
  if ((!seen && !over) || Fills(at)) { [_badge orderOut:nil]; return; }
  // On the right of the top edge, with just the needle in the window when there is room above it
  const CGRect screen = FromCocoa(ScreenAt(CGPointMake(CGRectGetMidX(at), at.origin.y)).visibleFrame); const CGSize size = PinSize(2);
  const NSRect r = ToCocoa(CGRectMake(std::max(at.origin.x, CGRectGetMaxX(at) - size.width - 24), std::max(screen.origin.y, at.origin.y - size.height + 10), size.width, size.height));
  if (!NSEqualRects(r, _badge.frame)) [_badge setFrame:r display:YES];
  if (!_badge.visible) [_badge orderFrontRegardless];
}
- (void)end {
  [_picture orderOut:nil]; [_badge orderOut:nil]; _starting = false;
  [_stream stopCaptureWithCompletionHandler:nil]; _stream = nil;
}
@end

// ---------------------------------------------------------------- the app

@interface PinApp : NeoApp
@end
@implementation PinApp { NSMutableArray<Pin*>* _pins; NSTimer* _watch; NSTimer* _carry; NSPanel* _carried; NSPanel* _frame; NSString* _told; int _look; }

- (NSSize)size { return NSMakeSize(kWidth, kHeight); }
- (void)started { _pins = [NSMutableArray new]; }
- (void)note:(NSString*)what { [self tell:[@"note|" stringByAppendingString:what]]; }

- (Pin*)pinOf:(CGWindowID)window { for (Pin* p in _pins) if (p.window == window) return p; return nil; }
- (void)tellPins {
  NSMutableArray* list = [NSMutableArray new];
  for (Pin* p in _pins) [list addObject:[NSString stringWithFormat:@"%u\x1f%d\x1f%@", p.window, p.opacity, p.title]];
  NSString* all = [list componentsJoinedByString:@"\x1e"]; if ([all isEqual:_told]) return;
  _told = all; [self tell:[@"pins|" stringByAppendingString:all]];
}

- (void)add:(const Seen&)s {
  if ([self pinOf:s.id]) { [self note:@"already"]; return; }
  if (!MaySeeScreen(self.name)) { [self note:@"screen"]; return; }
  __weak PinApp* me = self; const CGWindowID id = s.id;
  Pin* p = [[Pin alloc] initWith:s unpin:^{ [me remove:id]; }]; __weak Pin* one = p;
  p.title = s.title.length ? s.title : s.owner; p.clicked = ^{ [me raise:one]; };
  [_pins addObject:p];
  if (!_watch) { _watch = [NSTimer timerWithTimeInterval:1 / 30. repeats:YES block:^(NSTimer*) { [me look]; }]; [NSRunLoop.mainRunLoop addTimer:_watch forMode:NSRunLoopCommonModes]; }
  [self look]; [self tellPins]; [self note:@"pinned"];
}
- (void)remove:(CGWindowID)window {
  Pin* p = [self pinOf:window]; if (!p) return;
  [p end]; [_pins removeObject:p];
  if (!_pins.count) { [_watch invalidate]; _watch = nil; }
  [self tellPins];
}

// Follows the pinned windows, and sees which of them are covered.
- (void)look {
  const std::vector<Seen> all = SeenWindows(); const pid_t own = getpid();
  bool filled = false;                                     // some app, a game for one, has the whole screen
  for (const Seen& s : all) if (s.pid != own && Fills(s.at)) { filled = true; break; }
  const bool titles = _look++ % 15 == 0;
  for (Pin* p in [_pins copy]) {
    Seen now; if (!Exists(p.window, now) || now.pid != p.pid) { [self remove:p.window]; continue; }
    bool seen = false, covered = false;
    for (const Seen& s : all) {
      if (s.id == p.window) { seen = true; break; }
      if (s.pid != own && CGRectIntersectsRect(CGRectInset(s.at, 1, 1), now.at)) covered = true;
    }
    // Not to be seen at all: it is minimized, or it stayed on its desktop while another app went full screen.
    if (!seen) covered = filled;
    [p place:now.at covered:covered seen:seen];
    if (titles && now.title.length) p.title = now.title;
  }
  if (titles) [self tellPins];
}

// Brings the real window to the front. An app comes with the window it used last; the right one needs Accessibility.
- (void)raise:(Pin*)p {
  if (!p) return;
  NSRunningApplication* app = [NSRunningApplication runningApplicationWithProcessIdentifier:p.pid];
  if (AXIsProcessTrusted()) [self raiseExactly:p];
  if (app.bundleURL && app.activationPolicy == NSApplicationActivationPolicyRegular) {
    NSWorkspaceOpenConfiguration* open = [NSWorkspaceOpenConfiguration configuration]; open.activates = YES;
    [app activateWithOptions:NSApplicationActivateIgnoringOtherApps];
    [NSWorkspace.sharedWorkspace openApplicationAtURL:app.bundleURL configuration:open completionHandler:nil];
  } else [app activateWithOptions:NSApplicationActivateIgnoringOtherApps];
  __weak Pin* one = p;
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 700 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
    if (Pin* still = one; still && [self->_pins containsObject:still] && still.picture.visible && !AXIsProcessTrusted()) MayControl(self.name);   // another window of the same app is in front of it
  });
}
- (void)raiseExactly:(Pin*)p {
  Seen now; if (!Exists(p.window, now)) return;
  AXUIElementRef app = AXUIElementCreateApplication(p.pid); CFTypeRef list = nullptr;
  if (!AXUIElementCopyAttributeValue(app, kAXWindowsAttribute, &list) && list) {
    for (id w in (__bridge NSArray*)list) {
      AXUIElementRef one = (__bridge AXUIElementRef)w; CFTypeRef place = nullptr; CGPoint at{};
      if (AXUIElementCopyAttributeValue(one, kAXPositionAttribute, &place) || !place) continue;
      AXValueGetValue(static_cast<AXValueRef>(place), static_cast<AXValueType>(kAXValueCGPointType), &at); CFRelease(place);
      if (std::abs(at.x - now.at.origin.x) < 2 && std::abs(at.y - now.at.origin.y) < 2) { AXUIElementPerformAction(one, kAXRaiseAction); break; }
    }
    CFRelease(list);
  }
  CFRelease(app);
}

- (void)hotkey:(int)number {                               // the window in front, or unpin it again
  const pid_t front = NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier; if (front == getpid()) return;
  for (const Seen& s : SeenWindows()) if (s.pid == front && s.layer == 0 && s.at.size.width > 40 && s.at.size.height > 40) {
    if ([self pinOf:s.id]) { [self remove:s.id]; [self note:@"unpinned"]; } else [self add:s];
    return;
  }
}

// ---------------------------------------------------------------- carrying the pin to a window

// What a pin dropped here goes on. False for the desktop. `own`: it is NEO Pin itself.
- (bool)under:(CGPoint)at found:(Seen&)found own:(bool&)own {
  own = false;
  for (const Seen& s : SeenWindows()) {
    if (!CGRectContainsPoint(s.at, at)) continue;
    if (s.pid == getpid()) {
      if (s.id == static_cast<CGWindowID>(self.window.windowNumber)) { own = true; return false; }
      for (Pin* p in _pins) if (s.id == static_cast<CGWindowID>(p.picture.windowNumber) || s.id == static_cast<CGWindowID>(p.badge.windowNumber)) return Exists(p.window, found);
      continue;                                            // the pin in your hand, and what catches the click
    }
    if (s.layer == 0 && s.at.size.width > 40 && s.at.size.height > 40) { found = s; return true; }
  }
  return false;
}
- (void)follow {
  const CGPoint at = MousePoint(); const CGSize size = PinSize(4); Seen s; bool own;
  // The needle's tip is at the tip of the mouse pointer
  [_carried setFrameOrigin:ToCocoa(CGRectMake(at.x - size.width / 2, at.y - size.height, size.width, size.height)).origin]; [_carried orderFrontRegardless];
  if ([self under:at found:s own:own]) { [_frame setFrame:ToCocoa(s.at) display:YES]; [_frame orderFrontRegardless]; } else [_frame orderOut:nil];
}
- (void)drop:(CGPoint)at pin:(bool)pin {
  [_carry invalidate]; _carry = nil; [_carried orderOut:nil]; [_frame orderOut:nil]; _carried = _frame = nil;
  [self tell:@"carrying|0"];
  Seen s; bool own; if (!pin) return;
  if ([self under:at found:s own:own]) [self add:s]; else if (!own) [self note:@"nothing"];
}
- (void)pickUp {
  if (_carry) return;
  _carried = PinPanel(4, nil); _frame = SignPanel(true);
  NSView* line = [NSView new]; line.wantsLayer = YES; line.layer.borderWidth = 3; line.layer.cornerRadius = 10; line.layer.borderColor = [NSColor colorWithSRGBRed:168 / 255. green:199 / 255. blue:250 / 255. alpha:1].CGColor; _frame.contentView = line;
  __weak PinApp* me = self; _carry = [NSTimer timerWithTimeInterval:1 / 60. repeats:YES block:^(NSTimer*) { [me follow]; }]; [NSRunLoop.mainRunLoop addTimer:_carry forMode:NSRunLoopCommonModes];
  [self follow]; [self tell:@"carrying|1"];
  if (NSEvent.pressedMouseButtons & 1) {                   // held: it drops where the button goes up
    const CGPoint from = MousePoint(); bool away = false;
    for (;;) {
      NSEvent* e = [NSApp nextEventMatchingMask:NSEventMaskLeftMouseDragged | NSEventMaskLeftMouseUp untilDate:NSDate.distantFuture inMode:NSEventTrackingRunLoopMode dequeue:YES];
      const CGPoint at = MousePoint(); if (std::abs(at.x - from.x) > kNear || std::abs(at.y - from.y) > kNear) away = true;
      if (e.type != NSEventTypeLeftMouseUp) continue;
      [NSApp sendEvent:e];                                 // the page is waiting for it
      if (away) { [self drop:at pin:true]; return; }
      break;
    }
  }
  // Just clicked: it sticks to the mouse until the next click, which only pins
  PickPlace(@"", [me](CGPoint at, bool picked) { [me drop:at pin:picked]; });
}

// ---------------------------------------------------------------- messages from the page

- (BOOL)message:(NSString*)name parts:(NSArray<NSString*>*)part whole:(NSString*)whole {
  const auto number = [&](NSUInteger i) { return i < part.count ? part[i].longLongValue : 0LL; };
  if ([name isEqual:@"height"]) {                          // as tall as the page asks, and still on the screen
    const CGRect r = FromCocoa(self.window.frame), area = FromCocoa(ScreenAt(CGPointMake(CGRectGetMidX(r), CGRectGetMidY(r))).visibleFrame);
    const CGFloat height = std::clamp(number(1), 80LL, 600LL), top = std::max(CGRectGetMinY(area), std::min(r.origin.y, CGRectGetMaxY(area) - height));
    [self.window setFrame:ToCocoa(CGRectMake(r.origin.x, top, r.size.width, height)) display:YES];
  }
  else if ([name isEqual:@"pickup"]) Soon(^{ [self pickUp]; });
  else if ([name isEqual:@"unpin"]) [self remove:static_cast<CGWindowID>(number(1))];
  else if ([name isEqual:@"fade"]) { [self pinOf:static_cast<CGWindowID>(number(1))].opacity = static_cast<int>(number(2)); [self tellPins]; }
  else if ([name isEqual:@"hotkey"]) [self setHotkey:HOTKEY_PIN mods:static_cast<int>(number(1)) vk:static_cast<int>(number(2))];
  else return NO;
  return YES;
}
- (void)closing { for (Pin* p in _pins) [p end]; [_pins removeAllObjects]; }
@end

int main() { return RunApp(PinApp.class); }
