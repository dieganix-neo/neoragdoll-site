// See engine.h. The buffer, the recorder and the controls are the same as in src/engine.cpp.
#import "engine.h"
#import <AVFoundation/AVFoundation.h>
#import <AppKit/AppKit.h>
#import <AudioToolbox/AudioToolbox.h>
#import <ScreenCaptureKit/ScreenCaptureKit.h>
#import <VideoToolbox/VideoToolbox.h>
#include <unistd.h>
#include <algorithm>
#include <chrono>
#include <cmath>

namespace {
constexpr long long kSecond = 1000000000;
// Bits per pixel for Low, Medium, High and Very high
constexpr double kQuality[] = {.045, .075, .11, .18};
constexpr int kAudioBits = 192000;
constexpr int64_t kDelay = kAudioRate * 15 / 100;     // how far behind the clock the mix runs, so slow devices still make it
constexpr int64_t kRing = kAudioRate * 4;

// The clock everything is timed with, in ns. Pictures and sounds are stamped with the same one.
long long Now() { return static_cast<long long>(clock_gettime_nsec_np(CLOCK_UPTIME_RAW)); }
long long Ns(CMTime t) { return CMTIME_IS_NUMERIC(t) ? static_cast<long long>(CMTimeGetSeconds(t) * kSecond) : 0; }

// One sound source, laid out on the session's timeline in a ring; whatever it didn't deliver stays silent.
struct Source {
  std::mutex lock;
  std::vector<float> ring = std::vector<float>(kRing * 2);
  int64_t write = -1, played = 0;                      // where the next sample goes, -1 before the first
  // `left` and `right` step by `step` floats per sample
  void Add(const float* left, const float* right, int step, int64_t frames, long long time, long long epoch) {
    std::lock_guard hold(lock);
    const int64_t should = static_cast<int64_t>(static_cast<double>(time - epoch) * kAudioRate / kSecond);
    int64_t from = 0; const int64_t off = write < 0 ? kRing : should - write;
    if (std::abs(off) > 2400) write = should;          // a gap, or the start
    else if (off < -240 && frames > 1) from = 1;       // clocks drift apart slowly: leave out one sample,
    else if (off > 240 && frames) Put(left[0], right[0]);   // or repeat one, which nobody hears
    for (int64_t i = from; i < frames; i++) Put(left[i * step], right[i * step]);
  }
  void Put(float l, float r) { if (write >= played && write < played + kRing) { ring[write % kRing * 2] = l; ring[write % kRing * 2 + 1] = r; } write++; }
  // Adds samples up to `until` to the mix and clears their place for the next time round.
  void Take(int64_t from, int64_t until, float volume, std::vector<float>& mix, float& peak) {
    std::lock_guard hold(lock);
    for (int64_t at = from; at < until; at++) for (int c = 0; c < 2; c++) { float& place = ring[at % kRing * 2 + c]; const float v = place * volume; mix[(at - from) * 2 + c] += v; peak = std::max(peak, std::abs(v)); place = 0; }
    played = until;
  }
};

// Reads 32 bit sound of one or two channels, in one block or in one block per channel.
void AddSound(Source& to, CMSampleBufferRef sample, long long time, long long epoch) {
  const auto* format = CMAudioFormatDescriptionGetStreamBasicDescription(CMSampleBufferGetFormatDescription(sample));
  if (!format || !(format->mFormatFlags & kAudioFormatFlagIsFloat) || format->mBitsPerChannel != 32 || std::abs(format->mSampleRate - kAudioRate) > 1) return;
  size_t size = 0; if (CMSampleBufferGetAudioBufferListWithRetainedBlockBuffer(sample, &size, nullptr, 0, nullptr, nullptr, 0, nullptr) || !size) return;
  std::vector<char> room(size); auto* list = reinterpret_cast<AudioBufferList*>(room.data()); CMBlockBufferRef block = nullptr;
  if (CMSampleBufferGetAudioBufferListWithRetainedBlockBuffer(sample, nullptr, list, size, nullptr, nullptr, kCMSampleBufferFlag_AudioBufferList_Assure16ByteAlignment, &block)) return;
  const int64_t frames = CMSampleBufferGetNumSamples(sample);
  if (list->mNumberBuffers && list->mBuffers[0].mData) {
    const auto* first = static_cast<const float*>(list->mBuffers[0].mData); const int step = static_cast<int>(std::max(1u, list->mBuffers[0].mNumberChannels));
    const float* second = list->mNumberBuffers > 1 ? static_cast<const float*>(list->mBuffers[1].mData) : step > 1 ? first + 1 : first;
    if (frames * step * 4 <= static_cast<int64_t>(list->mBuffers[0].mDataByteSize)) to.Add(first, second, step, frames, time, epoch);
  }
  if (block) CFRelease(block);
}
}  // namespace

// ---------------------------------------------------------------- pictures and sound from the Mac

