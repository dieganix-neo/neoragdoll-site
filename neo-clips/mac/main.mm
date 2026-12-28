// NEO Clips on a Mac: hotkeys, the menu bar item, the message in the corner and the files. The window is ui/, the same
// as on Windows, engine.mm does the recording, and what every app shares is in mac/shell.mm.
#import <AVFoundation/AVFoundation.h>
#import <ServiceManagement/ServiceManagement.h>
#include <sys/stat.h>
#include <algorithm>
#include <cmath>
#include "../../mac/shell.h"
#include "../src/resource.h"
#include "engine.h"

namespace {
constexpr int kLengths[] = {30, 60, 120, 300, 600}, kRecordKey = 5;

NSString* Clean(NSString* text) { return [[(text ?: @"") componentsSeparatedByCharactersInSet:[NSCharacterSet characterSetWithCharactersInString:@"|\n\r\t"]] componentsJoinedByString:@" "]; }
NSString* FileName(NSString* name) {
  NSMutableCharacterSet* bad = [NSMutableCharacterSet characterSetWithCharactersInString:@"<>:\"/\\|?*"]; [bad formUnionWithCharacterSet:NSCharacterSet.controlCharacterSet];
  name = [[name componentsSeparatedByCharactersInSet:bad] componentsJoinedByString:@" "];
  name = [name stringByTrimmingCharactersInSet:[NSCharacterSet characterSetWithCharactersInString:@" ."]];
  return name.length > 120 ? [name substringToIndex:[name rangeOfComposedCharacterSequenceAtIndex:120].location] : name;
}
// The page only ever names a file; it can't point outside the clips folder.
bool PlainName(NSString* name) { return name.length > 4 && [name isEqual:FileName(name)] && [name.pathExtension.lowercaseString isEqual:@"mp4"]; }
NSString* FreePath(NSString* folder, NSString* name) {
  NSString* path = [folder stringByAppendingPathComponent:[name stringByAppendingString:@".mp4"]];
  for (int i = 2; [NSFileManager.defaultManager fileExistsAtPath:path]; i++) path = [folder stringByAppendingPathComponent:[NSString stringWithFormat:@"%@ (%d).mp4", name, i]];
  return path;
}
NSString* Length(double seconds) {
  const int s = std::max(1, static_cast<int>(seconds + .5));
  if (s < 60) return [NSString stringWithFormat:@"%d second%@", s, s == 1 ? @"" : @"s"];
  if (s % 60 == 0) return [NSString stringWithFormat:@"%d minute%@", s / 60, s == 60 ? @"" : @"s"];
  return [NSString stringWithFormat:@"%d min %d s", s / 60, s % 60];
}
NSColor* Rgb(int r, int g, int b) { return [NSColor colorWithSRGBRed:r / 255. green:g / 255. blue:b / 255. alpha:1]; }

// Two soft notes, made here so no sound file is needed: going up when something was saved or started, down otherwise.
NSData* ChimeWave(bool up) {
  constexpr uint32_t rate = 44100, samples = rate * 26 / 100; NSMutableData* wave = [NSMutableData new];
  const auto put = [&](uint32_t v, NSUInteger bytes) { [wave appendBytes:&v length:bytes]; };
  const auto tag = [&](const char* t) { [wave appendBytes:t length:4]; };
  tag("RIFF"); put(36 + samples * 2, 4); tag("WAVE"); tag("fmt "); put(16, 4); put(1, 2); put(1, 2); put(rate, 4); put(rate * 2, 4); put(2, 2); put(16, 2); tag("data"); put(samples * 2, 4);
  for (uint32_t i = 0; i < samples; i++) {
    double v = 0;
    for (int note = 0; note < 2; note++) { const double t = (i - note * rate * .08) / rate; if (t > 0) v += std::sin(6.28318 * (note == (up ? 0 : 1) ? 784 : 1175) * t) * std::exp(-t * 22) * std::min(1., t * 400); }
    put(static_cast<uint16_t>(static_cast<int16_t>(v * 4200)), 2);
  }
  return wave;
}
}  // namespace

