#pragma once
#include <condition_variable>
#include <deque>
#include <functional>
#include <thread>
#include "audio.h"
#include "video.h"

struct EngineConfig {
  wstring source;            // "screen:\\.\DISPLAY1" (empty name: the main one) or "window:<handle>:<program.exe>"
  int fps = 60, height = 0, quality = 2;     // height 0 = as it is
  bool cursor = true;
  wstring mic;
  bool operator==(const EngineConfig& o) const { return source == o.source && fps == o.fps && height == o.height && quality == o.quality && cursor == o.cursor && mic == o.mic; }
};

enum class EngineState { Off, Starting, Running, Waiting, Failed };

struct EngineStatus {
  EngineState state = EngineState::Off;
  wstring encoder, problem;
  bool hardware = false, recording = false;
  int width = 0, height = 0, fps = 0;
  double buffered = 0, recorded = 0;    // seconds
  uint64_t memory = 0;
  long long pictures = 0, dropped = 0;
};

// Keeps the last minutes of encoded video and sound in memory, and writes clips and recordings from it.
// Everything is encoded once: recording while the replay buffer runs costs only the disk.
class Engine {
 public:
  using Saved = std::function<void(bool recording, bool ok, const wstring& path, double seconds)>;
  explicit Engine(Saved saved);
  ~Engine();
  void Configure(const EngineConfig& config);
  void SetBuffer(int seconds) { bufferSeconds_ = seconds; }
  void SetReplay(bool on);
  bool Replay() const { return replay_; }
  void SaveReplay(int seconds, const wstring& path);      // answers through Saved
  void StartRecording(const wstring& path);
  void StopRecording();
  bool Recording() const { return wantRecording_; }
  EngineStatus Status();
  Audio::Levels levels;

  static HWND FindTarget(const wstring& source);          // for "window:" sources

 private:
  struct Recorder;
  struct Clip { std::vector<PacketPtr> packets; std::vector<mp4::TrackInfo> tracks; double key = 0, start = 0, frame = 1. / 60; };
  void Run();
  bool Session();
  void Push(PacketPtr packet);
  Clip Cut(double from, double to, const std::vector<mp4::TrackInfo>& tracks);   // with lock_ held
  void FinishRecorder();
  void Say(EngineState state, const wstring& problem = L"");
  bool Wanted() const { return !quit_ && (replay_ || wantRecording_); }
  double Clock() const { return static_cast<double>(Now() - epoch_) / 1e7; }

  Saved saved_;
  std::mutex lock_; std::condition_variable wake_;
  EngineConfig config_; bool changed_ = false, noHardware_ = false;
  std::atomic<bool> quit_{false}, replay_{false}, wantRecording_{false};
  std::atomic<int> bufferSeconds_{120};
  std::atomic<long long> epoch_{0};
  wstring recordPath_; double recordFrom_ = 0, recordTo_ = 0;
  // The buffer
  std::deque<PacketPtr> video_, sound_; uint64_t memory_ = 0;
  std::vector<mp4::TrackInfo> tracks_; double frame_ = 1. / 60;
  std::unique_ptr<Recorder> recorder_;
  EngineStatus status_;
  std::vector<std::thread> savers_;
  std::thread thread_;
};