API_AVAILABLE(macos(13.0))
@interface Screen : NSObject <SCStreamOutput, SCStreamDelegate>
- (instancetype)initWith:(SCContentFilter*)filter setup:(SCStreamConfiguration*)setup sound:(std::shared_ptr<Source>)sound;
- (NSError*)start;
- (void)stop;
- (CVPixelBufferRef)latest CF_RETURNS_RETAINED;
@property(readonly) BOOL ended;
@property long long epoch;                             // 0: leave the sound out for now
@end
@implementation Screen { SCStream* _stream; dispatch_queue_t _pictures, _sounds; std::shared_ptr<Source> _sound; std::mutex _lock; CVPixelBufferRef _last; std::atomic<bool> _over; }
- (instancetype)initWith:(SCContentFilter*)filter setup:(SCStreamConfiguration*)setup sound:(std::shared_ptr<Source>)sound {
  if (!(self = [super init])) return nil;
  _sound = std::move(sound); _pictures = dispatch_queue_create("pictures", dispatch_queue_attr_make_with_qos_class(DISPATCH_QUEUE_SERIAL, QOS_CLASS_USER_INTERACTIVE, 0)); _sounds = dispatch_queue_create("sounds", dispatch_queue_attr_make_with_qos_class(DISPATCH_QUEUE_SERIAL, QOS_CLASS_USER_INTERACTIVE, 0));
  _stream = [[SCStream alloc] initWithFilter:filter configuration:setup delegate:self];
  [_stream addStreamOutput:self type:SCStreamOutputTypeScreen sampleHandlerQueue:_pictures error:nil];
  [_stream addStreamOutput:self type:SCStreamOutputTypeAudio sampleHandlerQueue:_sounds error:nil];
  return self;
}
- (void)dealloc { if (_last) CVPixelBufferRelease(_last); }
- (NSError*)start {
  dispatch_semaphore_t done = dispatch_semaphore_create(0); __block NSError* wrong = nil;
  [_stream startCaptureWithCompletionHandler:^(NSError* error) { wrong = error; dispatch_semaphore_signal(done); }];
  if (dispatch_semaphore_wait(done, dispatch_time(DISPATCH_TIME_NOW, 10 * NSEC_PER_SEC))) return [NSError errorWithDomain:@"NEO" code:1 userInfo:nil];
  return wrong;
}
- (void)stop {
  dispatch_semaphore_t done = dispatch_semaphore_create(0);
  [_stream stopCaptureWithCompletionHandler:^(NSError*) { dispatch_semaphore_signal(done); }];
  dispatch_semaphore_wait(done, dispatch_time(DISPATCH_TIME_NOW, 3 * NSEC_PER_SEC));
}
- (BOOL)ended { return _over; }
- (CVPixelBufferRef)latest { std::lock_guard hold(_lock); return _last ? CVPixelBufferRetain(_last) : nullptr; }
- (void)stream:(SCStream*)stream didStopWithError:(NSError*)error { _over = true; }
- (void)stream:(SCStream*)stream didOutputSampleBuffer:(CMSampleBufferRef)sample ofType:(SCStreamOutputType)type {
  if (type == SCStreamOutputTypeAudio) { if (const long long epoch = self.epoch) AddSound(*_sound, sample, Ns(CMSampleBufferGetPresentationTimeStamp(sample)), epoch); return; }
  NSArray* notes = (__bridge NSArray*)CMSampleBufferGetSampleAttachmentsArray(sample, NO);
  if ([notes.firstObject[SCStreamFrameInfoStatus] integerValue] != SCFrameStatusComplete) return;   // nothing changed: the last one stays
  CVPixelBufferRef pixels = CMSampleBufferGetImageBuffer(sample); if (!pixels) return;
  std::lock_guard hold(_lock);
  if (_last) CVPixelBufferRelease(_last);
  _last = CVPixelBufferRetain(pixels);
}
@end

@interface Microphone : NSObject <AVCaptureAudioDataOutputSampleBufferDelegate>
- (instancetype)initWith:(NSString*)wanted sound:(std::shared_ptr<Source>)sound epoch:(long long)epoch;
- (void)stop;
@property(readonly) BOOL fine;
@end
@implementation Microphone { AVCaptureSession* _session; dispatch_queue_t _queue; std::shared_ptr<Source> _sound; long long _epoch; NSString* _id; }
- (instancetype)initWith:(NSString*)wanted sound:(std::shared_ptr<Source>)sound epoch:(long long)epoch {
  if (!(self = [super init])) return nil;
  AVCaptureDevice* device = wanted.length ? [AVCaptureDevice deviceWithUniqueID:wanted] : nil; if (!device) device = [AVCaptureDevice defaultDeviceWithMediaType:AVMediaTypeAudio];
  AVCaptureDeviceInput* input = device ? [AVCaptureDeviceInput deviceInputWithDevice:device error:nil] : nil; if (!input) return nil;
  _sound = std::move(sound); _epoch = epoch; _queue = dispatch_queue_create("microphone", DISPATCH_QUEUE_SERIAL); _session = [AVCaptureSession new];
  AVCaptureAudioDataOutput* output = [AVCaptureAudioDataOutput new];
  output.audioSettings = @{AVFormatIDKey: @(kAudioFormatLinearPCM), AVSampleRateKey: @(kAudioRate), AVNumberOfChannelsKey: @2, AVLinearPCMBitDepthKey: @32, AVLinearPCMIsFloatKey: @YES, AVLinearPCMIsBigEndianKey: @NO, AVLinearPCMIsNonInterleaved: @NO};
  [output setSampleBufferDelegate:self queue:_queue];
  if (![_session canAddInput:input] || ![_session canAddOutput:output]) return nil;
  [_session addInput:input]; [_session addOutput:output]; [_session startRunning]; _id = device.uniqueID;
  return self;
}
- (BOOL)fine { return _session.running && [AVCaptureDevice deviceWithUniqueID:_id].connected; }
- (void)stop { [_session stopRunning]; }
- (void)captureOutput:(AVCaptureOutput*)output didOutputSampleBuffer:(CMSampleBufferRef)sample fromConnection:(AVCaptureConnection*)connection {
  CMTime time = CMSampleBufferGetPresentationTimeStamp(sample);
  if (CMClockRef clock = _session.synchronizationClock) time = CMSyncConvertTime(time, clock, CMClockGetHostTimeClock());
  AddSound(*_sound, sample, Ns(time), _epoch);
}
@end