@interface ClipsApp : NeoApp <NSMenuDelegate>
@end
@implementation ClipsApp {
  std::unique_ptr<Engine> _engine; std::string _source; NSString *_clips, *_recording; BOOL _sound, _toasts, _stay, _hidden, _told, _zoomed; NSRect _before;
  NSStatusItem* _item; NSPanel* _toast; NSString* _toastText; NSColor* _toastDot; NSTimer *_toastEnd, *_status; AVAudioPlayer* _chimes[2]; NSMutableDictionary<NSString*, NSString*>* _known; dispatch_queue_t _files;
}

- (NSSize)size { return NSMakeSize(1080, 720); }
- (NSSize)smallest { return NSMakeSize(860, 600); }

- (void)started {
  _sound = _toasts = _stay = YES; _known = [NSMutableDictionary new]; _files = dispatch_queue_create("files", DISPATCH_QUEUE_SERIAL);
  for (const bool up : {false, true}) { _chimes[up] = [[AVAudioPlayer alloc] initWithData:ChimeWave(up) error:nil]; [_chimes[up] prepareToPlay]; }
  // Opened by the Mac when you logged in: stay in the menu bar
  NSAppleEventDescriptor* how = NSAppleEventManager.sharedAppleEventManager.currentAppleEvent;
  _hidden = how.eventID == kAEOpenApplication && [how paramDescriptorForKeyword:keyAEPropData].enumCodeValue == keyAELaunchedAsLogInItem;
  _item = [NSStatusBar.systemStatusBar statusItemWithLength:NSSquareStatusItemLength]; _item.menu = [NSMenu new]; _item.menu.delegate = self;
  __weak ClipsApp* me = self;
  _toast = Sign(^(NSRect r) { [me drawToast:r]; });
  [_toast setFrame:NSMakeRect(0, 0, 10, 10) display:NO]; _toast.alphaValue = 0; [_toast orderFrontRegardless];    // so that it can be left out of recordings
  _engine = std::make_unique<Engine>([me](bool recording, bool ok, const std::string& path, double seconds) { NSString* where = Text(path); Soon(^{ [me saved:recording ok:ok path:where seconds:seconds]; }); });
  _engine->LeaveOut(static_cast<uint32_t>(_toast.windowNumber));
  _status = [NSTimer timerWithTimeInterval:.25 repeats:YES block:^(NSTimer*) { [me tellStatus]; }]; [NSRunLoop.mainRunLoop addTimer:_status forMode:NSRunLoopCommonModes];
  [self drawItem];
}
// Only a page from disk may play videos from disk.
- (void)loadPage {
  NSURL* page = [NSURL fileURLWithPath:[self.folder stringByAppendingPathComponent:@"window.html"]];
  [[self page] writeToURL:page atomically:YES encoding:NSUTF8StringEncoding error:nil];
  [self.web loadFileURL:page allowingReadAccessToURL:[NSURL fileURLWithPath:@"/"]];
}

// ---------------------------------------------------------------- files

