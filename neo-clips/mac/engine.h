// Captures the screen and the sound (ScreenCaptureKit), encodes them once (VideoToolbox and AudioToolbox, on the
// Mac's own video chip) and keeps the last minutes in memory. The Mac's version of src/engine.cpp, video.cpp and audio.cpp.
#pragma once
#import <Foundation/Foundation.h>
#include <atomic>
#include <condition_variable>
#include <deque>
#include <functional>
#include <memory>
#include <mutex>
#include <string>
#include <thread>
#include <utility>
#include <vector>
#include "../src/mp4.h"

constexpr uint32_t kAudioRate = 48000, kAudioFrame = 1024;

// One encoded picture, or 1024 samples of encoded sound. Times count from the start of the session.
struct Packet {
  mp4::Bytes data;
  int64_t dts = 0, pts = 0;       // pictures in mp4::kVideoScale, sound in kAudioRate
  bool video = true, key = true;
  double seconds() const { return static_cast<double>(pts) / (video ? mp4::kVideoScale : kAudioRate); }
};
using PacketPtr = std::shared_ptr<const Packet>;

struct Levels { std::atomic<bool> system{true}, mic{false}; std::atomic<float> systemVolume{1}, micVolume{1}, systemPeak{0}, micPeak{0}; std::atomic<bool> micBlocked{false}; };

struct EngineConfig {
  std::string source;             // "screen:<display>" (empty: the main one) or "window:<id>:<app>"
  int fps = 60, height = 0, quality = 2;     // height 0 = as it is
  bool cursor = true;
  std::string mic;
  bool operator==(const EngineConfig&) const = default;
};
enum class EngineState { Off, Starting, Running, Waiting, Failed };
struct EngineStatus {
  EngineState state = EngineState::Off;
  std::string encoder, problem;
  bool hardware = false, recording = false;
  int width = 0, height = 0, fps = 0;
  double buffered = 0, recorded = 0;    // seconds
  uint64_t memory = 0;
  long long pictures = 0, dropped = 0;
};

class Engine {
 public:
  using Saved = std::function<void(bool recording, bool ok, const std::string& path, double seconds)>;   // from any thread
  explicit Engine(Saved saved);
  ~Engine();
  void Configure(const EngineConfig& config);
  void SetBuffer(int seconds) { bufferSeconds_ = seconds; }
  void SetReplay(bool on);
  void LeaveOut(uint32_t window) { leaveOut_ = window; }  // a window of our own that recordings don't show
  bool Replay() const { return replay_; }
  void SaveReplay(int seconds, const std::string& path);  // answers through Saved
  void StartRecording(const std::string& path);
  void StopRecording();
  bool Recording() const { return wantRecording_; }
  EngineStatus Status();
  Levels levels;

  static uint32_t FindWindow(const std::string& source, std::string* app = nullptr);   // for "window:" sources, 0 when it isn't open

 private:
  struct Recorder;
  struct Clip { std::vector<PacketPtr> packets; std::vector<mp4::TrackInfo> tracks; double key = 0, start = 0, frame = 1. / 60; };
  void Run();
  bool Session();
  void Push(PacketPtr packet);
  Clip Cut(double from, double to, const std::vector<mp4::TrackInfo>& tracks);          // with lock_ held
  void FinishRecorder();
  void Say(EngineState state, const std::string& problem = "");
  bool Wanted() const { return !quit_ && (replay_ || wantRecording_); }
  double Clock() const;

  Saved saved_;
  std::mutex lock_; std::condition_variable wake_;
  EngineConfig config_; bool changed_ = false;
  std::atomic<bool> quit_{false}, replay_{false}, wantRecording_{false};
  std::atomic<int> bufferSeconds_{120};
  std::atomic<uint32_t> leaveOut_{0};
  std::atomic<long long> epoch_{0};
  std::string recordPath_; double recordFrom_ = 0, recordTo_ = 0;
  std::deque<PacketPtr> video_, sound_; uint64_t memory_ = 0;                           // the buffer
  std::vector<mp4::TrackInfo> tracks_; double frame_ = 1. / 60;
  std::unique_ptr<Recorder> recorder_;
  EngineStatus status_;
  std::vector<std::thread> savers_;
  std::thread thread_;
};