// ---------------------------------------------------------------- mixing and encoding the sound

namespace {
class Audio {
 public:
  using Sink = std::function<void(PacketPtr)>;
  Audio(Levels& levels, std::string mic, std::shared_ptr<Source> system, long long epoch, Sink sink) : levels_(levels), mic_(std::move(mic)), system_(std::move(system)), epoch_(epoch), sink_(std::move(sink)) {
    AudioStreamBasicDescription in{}; in.mSampleRate = kAudioRate; in.mFormatID = kAudioFormatLinearPCM; in.mFormatFlags = kAudioFormatFlagsNativeFloatPacked; in.mChannelsPerFrame = 2; in.mBitsPerChannel = 32; in.mFramesPerPacket = 1; in.mBytesPerFrame = in.mBytesPerPacket = 8;
    AudioStreamBasicDescription out{}; out.mSampleRate = kAudioRate; out.mFormatID = kAudioFormatMPEG4AAC; out.mChannelsPerFrame = 2; out.mFramesPerPacket = kAudioFrame;
    if (AudioConverterNew(&in, &out, &encoder_)) { encoder_ = nullptr; return; }
    UInt32 bits = kAudioBits; AudioConverterSetProperty(encoder_, kAudioConverterEncodeBitRate, sizeof(bits), &bits);
    UInt32 size = sizeof(largest_); if (AudioConverterGetProperty(encoder_, kAudioConverterPropertyMaximumOutputPacketSize, &size, &largest_) || !largest_) largest_ = 8192;
    AudioConverterPrimeInfo prime{}; size = sizeof(prime); if (!AudioConverterGetProperty(encoder_, kAudioConverterPrimeInfo, &size, &prime) && prime.leadingFrames) priming_ = prime.leadingFrames;
    thread_ = std::thread([this] { Run(); });
  }
  ~Audio() { stop_ = true; if (thread_.joinable()) thread_.join(); if (encoder_) AudioConverterDispose(encoder_); }
  bool Working() const { return encoder_ != nullptr; }