- (NSString*)defaultFolder { return [NSSearchPathForDirectoriesInDomains(NSMoviesDirectory, NSUserDomainMask, YES).firstObject stringByAppendingPathComponent:@"NEO Clips"]; }
- (NSString*)clipFolder {
  NSString* folder = _clips.length ? _clips : self.defaultFolder;
  [NSFileManager.defaultManager createDirectoryAtPath:folder withIntermediateDirectories:YES attributes:nil error:nil];
  return folder;
}
// What clips are called after: the game or app in front.
- (NSString*)newPath {
  std::string app; if (_source.rfind("window:", 0) == 0) Engine::FindWindow(_source, &app);
  NSRunningApplication* front = NSWorkspace.sharedWorkspace.frontmostApplication;
  NSString* name = app.size() ? Text(app) : front.processIdentifier == getpid() || [front.bundleIdentifier isEqual:@"com.apple.finder"] ? @"" : front.localizedName;
  name = FileName(name ?: @""); if (name.length > 60) name = [name substringToIndex:60];
  NSDateFormatter* when = [NSDateFormatter new]; when.locale = [NSLocale localeWithLocaleIdentifier:@"en_US_POSIX"]; when.dateFormat = @"yyyy-MM-dd HH.mm.ss";
  return FreePath(self.clipFolder, [NSString stringWithFormat:@"%@ %@", name.length ? name : @"Screen", [when stringFromDate:NSDate.date]]);
}
// Lists the folder on another thread: opening every file takes a moment when there are hundreds.
- (void)listClips {
  NSString *folder = self.clipFolder, *recording = _recording;
  dispatch_async(_files, ^{
    NSMutableDictionary* now = [NSMutableDictionary new]; NSMutableString* out = [@"clips|" mutableCopy];
    for (NSString* name in [NSFileManager.defaultManager contentsOfDirectoryAtPath:folder error:nil]) {
      NSString* path = [folder stringByAppendingPathComponent:name]; struct stat about;
      if (!PlainName(name) || [path isEqual:recording] || stat(path.fileSystemRepresentation, &about) || !S_ISREG(about.st_mode)) continue;
      const long long time = about.st_mtimespec.tv_sec * 1000LL + about.st_mtimespec.tv_nsec / 1000000; NSString* key = [NSString stringWithFormat:@"%@|%lld|%lld", path, static_cast<long long>(about.st_size), time];
      NSString* facts = self->_known[key];
      if (!facts) { mp4::Reader reader; reader.open(std::string(path.fileSystemRepresentation), false); facts = [NSString stringWithFormat:@"%lld|%d|%d", static_cast<long long>(reader.info.seconds * 1000), reader.info.width, reader.info.height]; }
      now[key] = facts; [out appendFormat:@"%@|%lld|%lld|%@\n", name, static_cast<long long>(about.st_size), time, facts];
    }
    self->_known = now; Soon(^{ [self tell:out]; });
  });
}
- (void)chooseFolder {
  NSOpenPanel* panel = [NSOpenPanel openPanel]; panel.canChooseFiles = NO; panel.canChooseDirectories = YES; panel.canCreateDirectories = YES; panel.directoryURL = [NSURL fileURLWithPath:self.clipFolder];
  [panel beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse answer) { if (answer == NSModalResponseOK && panel.URL.path) [self tell:[@"folder|" stringByAppendingString:panel.URL.path]]; }];
}
- (void)autostart:(BOOL)on {
  SMAppService* me = SMAppService.mainAppService; const bool is = me.status == SMAppServiceStatusEnabled;
  if (on && !is) [me registerAndReturnError:nil]; else if (!on && is) [me unregisterAndReturnError:nil];
}

// ---------------------------------------------------------------- the little message in the corner

- (void)drawToast:(NSRect)r {
  [_toastDot setFill]; NSRectFill(NSMakeRect(14, (r.size.height - 8) / 2, 8, 8));
  [_toastText drawAtPoint:NSMakePoint(30, 14) withAttributes:@{NSFontAttributeName: PixelFont(16), NSForegroundColorAttributeName: Rgb(230, 231, 234)}];
}
// Top right of the screen in use. Shown over games, but left out of recordings.
- (void)toast:(NSString*)text dot:(NSColor*)dot {
  if (!_toasts) return;
  _toastText = text; _toastDot = dot; [_toastEnd invalidate];
  const CGFloat width = ceil([text sizeWithAttributes:@{NSFontAttributeName: PixelFont(16)}].width) + 44; const NSRect area = (NSScreen.mainScreen ?: NSScreen.screens.firstObject).visibleFrame;
  [_toast setFrame:NSMakeRect(NSMaxX(area) - width - 20, NSMaxY(area) - 44 - 20, width, 44) display:YES]; _toast.contentView.needsDisplay = YES; _toast.alphaValue = .94; [_toast orderFrontRegardless];
  __weak NSPanel* panel = _toast; _toastEnd = [NSTimer timerWithTimeInterval:2.4 repeats:NO block:^(NSTimer*) { panel.alphaValue = 0; }]; [NSRunLoop.mainRunLoop addTimer:_toastEnd forMode:NSRunLoopCommonModes];
}
- (void)chime:(BOOL)up { if (_sound) { _chimes[up].currentTime = 0; [_chimes[up] play]; } }

