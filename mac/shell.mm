#import "shell.h"
#import <Carbon/Carbon.h>
#include <algorithm>
#include <map>
#include <vector>

// ---------------------------------------------------------------- places on the screen

static CGFloat MainHeight() { return NSScreen.screens.firstObject.frame.size.height; }
NSPoint Flip(CGPoint p) { return NSMakePoint(p.x, MainHeight() - p.y); }
CGPoint MousePoint() { const NSPoint p = NSEvent.mouseLocation; return CGPointMake(p.x, MainHeight() - p.y); }
NSRect ToCocoa(CGRect r) { return NSMakeRect(r.origin.x, MainHeight() - r.origin.y - r.size.height, r.size.width, r.size.height); }
CGRect FromCocoa(NSRect r) { return CGRectMake(r.origin.x, MainHeight() - r.origin.y - r.size.height, r.size.width, r.size.height); }

NSScreen* ScreenAt(CGPoint p) {
  NSScreen* best = NSScreen.screens.firstObject; CGFloat nearest = INFINITY;
  for (NSScreen* s in NSScreen.screens) {
    const CGRect r = FromCocoa(s.frame);
    const CGFloat dx = std::max({CGRectGetMinX(r) - p.x, 0., p.x - CGRectGetMaxX(r)}), dy = std::max({CGRectGetMinY(r) - p.y, 0., p.y - CGRectGetMaxY(r)});
    if (dx * dx + dy * dy < nearest) { nearest = dx * dx + dy * dy; best = s; }
  }
  return best;
}

void Soon(void (^block)()) {
  CFRunLoopPerformBlock(CFRunLoopGetMain(), kCFRunLoopCommonModes, block);
  CFRunLoopWakeUp(CFRunLoopGetMain());
}
NSString* Text(const std::string& s) { return [[NSString alloc] initWithBytes:s.data() length:s.size() encoding:NSUTF8StringEncoding] ?: @""; }

// ---------------------------------------------------------------- keys

namespace {
struct Key { int code, vk; bool extended = false; };
constexpr Key kKeys[] = {
  {18, '1'}, {19, '2'}, {20, '3'}, {21, '4'}, {23, '5'}, {22, '6'}, {26, '7'}, {28, '8'}, {25, '9'}, {29, '0'},
  {0, 'A'}, {11, 'B'}, {8, 'C'}, {2, 'D'}, {14, 'E'}, {3, 'F'}, {5, 'G'}, {4, 'H'}, {34, 'I'}, {38, 'J'}, {40, 'K'}, {37, 'L'}, {46, 'M'},
  {45, 'N'}, {31, 'O'}, {35, 'P'}, {12, 'Q'}, {15, 'R'}, {1, 'S'}, {17, 'T'}, {32, 'U'}, {9, 'V'}, {13, 'W'}, {7, 'X'}, {16, 'Y'}, {6, 'Z'},
  {41, 0xBA}, {24, 0xBB}, {43, 0xBC}, {27, 0xBD}, {47, 0xBE}, {44, 0xBF}, {50, 0xC0}, {33, 0xDB}, {42, 0xDC}, {30, 0xDD}, {39, 0xDE}, {10, 0xE2},
  {36, 13}, {76, 13, true}, {48, 9}, {49, 32}, {51, 8}, {53, 27}, {57, 20},
  {56, 160}, {60, 161}, {59, 162}, {62, 163, true}, {58, 164}, {61, 165, true}, {55, 91, true}, {54, 92, true},
  {123, 37, true}, {126, 38, true}, {124, 39, true}, {125, 40, true}, {115, 36, true}, {119, 35, true}, {116, 33, true}, {121, 34, true}, {117, 46, true}, {114, 45, true},
  {122, 112}, {120, 113}, {99, 114}, {118, 115}, {96, 116}, {97, 117}, {98, 118}, {100, 119}, {101, 120}, {109, 121}, {103, 122}, {111, 123},
  {105, 124}, {107, 125}, {113, 126}, {106, 127}, {64, 128}, {79, 129}, {80, 130}, {90, 131},
  {82, 96}, {83, 97}, {84, 98}, {85, 99}, {86, 100}, {87, 101}, {88, 102}, {89, 103}, {91, 104}, {92, 105},
  {67, 106}, {69, 107}, {78, 109}, {65, 110}, {75, 111, true}, {71, 12}, {81, 146}, {72, 175}, {73, 174}, {74, 173},
};

// What a key types on the keyboard in use, without Shift. Letters move around between countries.
unichar Types(int code) {
  static std::map<int, unichar> known;
  static bool read = false;
  if (!read) {
    read = true;
    TISInputSourceRef source = TISCopyCurrentASCIICapableKeyboardLayoutInputSource();
    const auto data = source ? static_cast<CFDataRef>(TISGetInputSourceProperty(source, kTISPropertyUnicodeKeyLayoutData)) : nullptr;
    if (data) for (const Key& k : kKeys) {
      if (k.code > 50) continue;
      UInt32 dead = 0; UniCharCount length = 0; UniChar out[4] = {};
      if (!UCKeyTranslate(reinterpret_cast<const UCKeyboardLayout*>(CFDataGetBytePtr(data)), static_cast<UInt16>(k.code), kUCKeyActionDisplay, 0, LMGetKbdType(), kUCKeyTranslateNoDeadKeysMask, &dead, 4, &length, out) && length == 1)
        known[k.code] = [[NSString stringWithCharacters:out length:1].uppercaseString characterAtIndex:0];
    }
    if (source) CFRelease(source);
  }
  const auto at = known.find(code); return at == known.end() ? 0 : at->second;
}
bool Letter(int vk) { return vk >= 'A' && vk <= 'Z'; }
}  // namespace