 private:
  static OSStatus Feed(AudioConverterRef, UInt32* packets, AudioBufferList* data, AudioStreamPacketDescription**, void* self) {
    auto& a = *static_cast<Audio*>(self);
    if (!a.waiting_) { *packets = 0; return 'more'; }      // not the end, there is just nothing more yet
    a.waiting_ = false; *packets = kAudioFrame;
    data->mNumberBuffers = 1; data->mBuffers[0].mNumberChannels = 2; data->mBuffers[0].mDataByteSize = kAudioFrame * 8; data->mBuffers[0].mData = a.block_.data();
    return noErr;
  }
  void Encode() {
    waiting_ = true;
    for (;;) {
      auto packet = std::make_shared<Packet>(); packet->video = false; packet->data.resize(largest_);
      AudioBufferList out{}; out.mNumberBuffers = 1; out.mBuffers[0].mNumberChannels = 2; out.mBuffers[0].mDataByteSize = largest_; out.mBuffers[0].mData = packet->data.data();
      AudioStreamPacketDescription about{}; UInt32 count = 1;
      const OSStatus result = AudioConverterFillComplexBuffer(encoder_, Feed, this, &count, &out, &about);
      if (count) {
        packet->data.resize(out.mBuffers[0].mDataByteSize); packet->dts = packet->pts = made_ - priming_; made_ += kAudioFrame;
        if (!packet->data.empty() && packet->pts >= 0) sink_(std::move(packet));
      }
      if (result || !count) return;
    }
  }
  void Run() {
    pthread_set_qos_class_self_np(QOS_CLASS_USER_INTERACTIVE, 0);
    auto voice = std::make_shared<Source>(); Microphone* mic = nil; bool asked = false;
    int64_t played = 0; float systemPeak = 0, micPeak = 0; long long nextPeak = 0, nextMic = 0; std::vector<float> mix; block_.resize(kAudioFrame * 2); size_t filled = 0;
    while (!stop_) @autoreleasepool {
      if (!levels_.mic) { if (mic) { [mic stop]; mic = nil; } levels_.micBlocked = false; nextMic = 0; }
      else if (Now() > nextMic) {
        nextMic = Now() + 2 * kSecond;
        const AVAuthorizationStatus may = [AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeAudio];
        levels_.micBlocked = may == AVAuthorizationStatusDenied || may == AVAuthorizationStatusRestricted;
        if (may == AVAuthorizationStatusNotDetermined && !asked) { asked = true; [AVCaptureDevice requestAccessForMediaType:AVMediaTypeAudio completionHandler:^(BOOL) {}]; }
        if (mic && !mic.fine) { [mic stop]; mic = nil; }                  // it was unplugged
        if (!mic && may == AVAuthorizationStatusAuthorized) mic = [[Microphone alloc] initWith:@(mic_.c_str()) sound:voice epoch:epoch_];
      }
      const int64_t until = static_cast<int64_t>(static_cast<double>(Now() - epoch_) * kAudioRate / kSecond) - kDelay;
      while (played < until) {
        const int64_t some = std::min<int64_t>(until - played, static_cast<int64_t>(kAudioFrame - filled));
        mix.assign(static_cast<size_t>(some) * 2, 0);
        system_->Take(played, played + some, levels_.system ? levels_.systemVolume.load() : 0, mix, systemPeak); voice->Take(played, played + some, levels_.mic ? levels_.micVolume.load() : 0, mix, micPeak);
        for (size_t i = 0; i < mix.size(); i++) block_[filled * 2 + i] = std::clamp(mix[i], -1.f, 1.f);
        filled += static_cast<size_t>(some); played += some;
        if (filled == kAudioFrame) { Encode(); filled = 0; }
      }
      if (Now() > nextPeak) { levels_.systemPeak = systemPeak; levels_.micPeak = micPeak; systemPeak = micPeak = 0; nextPeak = Now() + kSecond / 10; }
      std::this_thread::sleep_for(std::chrono::milliseconds(10));
    }
    [mic stop]; levels_.systemPeak = levels_.micPeak = 0;
  }
  Levels& levels_; std::string mic_; std::shared_ptr<Source> system_; long long epoch_; Sink sink_;
  AudioConverterRef encoder_ = nullptr; UInt32 largest_ = 0; int64_t made_ = 0, priming_ = 2112;
  std::vector<float> block_; bool waiting_ = false;
  std::atomic<bool> stop_{false}; std::thread thread_;
};

// ---------------------------------------------------------------- encoding the pictures

class Video {
 public:
  // `data` is one picture as MP4 stores it, a length before every unit
  using Sink = std::function<void(mp4::Bytes data, bool key, int64_t number, const mp4::Bytes& sps, const mp4::Bytes& pps)>;
  ~Video() { if (session_) { VTCompressionSessionInvalidate(session_); CFRelease(session_); } }
  bool Open(int width, int height, int fps, long long bits, Sink sink) {
    fps_ = fps; sink_ = std::move(sink);
    if (VTCompressionSessionCreate(nullptr, width, height, kCMVideoCodecType_H264, nullptr, nullptr, nullptr, nullptr, nullptr, &session_)) return false;
    const auto set = [&](CFStringRef name, id value) { VTSessionSetProperty(session_, name, (__bridge CFTypeRef)value); };
    set(kVTCompressionPropertyKey_RealTime, @YES); set(kVTCompressionPropertyKey_ProfileLevel, (__bridge id)kVTProfileLevel_H264_High_AutoLevel); set(kVTCompressionPropertyKey_AllowFrameReordering, @NO);
    set(kVTCompressionPropertyKey_AverageBitRate, @(bits)); set(kVTCompressionPropertyKey_DataRateLimits, @[@(bits / 8 * 2), @1]); set(kVTCompressionPropertyKey_ExpectedFrameRate, @(fps));
    set(kVTCompressionPropertyKey_MaxKeyFrameInterval, @(fps)); set(kVTCompressionPropertyKey_MaxKeyFrameIntervalDuration, @1);     // clips can start at any second
    set(kVTCompressionPropertyKey_ColorPrimaries, (__bridge id)kCVImageBufferColorPrimaries_ITU_R_709_2); set(kVTCompressionPropertyKey_TransferFunction, (__bridge id)kCVImageBufferTransferFunction_ITU_R_709_2); set(kVTCompressionPropertyKey_YCbCrMatrix, (__bridge id)kCVImageBufferYCbCrMatrix_ITU_R_709_2);
    if (VTCompressionSessionPrepareToEncodeFrames(session_)) return false;
    CFTypeRef chip = nullptr; if (!VTSessionCopyProperty(session_, kVTCompressionPropertyKey_UsingHardwareAcceleratedVideoEncoder, nullptr, &chip) && chip) { hardware = CFEqual(chip, kCFBooleanTrue); CFRelease(chip); }
    return true;
  }
  bool Busy() const { return under_ > 8; }
  bool Encode(CVPixelBufferRef picture, int64_t number) {
    under_++;
    const OSStatus result = VTCompressionSessionEncodeFrameWithOutputHandler(session_, picture, CMTimeMake(number, fps_), CMTimeMake(1, fps_), nullptr, nullptr, ^(OSStatus status, VTEncodeInfoFlags, CMSampleBufferRef sample) {
      if (!status && sample) this->Made(sample, number);
      this->under_--;
    });
    if (result) under_--;
    return !result;
  }
  void Finish() { VTCompressionSessionCompleteFrames(session_, kCMTimeInvalid); }
  bool hardware = false;