// ---------------------------------------------------------------- the menu bar

- (void)drawItem {
  const bool recording = _engine && _engine->Recording();
  NSImage* image = [NSImage imageWithSystemSymbolName:recording ? @"record.circle.fill" : @"gobackward" accessibilityDescription:@"NEO Clips"]; [image setTemplate:YES];
  _item.button.image = image; _item.button.contentTintColor = recording ? NSColor.systemRedColor : nil;
  _item.button.toolTip = recording ? @"NEO Clips: recording" : _engine && _engine->Replay() ? @"NEO Clips: replay is on" : @"NEO Clips";
}
- (void)menuNeedsUpdate:(NSMenu*)menu {
  [menu removeAllItems]; menu.autoenablesItems = NO;
  const auto add = [&](NSString* title, SEL what) { NSMenuItem* item = [menu addItemWithTitle:title action:what keyEquivalent:@""]; item.target = self; return item; };
  add(@"Open NEO Clips", @selector(open:)); add(@"Save the last 30 seconds", @selector(saveShort:)).enabled = _engine->Replay();
  add(_engine->Recording() ? @"Stop recording" : @"Start recording", @selector(toggleRecording:)); add(@"Open the clips folder", @selector(openFolder:));
  [menu addItem:NSMenuItem.separatorItem]; add(@"Quit", @selector(leave:));
}
- (void)open:(id)sender { [self showWindow]; }
- (void)saveShort:(id)sender { [self save:30]; }
- (void)toggleRecording:(id)sender { [self record:!_engine->Recording()]; }
- (void)openFolder:(id)sender { [NSWorkspace.sharedWorkspace openURL:[NSURL fileURLWithPath:self.clipFolder]]; }
- (void)leave:(id)sender { [self quit]; }
- (void)showWindow { [super showWindow]; if (self.pageReady) [self listClips]; }
- (NSApplicationTerminateReply)applicationShouldTerminate:(NSApplication*)app { [self closing]; return NSTerminateNow; }
- (void)closing { [_status invalidate]; _status = nil; _engine.reset(); }    // finishes the recording first

// ---------------------------------------------------------------- recording