int KeyFromVk(int vk, bool extended) {
  if (vk == 16) vk = 160; else if (vk == 17) vk = 162; else if (vk == 18) vk = 164; else if (vk == 93) vk = 92;
  if (Letter(vk)) for (const Key& k : kKeys) if (k.code <= 50 && Types(k.code) == vk) return k.code;
  int found = -1;
  for (const Key& k : kKeys) if (k.vk == vk && (found < 0 || k.extended == extended)) found = k.code;
  return found;
}
bool VkFromKey(int code, int& vk, int& extended) {
  for (const Key& k : kKeys) if (k.code == code) {
    const unichar c = code <= 50 ? Types(code) : 0;
    vk = Letter(c) ? c : k.vk; extended = k.extended;
    return true;
  }
  return false;
}
NSString* SymbolKeys() {
  NSMutableArray* out = [NSMutableArray new];
  for (const Key& k : kKeys) if (k.vk >= 0xBA && k.vk <= 0xE2) if (const unichar c = Types(k.code); c > 32) [out addObject:[NSString stringWithFormat:@"%d,%d", k.vk, c]];
  return [out componentsJoinedByString:@"|"];
}

// ---------------------------------------------------------------- permissions

static void Explain(NSString* app, NSString* list, NSString* pane) {
  static bool open = false; if (open) return; open = true;
  NSAlert* alert = [NSAlert new];
  alert.messageText = [NSString stringWithFormat:@"%@ needs your permission", app];
  alert.informativeText = [NSString stringWithFormat:@"Open System Settings, Privacy & Security, %@ and switch %@ on.\n\nIs it on already? Remove it from the list with the minus button, then try again. That can be needed after an update.", list, app];
  [alert addButtonWithTitle:@"Open System Settings"]; [alert addButtonWithTitle:@"Not now"];
  [NSApp activateIgnoringOtherApps:YES];
  if ([alert runModal] == NSAlertFirstButtonReturn) [NSWorkspace.sharedWorkspace openURL:[NSURL URLWithString:[@"x-apple.systempreferences:com.apple.preference.security?" stringByAppendingString:pane]]];
  open = false;
}
bool MayControl(NSString* app) {
  if (AXIsProcessTrusted()) return true;
  static bool asked = false;
  if (asked) Soon(^{ Explain(app, @"Accessibility", @"Privacy_Accessibility"); });
  else AXIsProcessTrustedWithOptions((__bridge CFDictionaryRef)@{(__bridge NSString*)kAXTrustedCheckOptionPrompt: @YES});
  asked = true;
  return false;
}
bool MaySeeScreen(NSString* app) {
  if (CGPreflightScreenCaptureAccess()) return true;
  static bool asked = false;
  if (asked) Soon(^{ Explain(app, @"Screen & System Audio Recording", @"Privacy_ScreenCapture"); });
  else CGRequestScreenCaptureAccess();
  asked = true;
  return false;
}