 private:
  void Made(CMSampleBufferRef sample, int64_t number) {
    NSArray* notes = (__bridge NSArray*)CMSampleBufferGetSampleAttachmentsArray(sample, NO);
    const bool key = ![notes.firstObject[(__bridge id)kCMSampleAttachmentKey_NotSync] boolValue];
    if (key) {
      CMFormatDescriptionRef format = CMSampleBufferGetFormatDescription(sample); const uint8_t* bytes = nullptr; size_t size = 0;
      if (!CMVideoFormatDescriptionGetH264ParameterSetAtIndex(format, 0, &bytes, &size, nullptr, nullptr)) sps_.assign(bytes, bytes + size);
      if (!CMVideoFormatDescriptionGetH264ParameterSetAtIndex(format, 1, &bytes, &size, nullptr, nullptr)) pps_.assign(bytes, bytes + size);
    }
    CMBlockBufferRef block = CMSampleBufferGetDataBuffer(sample); if (!block) return;
    mp4::Bytes data(CMBlockBufferGetDataLength(block)); if (data.empty() || CMBlockBufferCopyDataBytes(block, 0, data.size(), data.data())) return;
    sink_(std::move(data), key, number, sps_, pps_);
  }
  VTCompressionSessionRef session_ = nullptr; int fps_ = 60; Sink sink_; mp4::Bytes sps_, pps_; std::atomic<int> under_{0};
};
}  // namespace

// ---------------------------------------------------------------- writing a recording

struct Engine::Recorder {
  Engine& engine; std::string path; double start, frame; std::vector<mp4::TrackInfo> tracks;
  std::mutex lock; std::condition_variable wake; std::deque<PacketPtr> queue;
  double end = 1e18; bool cut = false;       // cut: nothing more is coming
  std::atomic<bool> ok{true}, finished{false}; std::atomic<double> seconds{0};
  double key = 0;
  std::thread thread;

  Recorder(Engine& e, std::string p, Clip&& clip) : engine(e), path(std::move(p)), start(clip.start), frame(clip.frame), tracks(std::move(clip.tracks)), queue(clip.packets.begin(), clip.packets.end()), key(clip.key) { thread = std::thread([this] { Run(); }); }
  void Add(const PacketPtr& packet) { { std::lock_guard hold(lock); queue.push_back(packet); } wake.notify_one(); }

  static void Write(mp4::Writer& writer, const Packet& p, double key) {
    const double scale = p.video ? mp4::kVideoScale : kAudioRate;
    const int64_t shift = std::llround((mp4::kLead - key) * scale);
    if (p.dts + shift >= 0) writer.add(p.video ? 0 : 1, p.data.data(), p.data.size(), p.dts + shift, p.pts + shift, p.key);
  }

  void Run() {
    mp4::Writer writer; bool good = writer.open(path, tracks);
    double video = 0, sound = tracks.size() > 1 ? 0 : 1e18; std::chrono::steady_clock::time_point deadline{};
    for (;;) {
      std::deque<PacketPtr> now; double until;
      {
        std::unique_lock hold(lock);
        wake.wait_for(hold, std::chrono::milliseconds(100), [&] { return !queue.empty() || cut; });
        now.swap(queue); until = end;
        if (now.empty() && cut) break;
      }
      for (const PacketPtr& p : now) {
        const double at = p->seconds(); (p->video ? video : sound) = at;
        if (at >= until) continue;
        if (good) { Write(writer, *p, key); good = writer.ok(); }
        if (p->video) seconds = at - start + frame;
      }
      if (!good) break;
      if (until < 1e17) {      // stopping: wait for what is still on its way through the encoders
        if (video >= until && sound >= until) break;
        if (deadline.time_since_epoch().count() == 0) deadline = std::chrono::steady_clock::now() + std::chrono::milliseconds(1500);
        else if (std::chrono::steady_clock::now() > deadline) break;
      }
    }
    if (!writer.finish(start - key + mp4::kLead, frame)) good = false;
    if (seconds <= 0) { good = false; unlink(path.c_str()); }      // stopped before the first picture
    ok = good; finished = true;
  }
};

// ---------------------------------------------------------------- control

Engine::Engine(Saved saved) : saved_(std::move(saved)) { thread_ = std::thread([this] { Run(); }); }
Engine::~Engine() {
  quit_ = true; wake_.notify_all(); if (thread_.joinable()) thread_.join();
  for (std::thread& t : savers_) t.join();
}

void Engine::Configure(const EngineConfig& config) {
  { std::lock_guard hold(lock_); if (config == config_) return; config_ = config; changed_ = true; }
  wake_.notify_all();
}
void Engine::SetReplay(bool on) { { std::lock_guard hold(lock_); replay_ = on; } wake_.notify_all(); }