- (void)save:(int)seconds {
  if (_engine->Status().state != EngineState::Running || !_engine->Replay()) { [self chime:NO]; [self toast:@"Replay is off, nothing saved" dot:Rgb(255, 211, 106)]; [self tell:@"off"]; return; }
  _engine->SaveReplay(seconds, self.newPath.fileSystemRepresentation);
}
- (void)record:(BOOL)on {
  if (on == _engine->Recording()) return;
  if (on) {
    if (!MaySeeScreen(self.name)) return;
    _recording = self.newPath; _engine->StartRecording(_recording.fileSystemRepresentation); [self chime:YES]; [self toast:@"Recording" dot:Rgb(255, 51, 70)];
  } else _engine->StopRecording();
  [self drawItem]; [self tellStatus];
}
- (void)saved:(bool)recording ok:(bool)ok path:(NSString*)path seconds:(double)seconds {
  if (recording) { _recording = nil; [self drawItem]; }
  [self chime:ok];
  if (ok) [self toast:[recording ? @"Recording saved, " : @"Saved the last " stringByAppendingString:Length(seconds)] dot:Rgb(79, 212, 107)];
  else [self toast:recording ? @"The recording could not be saved" : @"The clip could not be saved" dot:Rgb(255, 211, 106)];
  [self tell:[NSString stringWithFormat:@"saved|%d|%d|%@|%f", recording, ok, path.lastPathComponent, seconds]];
  [self listClips];
}
- (void)tellStatus {
  if (!self.pageReady || !_engine || !self.window.visible || self.window.miniaturized) return;
  const EngineStatus s = _engine->Status(); const Levels& l = _engine->levels;
  static NSString* const names[] = {@"off", @"starting", @"running", @"waiting", @"failed"};
  [self tell:[NSString stringWithFormat:@"status|%@|%@|%@|%d|%d|%d|%d|%d|%.2f|%.2f|%llu|%lld|%lld|%.3f|%.3f|%d|%d", names[static_cast<int>(s.state)], Text(s.problem), Text(s.encoder), s.hardware, s.recording, s.width, s.height, s.fps, s.buffered, s.recorded, static_cast<unsigned long long>(s.memory), s.pictures, s.dropped,
    static_cast<double>(l.systemPeak.load()), static_cast<double>(l.micPeak.load()), l.micBlocked.load(), _engine->Replay()]];
}
- (void)tellSources {
  NSMutableString* out = [@"sources|" mutableCopy]; int count = 1;
  for (NSScreen* s in NSScreen.screens) {
    const auto display = [s.deviceDescription[@"NSScreenNumber"] unsignedIntValue]; const bool main = display == CGMainDisplayID(); const NSSize size = [s convertRectToBacking:s.frame].size;
    [out appendFormat:@"screen:%@\t%@ (%.0f x %.0f)\n", main ? @"" : [NSString stringWithFormat:@"%u", display], main ? @"Main screen" : [NSString stringWithFormat:@"Screen %d", ++count], size.width, size.height];
  }
  for (NSDictionary* w in CFBridgingRelease(CGWindowListCopyWindowInfo(kCGWindowListOptionOnScreenOnly | kCGWindowListExcludeDesktopElements, kCGNullWindowID))) {
    NSString *title = Clean(w[(id)kCGWindowName]), *owner = Clean(w[(id)kCGWindowOwnerName]); CGRect r{}; CGRectMakeWithDictionaryRepresentation((__bridge CFDictionaryRef)w[(id)kCGWindowBounds], &r);
    if ([w[(id)kCGWindowLayer] intValue] || [w[(id)kCGWindowOwnerPID] intValue] == getpid() || !title.length || r.size.width < 100 || r.size.height < 60) continue;
    [out appendFormat:@"window:%u:%@\t%@\n", [w[(id)kCGWindowNumber] unsignedIntValue], owner, [title isEqual:owner] ? title : [NSString stringWithFormat:@"%@, %@", owner, title]];
  }
  [self tell:out];
}
- (void)tellMicrophones {
  NSMutableString* out = [@"mics|" mutableCopy]; NSArray* types = @[AVCaptureDeviceTypeBuiltInMicrophone, AVCaptureDeviceTypeExternalUnknown];
  for (AVCaptureDevice* d in [AVCaptureDeviceDiscoverySession discoverySessionWithDeviceTypes:types mediaType:AVMediaTypeAudio position:AVCaptureDevicePositionUnspecified].devices) [out appendFormat:@"%@\t%@\n", Clean(d.uniqueID), Clean(d.localizedName)];
  [self tell:out];
}
- (void)hotkey:(int)number { if (number == kRecordKey) [self record:!_engine->Recording()]; else if (number >= 0 && number < kRecordKey) [self save:kLengths[number]]; }

// ---------------------------------------------------------------- messages from the page

- (void)placed { if (_zoomed) { _zoomed = NO; [self tell:@"zoomed|0"]; } }
- (void)zoom {
  _zoomed = !_zoomed; if (_zoomed) _before = self.window.frame;
  [self.window setFrame:_zoomed ? (self.window.screen ?: NSScreen.mainScreen).visibleFrame : _before display:YES]; [self tell:_zoomed ? @"zoomed|1" : @"zoomed|0"];
}