// ---------------------------------------------------------------- signs

NSFont* PixelFont(CGFloat size) { return [NSFont fontWithName:@"NEO Pixel 8" size:size] ?: [NSFont fontWithName:@"NEOPixel8-Regular" size:size] ?: [NSFont monospacedSystemFontOfSize:size * .8 weight:NSFontWeightRegular]; }

@interface SignWindow : NSPanel
@end
@implementation SignWindow
- (BOOL)canBecomeKeyWindow { return NO; }
- (NSRect)constrainFrameRect:(NSRect)frame toScreen:(NSScreen*)screen { return frame; }   // also over the menu bar
@end

NSPanel* SignPanel(bool clickThrough) {
  NSPanel* p = [[SignWindow alloc] initWithContentRect:NSMakeRect(0, 0, 10, 10) styleMask:NSWindowStyleMaskBorderless | NSWindowStyleMaskNonactivatingPanel backing:NSBackingStoreBuffered defer:NO];
  p.opaque = NO; p.backgroundColor = NSColor.clearColor; p.hasShadow = NO; p.hidesOnDeactivate = NO; p.releasedWhenClosed = NO; p.canHide = NO;
  p.level = NSScreenSaverWindowLevel; p.ignoresMouseEvents = clickThrough; p.animationBehavior = NSWindowAnimationBehaviorNone;
  p.collectionBehavior = NSWindowCollectionBehaviorCanJoinAllSpaces | NSWindowCollectionBehaviorFullScreenAuxiliary | NSWindowCollectionBehaviorStationary | NSWindowCollectionBehaviorIgnoresCycle;
  return p;
}

@implementation SignView
- (void)drawRect:(NSRect)dirty {
  NSBezierPath* shape = [NSBezierPath bezierPathWithRoundedRect:NSInsetRect(self.bounds, .5, .5) xRadius:8 yRadius:8];
  [[NSColor colorWithSRGBRed:20 / 255. green:23 / 255. blue:34 / 255. alpha:.96] setFill]; [shape fill];
  [[NSColor colorWithSRGBRed:58 / 255. green:62 / 255. blue:78 / 255. alpha:1] setStroke]; [shape stroke];
  if (self.draw) self.draw(self.bounds);
}
@end
NSPanel* Sign(void (^draw)(NSRect)) {
  NSPanel* p = SignPanel(true); SignView* view = [SignView new]; view.draw = draw; p.contentView = view;
  return p;
}

// ---------------------------------------------------------------- picking a place

static NSMutableArray<NSPanel*>* g_catchers; static NSPanel* g_tip; static NSTimer* g_tipTimer; static EventHotKeyRef g_escape;
static std::function<void(CGPoint, bool)> g_picked;
bool Picking() { return g_catchers != nil; }

static void EndPick(CGPoint at, bool picked) {
  if (!g_catchers) return;
  for (NSPanel* p in g_catchers) [p orderOut:nil];
  g_catchers = nil; [g_tipTimer invalidate]; g_tipTimer = nil; [g_tip orderOut:nil]; g_tip = nil;
  if (g_escape) UnregisterEventHotKey(g_escape); g_escape = nullptr;
  const auto done = std::move(g_picked); g_picked = nullptr;
  if (done) done(at, picked);
}