void Engine::StartRecording(const std::string& path) {
  { std::lock_guard hold(lock_); if (wantRecording_) return; recordPath_ = path; recordFrom_ = status_.state == EngineState::Running ? Clock() : -1; recordTo_ = 1e18; wantRecording_ = true; }
  wake_.notify_all();
}
void Engine::StopRecording() { std::lock_guard hold(lock_); if (wantRecording_ && recordTo_ > 1e17) recordTo_ = Clock(); }

EngineStatus Engine::Status() {
  std::lock_guard hold(lock_);
  EngineStatus s = status_;
  s.memory = memory_; s.buffered = video_.empty() ? 0 : video_.back()->seconds() - video_.front()->seconds() + frame_;
  s.recording = wantRecording_; s.recorded = recorder_ ? std::max(0., recorder_->seconds.load()) : 0;
  return s;
}
double Engine::Clock() const { return static_cast<double>(Now() - epoch_) / kSecond; }
void Engine::Say(EngineState state, const std::string& problem) { std::lock_guard hold(lock_); status_.state = state; status_.problem = problem; }

// ---------------------------------------------------------------- the buffer

void Engine::Push(PacketPtr packet) {
  std::lock_guard hold(lock_);
  if (recorder_) recorder_->Add(packet);
  memory_ += packet->data.size();
  (packet->video ? video_ : sound_).push_back(std::move(packet));
  if (video_.empty()) { while (sound_.size() > 200) { memory_ -= sound_.front()->data.size(); sound_.pop_front(); } return; }
  // Keep one second more than asked for, since clips begin at a key picture. Drop whole groups of pictures.
  const double oldest = video_.back()->seconds() - (replay_ ? bufferSeconds_.load() + 1 : 2);
  for (;;) {
    size_t next = 1; while (next < video_.size() && !video_[next]->key) next++;
    if (next >= video_.size() || video_[next]->seconds() > oldest) break;
    for (; next; next--) { memory_ -= video_.front()->data.size(); video_.pop_front(); }
  }
  while (!sound_.empty() && sound_.front()->seconds() + .03 < video_.front()->seconds()) { memory_ -= sound_.front()->data.size(); sound_.pop_front(); }
}

// Everything needed to play from `from` to `to`, in playing order. The pictures themselves are shared, not copied.
Engine::Clip Engine::Cut(double from, double to, const std::vector<mp4::TrackInfo>& tracks) {
  Clip clip; clip.tracks = tracks; clip.frame = frame_;
  size_t first = SIZE_MAX;
  for (size_t i = 0; i < video_.size(); i++) if (video_[i]->key && (first == SIZE_MAX || video_[i]->seconds() <= from)) first = i;
  if (first == SIZE_MAX || tracks.empty()) return clip;
  clip.key = video_[first]->seconds(); clip.start = std::max(from, clip.key);
  size_t s = 0; while (s < sound_.size() && sound_[s]->seconds() + double(kAudioFrame) / kAudioRate <= clip.key) s++;
  for (size_t v = first; v < video_.size() || s < sound_.size();) {
    const bool picture = s >= sound_.size() || (v < video_.size() && video_[v]->seconds() <= sound_[s]->seconds());
    const PacketPtr& p = picture ? video_[v++] : sound_[s++];
    if (p->seconds() < to && (p->video || tracks.size() > 1)) clip.packets.push_back(p);
  }
  return clip;
}

void Engine::SaveReplay(int seconds, const std::string& path) {
  const double to = Clock(); const long long session = epoch_;
  std::lock_guard hold(lock_);
  if (savers_.size() > 8) { std::vector<std::thread> old; old.swap(savers_); std::thread([old = std::move(old)]() mutable { for (auto& t : old) t.join(); }).detach(); }
  savers_.emplace_back([this, seconds, path, to, session] {
    std::this_thread::sleep_for(std::chrono::milliseconds(350));      // the last moments are still on their way through the encoders
    Clip clip;
    { std::lock_guard inner(lock_); if (session == epoch_ && !tracks_.empty()) clip = Cut(to - seconds, to, tracks_); }
    if (clip.packets.empty()) { saved_(false, false, "", 0); return; }
    mp4::Writer writer; bool ok = writer.open(path, clip.tracks); double end = clip.start;
    for (const PacketPtr& p : clip.packets) { if (!ok) break; Recorder::Write(writer, *p, clip.key); if (p->video) end = p->seconds() + clip.frame; ok = writer.ok(); }
    ok = ok && writer.finish(clip.start - clip.key + mp4::kLead, clip.frame);
    if (!ok) unlink(path.c_str());
    saved_(false, ok, path, end - clip.start);
  });
}

void Engine::FinishRecorder() {
  std::unique_ptr<Recorder> done;
  { std::lock_guard hold(lock_); if (!recorder_) return; { std::lock_guard inner(recorder_->lock); recorder_->cut = true; } done = std::move(recorder_); wantRecording_ = false; }
  done->wake.notify_all(); done->thread.join();
  saved_(true, done->ok, done->path, done->seconds);
}

// ---------------------------------------------------------------- capturing

