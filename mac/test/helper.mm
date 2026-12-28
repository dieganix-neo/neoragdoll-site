// Small Mac helper for the tests: presses keys, moves the mouse, opens another window over the app and tells
// where the app's windows are. Places count from the top left, in points.  mac-helper <pid of the app> <command> ...
#import <Cocoa/Cocoa.h>
#import <Carbon/Carbon.h>
#include <cstdio>
#include <iostream>
#include <string>
#include <thread>
#include <vector>

static CGEventSourceRef g_source;
static void Send(CGEventRef e) { CGEventPost(kCGHIDEventTap, e); CFRelease(e); usleep(20000); }
static void Mouse(CGEventType type, CGPoint at, int clicks = 1, CGMouseButton button = kCGMouseButtonLeft) {
  CGEventRef e = CGEventCreateMouseEvent(g_source, type, at, button); CGEventSetIntegerValueField(e, kCGMouseEventClickState, clicks); Send(e);
}
static NSArray<NSDictionary*>* Windows(CGWindowListOption which) { return CFBridgingRelease(CGWindowListCopyWindowInfo(which, kCGNullWindowID)); }
static int Pid(NSDictionary* w) { return [w[(id)kCGWindowOwnerPID] intValue]; }
static CGRect Bounds(NSDictionary* w) { CGRect r{}; CGRectMakeWithDictionaryRepresentation((__bridge CFDictionaryRef)w[(id)kCGWindowBounds], &r); return r; }