@interface CatchView : NSView
@end
@implementation CatchView { CGPoint _at; }
- (BOOL)acceptsFirstMouse:(NSEvent*)e { return YES; }
- (void)mouseDown:(NSEvent*)e { _at = MousePoint(); }
- (void)mouseUp:(NSEvent*)e { const CGPoint at = _at; Soon(^{ EndPick(at, true); }); }
- (void)rightMouseDown:(NSEvent*)e {}
- (void)rightMouseUp:(NSEvent*)e { Soon(^{ EndPick({}, false); }); }
@end

void PickPlace(NSString* hint, std::function<void(CGPoint, bool)> done) {
  if (g_catchers) return;
  g_picked = std::move(done); g_catchers = [NSMutableArray new];
  for (NSScreen* s in NSScreen.screens) {
    NSPanel* p = SignPanel(false); p.contentView = [CatchView new]; p.backgroundColor = [NSColor colorWithWhite:0 alpha:.01];
    [p setFrame:s.frame display:YES]; [p orderFrontRegardless]; [g_catchers addObject:p];
  }
  RegisterEventHotKey(kVK_Escape, 0, {'NEOE', 1}, GetApplicationEventTarget(), 0, &g_escape);
  if (!hint.length) return;
  NSDictionary* dim = @{NSFontAttributeName: PixelFont(16), NSForegroundColorAttributeName: [NSColor colorWithSRGBRed:.67 green:.69 blue:.72 alpha:1]};
  NSDictionary* blue = @{NSFontAttributeName: PixelFont(16), NSForegroundColorAttributeName: [NSColor colorWithSRGBRed:.66 green:.78 blue:.98 alpha:1]};
  g_tip = Sign(^(NSRect r) {
    const CGPoint at = MousePoint();
    [[NSString stringWithFormat:@"X %d    Y %d", static_cast<int>(at.x), static_cast<int>(at.y)] drawAtPoint:NSMakePoint(14, r.size.height - 26) withAttributes:blue];
    [hint drawAtPoint:NSMakePoint(14, 8) withAttributes:dim];
  });
  const NSSize size = NSMakeSize(std::max(150., ceil([hint sizeWithAttributes:dim].width)) + 28, 58);
  NSPanel* tip = g_tip;
  void (^follow)(NSTimer*) = ^(NSTimer*) {
    const CGPoint at = MousePoint(); const CGRect screen = FromCocoa(ScreenAt(at).frame);
    const CGFloat x = at.x + 18 + size.width > CGRectGetMaxX(screen) ? at.x - 18 - size.width : at.x + 18, y = at.y + 18 + size.height > CGRectGetMaxY(screen) ? at.y - 18 - size.height : at.y + 18;
    [tip setFrame:ToCocoa(CGRectMake(x, y, size.width, size.height)) display:YES]; tip.contentView.needsDisplay = YES;
  };
  follow(nil); [g_tip orderFrontRegardless];
  g_tipTimer = [NSTimer timerWithTimeInterval:1 / 60. repeats:YES block:follow]; [NSRunLoop.mainRunLoop addTimer:g_tipTimer forMode:NSRunLoopCommonModes];
}

// ---------------------------------------------------------------- the window

@interface NeoWindow : NSWindow
@end
@implementation NeoWindow
- (BOOL)canBecomeKeyWindow { return YES; }
- (BOOL)canBecomeMainWindow { return YES; }
@end
@interface NeoPanel : NSPanel
@end
@implementation NeoPanel
- (BOOL)canBecomeKeyWindow { return YES; }
- (BOOL)canBecomeMainWindow { return YES; }
@end
@interface NeoWeb : WKWebView
@end
@implementation NeoWeb
- (BOOL)acceptsFirstMouse:(NSEvent*)e { return YES; }      // the first click already counts
- (NSMenu*)menuForEvent:(NSEvent*)e { return nil; }
@end