uint32_t Engine::FindWindow(const std::string& source, std::string* app) {
  const size_t colon = source.find(':', 7); if (colon == std::string::npos) return 0;
  const auto known = static_cast<uint32_t>(strtoul(source.c_str() + 7, nullptr, 10)); NSString* program = @(source.c_str() + colon + 1);
  if (app) *app = source.substr(colon + 1);
  uint32_t found = 0;                                       // it may have been opened again since
  for (NSDictionary* w in CFBridgingRelease(CGWindowListCopyWindowInfo(kCGWindowListOptionAll | kCGWindowListExcludeDesktopElements, kCGNullWindowID)))
    if ([w[(id)kCGWindowOwnerName] isEqual:program] && [w[(id)kCGWindowLayer] intValue] == 0) {
      const uint32_t number = [w[(id)kCGWindowNumber] unsignedIntValue]; if (number == known) return known;
      if (!found && [w[(id)kCGWindowIsOnscreen] boolValue] && [w[(id)kCGWindowName] length]) found = number;
    }
  return found;
}

void Engine::Run() {
  pthread_set_qos_class_self_np(QOS_CLASS_USER_INTERACTIVE, 0);
  while (!quit_) @autoreleasepool {
    { std::unique_lock hold(lock_); if (!Wanted()) { status_ = {}; wake_.wait(hold, [&] { return quit_ || Wanted(); }); } changed_ = false; }
    if (quit_) break;
    const bool fine = Session();
    FinishRecorder();
    std::unique_lock hold(lock_);
    video_.clear(); sound_.clear(); memory_ = 0; tracks_.clear(); epoch_ = 0;
    const bool stuck = wantRecording_ && (!fine || recordTo_ < 1e17);     // it never began
    if (stuck) { wantRecording_ = false; hold.unlock(); saved_(true, false, "", 0); hold.lock(); }
    if (!fine) wake_.wait_for(hold, std::chrono::seconds(2), [&] { return quit_ || changed_ || !Wanted(); });
  }
}