- (BOOL)message:(NSString*)name parts:(NSArray<NSString*>*)part whole:(NSString*)whole {
  const auto text = [&](NSUInteger i) { return i < part.count ? part[i] : @""; };
  const auto number = [&](NSUInteger i) { return static_cast<int>(text(i).longLongValue); };
  const auto answer = [&](NSString* what, bool ok, NSString* about) { [self tell:[NSString stringWithFormat:@"did|%@|%d|%@", what, ok, about]]; };
  NSString* clip = PlainName(text(1)) ? [self.clipFolder stringByAppendingPathComponent:text(1)] : nil; NSFileManager* files = NSFileManager.defaultManager;

  if ([name isEqual:@"ready"]) { [self tell:[NSString stringWithFormat:@"about|%s|%@", APP_VERSION, self.defaultFolder]]; [self tell:[@"init|" stringByAppendingString:self.loadSettings]]; }
  else if ([name isEqual:@"shown"]) { if (_hidden) { _hidden = NO; [self tell:@"shown"]; } else Soon(^{ [self showWindow]; [self tell:@"shown"]; }); }
  else if ([name isEqual:@"config"]) {
    EngineConfig c; c.source = _source = text(1).UTF8String; c.fps = std::clamp(number(2), 30, 120); c.height = number(3); c.quality = number(4); c.cursor = number(5) != 0; c.mic = text(6).UTF8String;
    Levels& l = _engine->levels; l.system = number(7) != 0; l.systemVolume = number(8) / 100.f; l.mic = number(9) != 0; l.micVolume = number(10) / 100.f;
    _engine->SetBuffer(std::clamp(number(11), 30, 600)); _engine->Configure(c);
  }
  else if ([name isEqual:@"options"]) { _clips = text(1); _sound = number(2) != 0; _toasts = number(3) != 0; _stay = number(4) != 0; [self autostart:number(5) != 0]; [self listClips]; }
  else if ([name isEqual:@"replay"]) { if (number(1)) MaySeeScreen(self.name); _engine->SetReplay(number(1) != 0); [self drawItem]; [self tellStatus]; }
  else if ([name isEqual:@"save"]) [self save:number(1)];
  else if ([name isEqual:@"record"]) [self record:number(1) != 0];
  else if ([name isEqual:@"store"]) { if (![self saveSettings:[whole substringFromIndex:6]]) answer(@"store", false, @""); }
  else if ([name isEqual:@"sources"]) [self tellSources];
  else if ([name isEqual:@"mics"]) [self tellMicrophones];
  else if ([name isEqual:@"list"]) [self listClips];
  else if ([name isEqual:@"openfolder"]) [self openFolder:nil];
  else if ([name isEqual:@"choosefolder"]) [self chooseFolder];
  else if ([name isEqual:@"maximize"]) [self zoom];
  else if ([name isEqual:@"close"]) {
    if (!_stay) { [self quit]; return YES; }
    [self hideWindow]; if (!_told) [self toast:@"Still running, in the menu bar" dot:Rgb(168, 199, 250)]; _told = YES;
  }
  else if (!clip) return NO;
  else if ([name isEqual:@"reveal"]) [NSWorkspace.sharedWorkspace activateFileViewerSelectingURLs:@[[NSURL fileURLWithPath:clip]]];
  else if ([name isEqual:@"copy"]) { [NSPasteboard.generalPasteboard clearContents]; answer(@"copy", [NSPasteboard.generalPasteboard writeObjects:@[[NSURL fileURLWithPath:clip]]], @""); }
  else if ([name isEqual:@"delete"]) { answer(@"delete", [files trashItemAtURL:[NSURL fileURLWithPath:clip] resultingItemURL:nil error:nil], @""); [self listClips]; }
  else if ([name isEqual:@"rename"]) {
    NSString* wanted = FileName(text(2)); NSString* to = [self.clipFolder stringByAppendingPathComponent:[wanted stringByAppendingString:@".mp4"]];
    const bool same = [to caseInsensitiveCompare:clip] == NSOrderedSame;
    answer(@"rename", wanted.length && (same || ![files fileExistsAtPath:to]) && !rename(clip.fileSystemRepresentation, to.fileSystemRepresentation), [wanted stringByAppendingString:@".mp4"]); [self listClips];
  }
  else if ([name isEqual:@"trim"]) {
    NSString* to = FreePath(self.clipFolder, [text(1).stringByDeletingPathExtension stringByAppendingString:@" trimmed"]); const double start = number(2) / 1000., end = number(3) / 1000.;
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
      const bool ok = mp4::trim(std::string(clip.fileSystemRepresentation), std::string(to.fileSystemRepresentation), start, end); if (!ok) unlink(to.fileSystemRepresentation);
      Soon(^{ [self tell:[NSString stringWithFormat:@"did|trim|%d|%@", ok, to.lastPathComponent]]; [self listClips]; });
    });
  }
  else return NO;
  return YES;
}
@end

int main() { return RunApp(ClipsApp.class); }