@implementation NeoApp { NSWindow* _window; NeoWeb* _web; BOOL _pageReady, _leaving; std::map<int, EventHotKeyRef> _hotkeys; }
- (NSString*)name { return NSBundle.mainBundle.infoDictionary[@"CFBundleName"]; }
- (NSWindow*)window { return _window; }
- (WKWebView*)web { return _web; }
- (BOOL)pageReady { return _pageReady; }

- (void)tell:(NSString*)message {
  NSData* json = [NSJSONSerialization dataWithJSONObject:@[message] options:0 error:nil]; if (!json) return;
  [_web evaluateJavaScript:[NSString stringWithFormat:@"neoReceive(%@[0])", [[NSString alloc] initWithData:json encoding:NSUTF8StringEncoding]] completionHandler:nil];
}

- (NSString*)folder {
  NSString* path = [NSSearchPathForDirectoriesInDomains(NSApplicationSupportDirectory, NSUserDomainMask, YES).firstObject stringByAppendingPathComponent:self.name];
  [NSFileManager.defaultManager createDirectoryAtPath:path withIntermediateDirectories:YES attributes:nil error:nil];
  return path;
}
- (NSString*)loadSettings { return [NSString stringWithContentsOfFile:[self.folder stringByAppendingPathComponent:@"settings.json"] encoding:NSUTF8StringEncoding error:nil] ?: @"{}"; }
- (BOOL)saveSettings:(NSString*)text { return [text writeToFile:[self.folder stringByAppendingPathComponent:@"settings.json"] atomically:YES encoding:NSUTF8StringEncoding error:nil]; }

- (void)setHotkey:(int)number mods:(int)mods vk:(int)vk {
  if (const auto old = _hotkeys.find(number); old != _hotkeys.end()) { UnregisterEventHotKey(old->second); _hotkeys.erase(old); }
  if (!vk) return;
  const int key = KeyFromVk(vk); EventHotKeyRef made = nullptr;
  const UInt32 with = (mods & 1 ? optionKey : 0) | (mods & 2 ? controlKey : 0) | (mods & 4 ? shiftKey : 0) | (mods & 8 ? cmdKey : 0);
  if (key < 0 || RegisterEventHotKey(static_cast<UInt32>(key), with, {'NEOH', static_cast<UInt32>(number)}, GetApplicationEventTarget(), 0, &made) || !made) { [self tell:[NSString stringWithFormat:@"hotkeyfailed|%d", number]]; return; }
  _hotkeys[number] = made;
}
static OSStatus OnHotkey(EventHandlerCallRef, EventRef event, void* app) {
  EventHotKeyID key{}; GetEventParameter(event, kEventParamDirectObject, typeEventHotKeyID, nullptr, sizeof(key), nullptr, &key);
  if (key.signature == 'NEOE') EndPick({}, false); else [(__bridge NeoApp*)app hotkey:static_cast<int>(key.id)];
  return noErr;
}

- (void)showWindow {
  [NSApp unhide:nil];
  if (_window.miniaturized) [_window deminiaturize:nil];
  [NSApp activateIgnoringOtherApps:YES]; [_window makeKeyAndOrderFront:nil]; [_window makeFirstResponder:_web];
}
// Hiding the whole app, so that the one behind it gets the keyboard. Signs and pins stay.
- (void)hideWindow { if (NSApp.active) [NSApp hide:nil]; else [_window orderOut:nil]; }
- (void)quit { _leaving = YES; [NSApp terminate:nil]; }

