// What every NEO app needs on a Mac: a window that shows its page (ui/), hotkeys that work everywhere,
// a settings file, small signs on top of everything, and names for keys. The apps' own parts are in
// neo-*/mac/main.mm. The page and the app talk in plain strings, "name|value|value", as on Windows.
#pragma once
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#include <functional>
#include <string>

// Places on the screen count from the top left of the main screen, in points, as mouse events have them.
CGPoint MousePoint();
NSPoint Flip(CGPoint p);                 // to and from Cocoa, which counts from the bottom
NSRect ToCocoa(CGRect r);
CGRect FromCocoa(NSRect r);
NSScreen* ScreenAt(CGPoint p);           // the nearest one

// Runs on the main thread, also while a window is being dragged. From any thread.
void Soon(void (^block)());
NSString* Text(const std::string& s);

// The pages name keys by their Windows numbers, so macros and settings mean the same everywhere.
int KeyFromVk(int vk, bool extended = false);           // -1 when a Mac has no such key
bool VkFromKey(int key, int& vk, int& extended);
NSString* SymbolKeys();                                 // "vk,character|vk,character", for this keyboard

// Asks once with the system's own window, after that explains where the switch is. True when it is allowed.
bool MayControl(NSString* app);
bool MaySeeScreen(NSString* app);

NSPanel* SignPanel(bool clickThrough);                  // on top of everything, never takes the keyboard
NSFont* PixelFont(CGFloat size);

// A drawing on a small dark sign. `width` and `height` in points.
@interface SignView : NSView
@property(copy) void (^draw)(NSRect bounds);
@end
NSPanel* Sign(void (^draw)(NSRect bounds));

// Waits for a click anywhere, which nothing else gets. Esc or the right button cancels.
void PickPlace(NSString* hint, std::function<void(CGPoint at, bool picked)> done);
bool Picking();

@interface NeoApp : NSObject <NSApplicationDelegate, NSWindowDelegate, WKScriptMessageHandler, WKNavigationDelegate>
@property(readonly) NSString* name;
@property(readonly) NSWindow* window;
@property(readonly) WKWebView* web;
@property(readonly) BOOL pageReady;
- (void)tell:(NSString*)message;
- (NSString*)folder;                                    // ~/Library/Application Support/<name>
- (NSString*)loadSettings;
- (BOOL)saveSettings:(NSString*)text;
- (void)setHotkey:(int)number mods:(int)mods vk:(int)vk;  // tells the page "hotkeyfailed|number"
- (void)showWindow;
- (void)hideWindow;
- (void)quit;
// For the apps to fill in
- (NSSize)size;
- (NSSize)smallest;                                     // zero: this window can't be resized
- (BOOL)floats;                                         // also over full screen apps, and clicking it leaves your app in front
- (void)started;
- (NSString*)firstMessages;                             // nil: "init|" and the settings
- (BOOL)message:(NSString*)name parts:(NSArray<NSString*>*)parts whole:(NSString*)whole;   // NO: let NeoApp do it
- (void)hotkey:(int)number;
- (void)placed;                                         // the window was moved or resized by hand
- (void)active:(BOOL)on;
- (void)closing;
- (void)loadPage;
- (NSString*)page;
@end

int RunApp(Class app);
