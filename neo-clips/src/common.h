// Shared bits of the native half.
#pragma once
#define NOMINMAX
#include <windows.h>
#include <wrl/client.h>
#include <atomic>
#include <cstdint>
#include <memory>
#include <mutex>
#include <string>
#include <vector>
#include "mp4.h"

using Microsoft::WRL::ComPtr;
using std::wstring;

// The clock everything is timed with, in units of 100 ns. Sound devices stamp their data with the same one.
inline long long Now() {
  static const long long frequency = [] { LARGE_INTEGER f; QueryPerformanceFrequency(&f); return f.QuadPart; }();
  LARGE_INTEGER t; QueryPerformanceCounter(&t);
  return t.QuadPart / frequency * 10000000 + t.QuadPart % frequency * 10000000 / frequency;
}

constexpr uint32_t kAudioRate = 48000, kAudioFrame = 1024;

// One encoded picture, or 1024 samples of encoded sound. Times count from the start of the session.
struct Packet {
  mp4::Bytes data;
  int64_t dts = 0, pts = 0;       // pictures in mp4::kVideoScale, sound in kAudioRate
  bool video = true, key = true;
  double seconds() const { return static_cast<double>(pts) / (video ? mp4::kVideoScale : kAudioRate); }
};
using PacketPtr = std::shared_ptr<const Packet>;