// Moves the window (2) or one of its edges (10 left, 11 right, 12 top to 17), numbered as in the pages.
- (void)drag:(int)where {
  if (!(NSEvent.pressedMouseButtons & 1)) return;
  const NSPoint from = NSEvent.mouseLocation; const NSRect start = _window.frame; const NSSize least = self.smallest;
  const bool left = where == 10 || where == 13 || where == 16, right = where == 11 || where == 14 || where == 17, top = where >= 12 && where <= 14, low = where >= 15 && where <= 17;
  for (;;) {
    NSEvent* e = [NSApp nextEventMatchingMask:NSEventMaskLeftMouseDragged | NSEventMaskLeftMouseUp untilDate:NSDate.distantFuture inMode:NSEventTrackingRunLoopMode dequeue:YES];
    const NSPoint at = NSEvent.mouseLocation; const CGFloat dx = at.x - from.x, dy = at.y - from.y; NSRect r = start;
    if (where == 2) { r.origin.x += dx; r.origin.y += dy; }
    if (left) { r.size.width = std::max(least.width, start.size.width - dx); r.origin.x = NSMaxX(start) - r.size.width; }
    if (right) r.size.width = std::max(least.width, start.size.width + dx);
    if (low) { r.size.height = std::max(least.height, start.size.height - dy); r.origin.y = NSMaxY(start) - r.size.height; }
    if (top) r.size.height = std::max(least.height, start.size.height + dy);
    [_window setFrame:r display:YES];
    if (e.type == NSEventTypeLeftMouseUp) { [NSApp sendEvent:e]; break; }     // the page is waiting for it
  }
  [self placed];
}

- (void)userContentController:(WKUserContentController*)c didReceiveScriptMessage:(WKScriptMessage*)m {
  if (![m.body isKindOfClass:NSString.class]) return;
  NSString* whole = m.body; NSArray<NSString*>* part = [whole componentsSeparatedByString:@"|"]; NSString* name = part[0];
  const auto number = [&](NSUInteger i) { return i < part.count ? part[i].intValue : 0; };
  if ([name isEqual:@"ready"]) _pageReady = YES;
  if ([self message:name parts:part whole:whole]) return;
  if ([name isEqual:@"ready"]) [self tell:[@"init|" stringByAppendingString:self.loadSettings]];
  else if ([name isEqual:@"shown"]) Soon(^{ [self showWindow]; [self tell:@"shown"]; });
  else if ([name isEqual:@"save"]) [self tell:[self saveSettings:[whole substringFromIndex:5]] ? @"saved|1" : @"saved|0"];
  else if ([name isEqual:@"hotkey"]) [self setHotkey:number(1) mods:number(2) vk:number(3)];
  else if ([name isEqual:@"drag"]) { const int where = part.count > 1 ? number(1) : 2; Soon(^{ [self drag:where]; }); }
  else if ([name isEqual:@"minimize"]) [_window miniaturize:nil];
  else if ([name isEqual:@"quit"]) [self quit];
}

// ---------------------------------------------------------------- life

- (NSSize)size { return NSMakeSize(400, 400); }
- (NSSize)smallest { return NSZeroSize; }
- (BOOL)floats { return NO; }
- (void)started {}
- (BOOL)message:(NSString*)name parts:(NSArray<NSString*>*)parts whole:(NSString*)whole { return NO; }
- (NSString*)firstMessages { return nil; }
- (void)hotkey:(int)number {}
- (void)placed {}
- (void)active:(BOOL)on { [self tell:on ? @"active|1" : @"active|0"]; }
- (void)closing {}
- (void)loadPage { [_web loadHTMLString:[self page] baseURL:[NSURL URLWithString:@"https://neo.invalid/"]]; }
- (NSString*)page { return [NSString stringWithContentsOfURL:[NSBundle.mainBundle URLForResource:@"page" withExtension:@"html"] encoding:NSUTF8StringEncoding error:nil]; }