int main(int argc, char** argv) {
  @autoreleasepool {
    const pid_t app = argc > 1 ? atoi(argv[1]) : 0; const std::string command = argc > 2 ? argv[2] : "";
    const auto number = [&](int i) { return i + 2 < argc ? atof(argv[i + 2]) : 0.; };
    g_source = CGEventSourceCreate(kCGEventSourceStateHIDSystemState);
    if (command == "cover") {                  // cover x y w h [title] [red] [full]: another app's window in front. Prints the clicks it gets
      [NSApplication sharedApplication]; [NSApp setActivationPolicy:NSApplicationActivationPolicyRegular];
      const CGFloat h = NSScreen.screens[0].frame.size.height;
      NSWindow* w = [[NSWindow alloc] initWithContentRect:NSMakeRect(number(1), h - number(2) - number(4), number(3), number(4)) styleMask:NSWindowStyleMaskTitled | NSWindowStyleMaskResizable | NSWindowStyleMaskMiniaturizable backing:NSBackingStoreBuffered defer:NO];
      w.title = argc > 7 ? @(argv[7]) : @"Cover"; const bool red = argc > 8 && !strcmp(argv[8], "red"), full = argc > 9;
      w.backgroundColor = red ? [NSColor colorWithSRGBRed:150 / 255. green:50 / 255. blue:50 / 255. alpha:1] : [NSColor colorWithSRGBRed:40 / 255. green:90 / 255. blue:60 / 255. alpha:1];
      [NSEvent addLocalMonitorForEventsMatchingMask:NSEventMaskLeftMouseDown | NSEventMaskRightMouseDown | NSEventMaskOtherMouseDown | NSEventMaskKeyDown | NSEventMaskKeyUp handler:^NSEvent*(NSEvent* e) {
        const CGPoint at = CGEventGetLocation(e.CGEvent); const bool key = e.type == NSEventTypeKeyDown || e.type == NSEventTypeKeyUp;
        if (key) printf("{\"t\":%.4f,\"key\":%d,\"down\":%d}\n", e.timestamp * 1000, e.keyCode, e.type == NSEventTypeKeyDown);
        else printf("{\"t\":%.4f,\"b\":%ld,\"n\":%ld,\"x\":%.0f,\"y\":%.0f}\n", e.timestamp * 1000, static_cast<long>(e.buttonNumber), static_cast<long>(e.clickCount), at.x, at.y);
        fflush(stdout); return key ? nil : e;
      }];
      [w makeKeyAndOrderFront:nil]; [NSApp activateIgnoringOtherApps:YES];
      if (full) { w.collectionBehavior = NSWindowCollectionBehaviorFullScreenPrimary; dispatch_async(dispatch_get_main_queue(), ^{ [w toggleFullScreen:nil]; }); }
      std::thread([w] {                        // typed to it: "move x y", "min", "back", "front"
        for (std::string line; std::getline(std::cin, line);) dispatch_async(dispatch_get_main_queue(), ^{
          double x, y;
          if (sscanf(line.c_str(), "move %lf %lf", &x, &y) == 2) [w setFrameTopLeftPoint:NSMakePoint(x, NSScreen.screens[0].frame.size.height - y)];
          else if (line == "min") [w miniaturize:nil]; else if (line == "back") [w deminiaturize:nil];
          else if (line == "front") { [NSApp activateIgnoringOtherApps:YES]; [w makeKeyAndOrderFront:nil]; }
        });
      }).detach();
      [NSApp run];
    } else if (command == "holdkey") {         // holdkey <key code> <mods>: another app that owns a hotkey, until killed
      [NSApplication sharedApplication]; EventHotKeyRef k;
      puts(RegisterEventHotKey(static_cast<UInt32>(number(1)), static_cast<UInt32>(number(2)), {'TEST', 1}, GetApplicationEventTarget(), kEventHotKeyExclusive, &k) ? "failed" : "held"); fflush(stdout); [NSApp run];
    } else if (command == "key") {             // key <key code> [ctrl,alt,shift,cmd]
      const std::string mods = argc > 4 ? argv[4] : ""; CGEventFlags flags = 0; std::vector<int> held;
      const auto mod = [&](const char* name, CGEventFlags flag, int code) { if (mods.find(name) != std::string::npos) { flags |= flag; held.push_back(code); } };
      mod("ctrl", kCGEventFlagMaskControl, 59); mod("alt", kCGEventFlagMaskAlternate, 58); mod("shift", kCGEventFlagMaskShift, 56); mod("cmd", kCGEventFlagMaskCommand, 55);
      const auto press = [&](int code, bool down, CGEventFlags with) { CGEventRef e = CGEventCreateKeyboardEvent(g_source, static_cast<CGKeyCode>(code), down); CGEventSetFlags(e, with); Send(e); };
      for (int k : held) press(k, true, flags);
      press(static_cast<int>(number(1)), true, flags); press(static_cast<int>(number(1)), false, flags);
      for (int k : held) press(k, false, 0);
    } else if (command == "mouse") {           // mouse x y [click|right]
      const CGPoint at = CGPointMake(number(1), number(2)); const std::string what = argc > 5 ? argv[5] : "";
      Mouse(kCGEventMouseMoved, at); usleep(60000);
      if (what == "click") { Mouse(kCGEventLeftMouseDown, at); usleep(40000); Mouse(kCGEventLeftMouseUp, at); }
      if (what == "right") { Mouse(kCGEventRightMouseDown, at, 1, kCGMouseButtonRight); usleep(40000); Mouse(kCGEventRightMouseUp, at, 1, kCGMouseButtonRight); }
    } else if (command == "drag") {            // drag x1 y1 x2 y2
      const CGPoint a = CGPointMake(number(1), number(2)), b = CGPointMake(number(3), number(4));
      Mouse(kCGEventMouseMoved, a); usleep(100000); Mouse(kCGEventLeftMouseDown, a); usleep(250000);
      for (int n = 1; n <= 10; n++) { Mouse(kCGEventLeftMouseDragged, CGPointMake(a.x + (b.x - a.x) * n / 10, a.y + (b.y - a.y) * n / 10)); usleep(30000); }
      Mouse(kCGEventLeftMouseUp, b);
    } else if (command == "at") {              // at x y: whose window would get a click there?
      [NSApplication sharedApplication];
      const NSInteger n = [NSWindow windowNumberAtPoint:NSMakePoint(number(1), NSScreen.screens[0].frame.size.height - number(2)) belowWindowWithWindowNumber:0];
      const char* found = "other"; for (NSDictionary* w in Windows(kCGWindowListOptionAll)) if ([w[(id)kCGWindowNumber] integerValue] == n && Pid(w) == app) found = "app";
      puts(found);
    } else if (command == "pixel") {           // pixel x y: the colour there, as people see it
      CGImageRef image = CGWindowListCreateImage(CGRectMake(number(1), number(2), 1, 1), kCGWindowListOptionOnScreenOnly, kCGNullWindowID, kCGWindowImageNominalResolution);
      if (image) { NSColor* c = [[[[NSBitmapImageRep alloc] initWithCGImage:image] colorAtX:0 y:0] colorUsingColorSpace:NSColorSpace.sRGBColorSpace]; printf("%.0f %.0f %.0f\n", c.redComponent * 255, c.greenComponent * 255, c.blueComponent * 255); }
    } else if (command == "front") {           // does the app have the keyboard?
      puts(NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier == app ? "app" : "other");
    } else if (command == "windows") {         // the app's windows, front to back: id left top width height layer onscreen
      for (NSDictionary* w in Windows(kCGWindowListOptionAll | kCGWindowListExcludeDesktopElements)) if (Pid(w) == app) {
        const CGRect r = Bounds(w);
        printf("%d %.0f %.0f %.0f %.0f %d %d\n", [w[(id)kCGWindowNumber] intValue], r.origin.x, r.origin.y, r.size.width, r.size.height, [w[(id)kCGWindowLayer] intValue], [w[(id)kCGWindowIsOnscreen] boolValue]);
      }
    } else return 2;
  }
  return 0;
}
