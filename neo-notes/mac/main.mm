// NEO Notes on a Mac: the pins that float over everything, their hotkeys and the sync's clock. The window itself
// is ui/ and the site's own Notes, the same as on Windows, and what every app shares is in mac/shell.mm.
#import <QuartzCore/QuartzCore.h>
#include <algorithm>
#include "../../mac/shell.h"

namespace {
constexpr int kMostCopied = 5000;            // as long as a pin can be
enum { HOTKEY_SHOW, HOTKEY_PIN };
}

@interface PinsView : NSView
@property(copy) void (^dropped)();
@end
@implementation PinsView
- (BOOL)acceptsFirstMouse:(NSEvent*)e { return YES; }
- (void)resetCursorRects { [self addCursorRect:self.bounds cursor:NSCursor.openHandCursor]; }
- (void)mouseDown:(NSEvent*)down {                     // drag it anywhere
  const NSPoint from = NSEvent.mouseLocation, start = self.window.frame.origin;
  for (;;) {
    NSEvent* e = [NSApp nextEventMatchingMask:NSEventMaskLeftMouseDragged | NSEventMaskLeftMouseUp untilDate:NSDate.distantFuture inMode:NSEventTrackingRunLoopMode dequeue:YES];
    const NSPoint at = NSEvent.mouseLocation;
    [self.window setFrameOrigin:NSMakePoint(start.x + at.x - from.x, start.y + at.y - from.y)];
    if (e.type == NSEventTypeLeftMouseUp) break;
  }
  self.dropped();
}
@end

// The place of the pins is remembered as the corner nearest to a corner of the screen, so pins on the right stay
// on the right when a longer one comes.
@interface NotesApp : NeoApp
@end
@implementation NotesApp { NSPanel* _pins; CGSize _size; CGPoint _corner; bool _right, _low, _placed, _through, _front; NSTimer* _sync; }

- (NSSize)size { return NSMakeSize(460, 640); }
- (NSSize)smallest { return NSMakeSize(380, 420); }

- (void)started {
  _through = true; _pins = SignPanel(true); _pins.title = @"NEO Notes pins";
  PinsView* view = [PinsView new]; view.wantsLayer = YES; view.layer.contentsGravity = kCAGravityResize; view.layer.magnificationFilter = kCAFilterNearest;
  __weak NotesApp* me = self; view.dropped = ^{ [me pinsDropped]; };
  _pins.contentView = view;
  // A page that isn't seen gets its own timers slowed down
  _sync = [NSTimer timerWithTimeInterval:20 repeats:YES block:^(NSTimer*) { [me tell:@"tick"]; }]; [NSRunLoop.mainRunLoop addTimer:_sync forMode:NSRunLoopCommonModes];
  [NSNotificationCenter.defaultCenter addObserverForName:NSApplicationDidChangeScreenParametersNotification object:nil queue:nil usingBlock:^(NSNotification*) { [me movePins]; }];
}

// The page lives at the site's address, so that the sync works, but its files all come from the app.
- (void)loadPage {
  const char* test = getenv("NEO_NOTES_SITE");                 // only the test sets this, to sync with itself
  [self.web loadHTMLString:[self page] baseURL:[NSURL URLWithString:[(test ? @(test) : @"https://neoragdoll.co.uk") stringByAppendingString:@"/neo-notes-app"]]];
}

- (void)movePins {
  if (!_size.width) return;
  // Just inside the corner, so that a corner on the edge of a screen counts for that screen
  const CGRect area = FromCocoa(ScreenAt(CGPointMake(_corner.x + (_right ? -1 : 1), _corner.y + (_low ? -1 : 1))).frame);
  const CGFloat x = _right ? _corner.x - _size.width : _corner.x, y = _low ? _corner.y - _size.height : _corner.y;
  [_pins setFrame:ToCocoa(CGRectMake(std::max(CGRectGetMinX(area), std::min(x, CGRectGetMaxX(area) - _size.width)), std::max(CGRectGetMinY(area), std::min(y, CGRectGetMaxY(area) - _size.height)), _size.width, _size.height)) display:YES];
}
- (void)pinsThrough { _pins.ignoresMouseEvents = _through && !_front; }