- (void)menus {
  NSMenu* bar = [NSMenu new];
  const auto menu = [&](NSString* title) { NSMenuItem* item = [bar addItemWithTitle:title action:nil keyEquivalent:@""]; item.submenu = [[NSMenu alloc] initWithTitle:title]; return item.submenu; };
  NSMenu* app = menu(self.name);
  [app addItemWithTitle:[@"About " stringByAppendingString:self.name] action:@selector(orderFrontStandardAboutPanel:) keyEquivalent:@""]; [app addItem:NSMenuItem.separatorItem];
  [app addItemWithTitle:[@"Hide " stringByAppendingString:self.name] action:@selector(hide:) keyEquivalent:@"h"]; [app addItem:NSMenuItem.separatorItem];
  [app addItemWithTitle:[@"Quit " stringByAppendingString:self.name] action:@selector(terminate:) keyEquivalent:@"q"];
  NSMenu* edit = menu(@"Edit");      // without these, copy and paste don't work in the page
  [edit addItemWithTitle:@"Undo" action:@selector(undo:) keyEquivalent:@"z"]; [edit addItemWithTitle:@"Redo" action:@selector(redo:) keyEquivalent:@"Z"]; [edit addItem:NSMenuItem.separatorItem];
  [edit addItemWithTitle:@"Cut" action:@selector(cut:) keyEquivalent:@"x"]; [edit addItemWithTitle:@"Copy" action:@selector(copy:) keyEquivalent:@"c"];
  [edit addItemWithTitle:@"Paste" action:@selector(paste:) keyEquivalent:@"v"]; [edit addItemWithTitle:@"Select All" action:@selector(selectAll:) keyEquivalent:@"a"];
  NSMenu* window = menu(@"Window");
  [window addItemWithTitle:@"Minimize" action:@selector(neoMinimize:) keyEquivalent:@"m"]; [window addItemWithTitle:@"Close" action:@selector(neoClose:) keyEquivalent:@"w"];
  NSApp.mainMenu = bar;
}
- (void)neoMinimize:(id)sender { [_window miniaturize:nil]; }
- (void)neoClose:(id)sender { [_web evaluateJavaScript:@"document.getElementById('close').click()" completionHandler:nil]; }

- (void)applicationDidFinishLaunching:(NSNotification*)n {
  [self menus];
  const EventTypeSpec pressed{kEventClassKeyboard, kEventHotKeyPressed};
  InstallApplicationEventHandler(OnHotkey, 1, &pressed, (__bridge void*)self, nullptr);

  const NSSize size = self.size; const NSRect area = ScreenAt(MousePoint()).visibleFrame; const BOOL floats = self.floats;
  const NSRect at = NSMakeRect(NSMidX(area) - size.width / 2, NSMidY(area) - std::min(size.height, area.size.height) / 2, size.width, std::min(size.height, area.size.height));
  const NSWindowStyleMask style = NSWindowStyleMaskBorderless | NSWindowStyleMaskMiniaturizable | (floats ? NSWindowStyleMaskNonactivatingPanel : 0);
  _window = [(floats ? NeoPanel.class : NeoWindow.class) alloc];
  _window = [_window initWithContentRect:at styleMask:style backing:NSBackingStoreBuffered defer:NO];
  _window.title = self.name; _window.releasedWhenClosed = NO; _window.opaque = NO; _window.backgroundColor = NSColor.clearColor; _window.hasShadow = YES; _window.delegate = self;
  if (floats) { ((NSPanel*)_window).hidesOnDeactivate = NO; _window.collectionBehavior = NSWindowCollectionBehaviorCanJoinAllSpaces | NSWindowCollectionBehaviorFullScreenAuxiliary; }
  NSView* glass = [NSView new]; glass.wantsLayer = YES; glass.layer.cornerRadius = 10; glass.layer.masksToBounds = YES; glass.layer.backgroundColor = NSColor.blackColor.CGColor;
  glass.layer.borderWidth = 1; glass.layer.borderColor = [NSColor colorWithSRGBRed:58 / 255. green:62 / 255. blue:78 / 255. alpha:1].CGColor;
  _window.contentView = glass;

  WKWebViewConfiguration* setup = [WKWebViewConfiguration new];
  setup.mediaTypesRequiringUserActionForPlayback = WKAudiovisualMediaTypeNone;
  [setup.userContentController addScriptMessageHandler:self name:@"neo"];
  NSString* bridge = [NSString stringWithContentsOfURL:[NSBundle.mainBundle URLForResource:@"bridge" withExtension:@"js"] encoding:NSUTF8StringEncoding error:nil];
  if (self.smallest.width) bridge = [bridge stringByAppendingString:@"\nneoEdges();"];
  [setup.userContentController addUserScript:[[WKUserScript alloc] initWithSource:bridge injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES]];
  _web = [[NeoWeb alloc] initWithFrame:glass.bounds configuration:setup];
  _web.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable; _web.navigationDelegate = self; _web.underPageBackgroundColor = NSColor.blackColor;
  [glass addSubview:_web positioned:NSWindowBelow relativeTo:nil];
  [self started];
  [self loadPage];
  [self performSelector:@selector(slowPage) withObject:nil afterDelay:8 inModes:@[NSRunLoopCommonModes]];
  if (getenv("NEO_TEST")) [NSThread detachNewThreadWithBlock:^{ [self listen]; }];
}
- (void)slowPage { if (!_pageReady) [self showWindow]; }     // show it anyway

