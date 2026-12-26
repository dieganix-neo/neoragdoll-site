#pragma once
#include <mfapi.h>
#include <mftransform.h>
#include <functional>
#include <thread>
#include "common.h"

struct AudioDevice { wstring id, name; };
std::vector<AudioDevice> Microphones();

// Records what the PC plays and the microphone, mixes them and encodes the result as AAC.
// Both follow the same clock as the pictures, so silence, a missing device or a swapped headset never shifts the sound.
class Audio {
 public:
  // Live settings, changed from the window while running
  struct Levels { std::atomic<bool> system{true}, mic{false}; std::atomic<float> systemVolume{1}, micVolume{1}, systemPeak{0}, micPeak{0}; std::atomic<bool> micBlocked{false}; };
  using Sink = std::function<void(PacketPtr)>;
  Audio(Levels& levels, const wstring& mic, long long epoch, Sink sink);
  ~Audio();
  bool Working() const { return working_; }      // false when this Windows has no AAC encoder
  static constexpr int kBitrate = 192000;
 private:
  struct Source;
  void Run();
  bool OpenEncoder();
  void Encode(const short* samples);
  Levels& levels_; wstring mic_; long long epoch_; Sink sink_;
  ComPtr<IMFTransform> encoder_;
  int64_t fed_ = 0, made_ = 0;
  std::atomic<bool> stop_{false}; bool working_ = false;
  std::thread thread_;
};