// Captures until something changes. False: it could not start or broke, try again in a moment.
bool Engine::Session() {
  EngineConfig config; { std::lock_guard hold(lock_); config = config_; }
  if (!CGPreflightScreenCaptureAccess()) { Say(EngineState::Failed, "permission"); return false; }
  const bool one = config.source.rfind("window:", 0) == 0; const uint32_t wanted = one ? FindWindow(config.source) : 0;
  if (one && !wanted) { Say(EngineState::Waiting); return false; }
  if (Status().state != EngineState::Failed) Say(EngineState::Starting);

  dispatch_semaphore_t listed = dispatch_semaphore_create(0); __block SCShareableContent* all = nil;
  [SCShareableContent getShareableContentExcludingDesktopWindows:NO onScreenWindowsOnly:NO completionHandler:^(SCShareableContent* found, NSError*) { all = found; dispatch_semaphore_signal(listed); }];
  if (dispatch_semaphore_wait(listed, dispatch_time(DISPATCH_TIME_NOW, 8 * NSEC_PER_SEC)) || !all) { Say(EngineState::Failed, "permission"); return false; }

  SCContentFilter* filter = nil; double width = 0, height = 0;     // in the screen's own pixels
  if (one) {
    for (SCWindow* w in all.windows) if (w.windowID == wanted) {
      if (!w.onScreen) { Say(EngineState::Waiting); return false; }
      double scale = 1; for (NSScreen* s in NSScreen.screens) scale = std::max(scale, static_cast<double>(s.backingScaleFactor));
      filter = [[SCContentFilter alloc] initWithDesktopIndependentWindow:w]; width = w.frame.size.width * scale; height = w.frame.size.height * scale;
    }
    if (!filter) { Say(EngineState::Waiting); return false; }
  } else {
    const auto named = static_cast<CGDirectDisplayID>(strtoul(config.source.size() > 7 ? config.source.c_str() + 7 : "0", nullptr, 10)); SCDisplay* display = nil;
    for (SCDisplay* d in all.displays) if (d.displayID == (named ? named : CGMainDisplayID())) display = d;
    if (!display) display = all.displays.firstObject;
    if (!display) { Say(EngineState::Failed, "no picture"); return false; }
    NSMutableArray* without = [NSMutableArray new]; for (SCWindow* w in all.windows) if (w.windowID == leaveOut_) [without addObject:w];
    filter = [[SCContentFilter alloc] initWithDisplay:display excludingWindows:without];
    width = display.width; height = display.height;
    if (CGDisplayModeRef mode = CGDisplayCopyDisplayMode(display.displayID)) { width = CGDisplayModeGetPixelWidth(mode); height = CGDisplayModeGetPixelHeight(mode); CGDisplayModeRelease(mode); }
  }
  double scale = config.height ? std::min(1., config.height / std::min(width, height)) : 1.;      // the short side, so upright screens work too
  scale = std::min({scale, 4096. / std::max(width, height), 1.});                                 // the most H.264 encoders take
  const int w = std::max(128, static_cast<int>(width * scale / 2 + .25) * 2), h = std::max(128, static_cast<int>(height * scale / 2 + .25) * 2), fps = config.fps;

  SCStreamConfiguration* setup = [SCStreamConfiguration new];
  setup.width = static_cast<size_t>(w); setup.height = static_cast<size_t>(h); setup.minimumFrameInterval = CMTimeMake(1, fps); setup.showsCursor = config.cursor; setup.scalesToFit = YES; setup.queueDepth = 8;
  setup.pixelFormat = kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange; setup.colorMatrix = kCGDisplayStreamYCbCrMatrix_ITU_R_709_2; setup.colorSpaceName = kCGColorSpaceITUR_709;
  setup.capturesAudio = YES; setup.sampleRate = kAudioRate; setup.channelCount = 2; setup.excludesCurrentProcessAudio = YES;

  const auto system = std::make_shared<Source>();
  Screen* screen = [[Screen alloc] initWith:filter setup:setup sound:system];
  if (NSError* error = [screen start]) { Say(EngineState::Failed, error.code == SCStreamErrorUserDeclined ? "permission" : "capture " + std::to_string(error.code)); return false; }
  CVPixelBufferRef picture = nullptr;
  for (int i = 0; i < 300 && !picture && !screen.ended && !quit_; i++) { picture = [screen latest]; if (!picture) usleep(10000); }
  if (!picture) { [screen stop]; Say(EngineState::Failed, "no picture"); return false; }

  const long long epoch = Now(); epoch_ = epoch; screen.epoch = epoch;
  std::unique_ptr<Audio> audio = std::make_unique<Audio>(levels, config.mic, system, epoch, [this](PacketPtr p) { Push(std::move(p)); });
  const bool sound = audio->Working(); const long long ticks = mp4::kVideoScale / fps;
  std::atomic<long long> lastMade{Now()};
  Video encoder;
  const bool opened = encoder.Open(w, h, fps, std::max(1500000LL, static_cast<long long>(static_cast<double>(w) * h * fps * kQuality[std::clamp(config.quality, 0, 3)])), [&](mp4::Bytes data, bool key, int64_t number, const mp4::Bytes& sps, const mp4::Bytes& pps) {
    auto packet = std::make_shared<Packet>(); packet->data = std::move(data); packet->key = key; packet->pts = packet->dts = number * ticks; lastMade = Now();
    {
      std::lock_guard hold(lock_);
      if (tracks_.empty()) {
        if (!key || sps.empty()) return;
        tracks_.push_back({true, mp4::kVideoScale, mp4::avcEntry(w, h, sps, pps), w, h});
        if (sound) tracks_.push_back({false, kAudioRate, mp4::aacEntry(kAudioRate, 2, {0x11, 0x90}, kAudioBits), 0, 0});     // AAC-LC, 48 kHz, stereo
        frame_ = 1. / fps;
      }
    }
    Push(std::move(packet));
  });
  if (!opened) { CVPixelBufferRelease(picture); audio.reset(); [screen stop]; Say(EngineState::Failed, "encoder"); return false; }
  {
    std::lock_guard hold(lock_);
    status_ = {}; status_.state = EngineState::Running; status_.encoder = encoder.hardware ? "Apple" : "Processor"; status_.hardware = encoder.hardware; status_.width = w; status_.height = h; status_.fps = fps;
    if (!sound) status_.problem = "no sound";
    if (wantRecording_ && recordFrom_ < 0) recordFrom_ = 0;
  }

  bool fine = true; long long number = 0, dropped = 0, nextLook = 0;
  for (;;) @autoreleasepool {
    bool finish = false;
    {
      std::lock_guard hold(lock_);
      if (!Wanted()) break;
      if (changed_ && !wantRecording_) break;                       // new settings wait for the recording to end
      if (wantRecording_ && !recorder_ && !tracks_.empty()) {
        Clip clip = Cut(std::max(0., recordFrom_), 1e18, tracks_);
        if (!clip.packets.empty()) recorder_ = std::make_unique<Recorder>(*this, recordPath_, std::move(clip));
      }
      if (recorder_) {
        if (recordTo_ < 1e17) { std::lock_guard inner(recorder_->lock); recorder_->end = recordTo_; }
        finish = recorder_->finished;                               // it stops by itself, also when the disk is full
      }
    }
    if (finish) { FinishRecorder(); continue; }
    if (Now() > nextLook) { nextLook = Now() + kSecond; if (one && FindWindow(config.source) != wanted) { fine = false; break; } }
    if (screen.ended) { fine = false; break; }

    const long long due = epoch + number * kSecond / fps, left = due - Now();
    if (left > 0) std::this_thread::sleep_for(std::chrono::nanoseconds(left));
    if (CVPixelBufferRef newer = [screen latest]) { CVPixelBufferRelease(picture); picture = newer; }
    if (encoder.Busy() || !encoder.Encode(picture, number)) dropped++;
    if (Now() - lastMade > 5 * kSecond) { fine = false; Say(EngineState::Failed, "encoder"); break; }
    // Too slow to keep up: skip pictures, but keep the clock right.
    const long long now = static_cast<long long>(static_cast<double>(Now() - epoch) * fps / kSecond);
    number++;
    if (now > number + 1) { dropped += now - number; number = now; }
    if (number % 8 == 0) { std::lock_guard hold(lock_); status_.pictures = number; status_.dropped = dropped; }
  }
  encoder.Finish(); CVPixelBufferRelease(picture);
  audio.reset(); [screen stop];
  FinishRecorder();
  return fine;
}