// Only its own page, whatever is dropped on it.
- (void)webView:(WKWebView*)web decidePolicyForNavigationAction:(WKNavigationAction*)action decisionHandler:(void (^)(WKNavigationActionPolicy))decide {
  static bool first = true; decide(first ? WKNavigationActionPolicyAllow : WKNavigationActionPolicyCancel); first = false;
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView*)web { [self quit]; }

- (void)windowDidBecomeKey:(NSNotification*)n { [self active:YES]; }
- (void)windowDidResignKey:(NSNotification*)n { [self active:NO]; }
- (BOOL)applicationShouldHandleReopen:(NSApplication*)app hasVisibleWindows:(BOOL)visible { [self showWindow]; return NO; }
- (NSApplicationTerminateReply)applicationShouldTerminate:(NSApplication*)app {
  if (!_pageReady || _leaving) { [self closing]; return NSTerminateNow; }
  _leaving = YES; [self tell:@"leave"];                      // the page saves and fades out, then says quit
  [self performSelector:@selector(quit) withObject:nil afterDelay:3 inModes:@[NSRunLoopCommonModes]];
  return NSTerminateCancel;
}

// The tests type JavaScript into the page through the program's input. Only when started with NEO_TEST set.
- (void)listen {
  char* line = nullptr; size_t room = 0; ssize_t length;
  while ((length = getline(&line, &room, stdin)) > 0) {
    NSDictionary* ask = [NSJSONSerialization JSONObjectWithData:[NSData dataWithBytes:line length:static_cast<NSUInteger>(length)] options:0 error:nil]; if (!ask) continue;
    Soon(^{
      [self->_web callAsyncJavaScript:ask[@"js"] arguments:nil inFrame:nil inContentWorld:WKContentWorld.pageWorld completionHandler:^(id value, NSError* error) {
        NSString* wrong = error ? error.userInfo[@"WKJavaScriptExceptionMessage"] ?: error.localizedDescription : nil;
        NSData* out = [NSJSONSerialization dataWithJSONObject:@{@"id": ask[@"id"], wrong ? @"error" : @"value": wrong ?: value ?: NSNull.null} options:0 error:nil];
        printf("%s\n", [[NSString alloc] initWithData:out encoding:NSUTF8StringEncoding].UTF8String); fflush(stdout);
      }];
    });
  }
}
@end

int RunApp(Class app) {
  @autoreleasepool {
    static NeoApp* delegate; delegate = [app new];
    [NSApplication sharedApplication]; NSApp.delegate = delegate; [NSApp setActivationPolicy:NSApplicationActivationPolicyRegular];
    [NSApp run];
  }
  return 0;
}