// The page sends its picture as base64: four bytes a pixel, blue first, already multiplied by how solid they are.
- (void)drawPins:(int)width height:(int)height picture:(NSString*)base64 {
  NSData* data = width > 0 && height > 0 && width <= 16000 && height <= 16000 ? [[NSData alloc] initWithBase64EncodedString:base64 options:0] : nil;
  if (data.length != static_cast<NSUInteger>(width) * static_cast<NSUInteger>(height) * 4 || !data.length) { _size = CGSizeZero; [_pins orderOut:nil]; return; }
  CGDataProviderRef from = CGDataProviderCreateWithCFData((__bridge CFDataRef)data); CGColorSpaceRef colors = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
  CGImageRef image = CGImageCreate(static_cast<size_t>(width), static_cast<size_t>(height), 8, 32, static_cast<size_t>(width) * 4, colors, static_cast<CGBitmapInfo>(kCGImageAlphaPremultipliedFirst) | kCGBitmapByteOrder32Little, from, nullptr, false, kCGRenderingIntentDefault);
  if (!_placed) { const CGRect area = FromCocoa(NSScreen.screens.firstObject.visibleFrame); _corner = CGPointMake(area.origin.x + 24, area.origin.y + 24); _placed = true; }
  const CGFloat scale = self.window.backingScaleFactor;
  _size = CGSizeMake(width / scale, height / scale);
  [CATransaction begin]; [CATransaction setDisableActions:YES];
  _pins.contentView.layer.contents = (__bridge id)image; [self movePins];
  [CATransaction commit];
  [_pins orderFrontRegardless];
  CGImageRelease(image); CGColorSpaceRelease(colors); CGDataProviderRelease(from);
}
- (void)pinsDropped {
  const CGRect r = FromCocoa(_pins.frame), area = FromCocoa(ScreenAt(CGPointMake(CGRectGetMidX(r), CGRectGetMidY(r))).frame);
  _right = CGRectGetMidX(r) > CGRectGetMidX(area); _low = CGRectGetMidY(r) > CGRectGetMidY(area);
  _corner = CGPointMake(_right ? CGRectGetMaxX(r) : r.origin.x, _low ? CGRectGetMaxY(r) : r.origin.y);
  [self tell:[NSString stringWithFormat:@"pinsat|%.0f|%.0f|%d|%d", _corner.x, _corner.y, _right, _low]];
  [self movePins];                                       // back inside, if it was dropped over the edge
}

- (void)active:(BOOL)on { _front = on; [self pinsThrough]; }  // the pins can be dragged while this window is in front
- (void)hotkey:(int)number {
  if (number == HOTKEY_SHOW) { [self tell:@"hotkey|0"]; return; }
  NSString* copied = [NSPasteboard.generalPasteboard stringForType:NSPasteboardTypeString] ?: @"";
  if (copied.length > kMostCopied) copied = [copied substringToIndex:[copied rangeOfComposedCharacterSequenceAtIndex:kMostCopied].location];
  [self tell:[@"copied|" stringByAppendingString:copied]];
}
- (void)placed {
  const CGRect r = FromCocoa(self.window.frame);
  [self tell:[NSString stringWithFormat:@"windowat|%.0f|%.0f|%.0f|%.0f", r.origin.x, r.origin.y, r.size.width, r.size.height]];
}
- (void)placeWindow:(CGRect)r {
  const CGRect area = FromCocoa(ScreenAt(CGPointMake(CGRectGetMidX(r), CGRectGetMidY(r))).visibleFrame); const NSSize least = self.smallest;
  r.size.width = std::min(std::max(r.size.width, least.width), area.size.width); r.size.height = std::min(std::max(r.size.height, least.height), area.size.height);
  r.origin.x = std::max(CGRectGetMinX(area), std::min(r.origin.x, CGRectGetMaxX(area) - r.size.width)); r.origin.y = std::max(CGRectGetMinY(area), std::min(r.origin.y, CGRectGetMaxY(area) - r.size.height));
  [self.window setFrame:ToCocoa(r) display:YES];
}

- (BOOL)message:(NSString*)name parts:(NSArray<NSString*>*)part whole:(NSString*)whole {
  const auto number = [&](NSUInteger i) { return i < part.count ? static_cast<int>(std::clamp(part[i].longLongValue, -100000LL, 100000LL)) : 0; };
  if ([name isEqual:@"pins"]) [self drawPins:number(1) height:number(2) picture:part.count > 3 ? part[3] : @""];
  else if ([name isEqual:@"pinsat"]) { _corner = CGPointMake(number(1), number(2)); _right = number(3) != 0; _low = number(4) != 0; _placed = true; [self movePins]; }
  else if ([name isEqual:@"through"]) { _through = number(1) != 0; [self pinsThrough]; }
  else if ([name isEqual:@"window"]) [self placeWindow:CGRectMake(number(1), number(2), number(3), number(4))];
  else return NO;
  return YES;
}
@end

int main() { return RunApp(NotesApp.class); }
