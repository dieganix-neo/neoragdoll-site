#pragma once
// The sound when a countdown ends: a small rising chime, three times, as a WAV file in memory.
#include <cmath>
#include <cstdint>
#include <cstring>
#include <vector>

inline std::vector<uint8_t> Chime(int repeats = 3) {
  constexpr int rate = 44100;
  constexpr double kPi = 3.14159265358979, notes[] = {659.26, 783.99, 987.77, 1318.51};   // E5 G5 B5 E6
  constexpr double step = .11, ring = .55, every = 1.05;   // seconds
  const int count = static_cast<int>(((repeats - 1) * every + step * 3 + ring) * rate);
  std::vector<double> mix(count, 0.0);
  for (int r = 0; r < repeats; r++) for (int n = 0; n < 4; n++) {
    const int from = static_cast<int>((r * every + n * step) * rate);
    for (int i = 0; i < static_cast<int>(ring * rate) && from + i < count; i++) {
      const double t = static_cast<double>(i) / rate, phase = 2 * kPi * notes[n] * t;
      const double fade = std::fmin(1.0, t / .004) * std::exp(-t * 8) * std::fmin(1.0, (ring - t) / .02);
      mix[from + i] += fade * (std::sin(phase) + .3 * std::sin(phase * 3) + .1 * std::sin(phase * 5));   // a soft square wave
    }
  }
  double peak = 0;
  for (double v : mix) peak = std::fmax(peak, std::fabs(v));

  const uint32_t bytes = static_cast<uint32_t>(count) * 2;
  std::vector<uint8_t> wav(44 + bytes);
  const auto put = [&](size_t at, uint32_t v, int size) { for (int i = 0; i < size; i++) wav[at + i] = static_cast<uint8_t>(v >> (8 * i)); };
  std::memcpy(&wav[0], "RIFF", 4); put(4, 36 + bytes, 4); std::memcpy(&wav[8], "WAVEfmt ", 8);
  put(16, 16, 4); put(20, 1, 2); put(22, 1, 2); put(24, rate, 4); put(28, rate * 2, 4); put(32, 2, 2); put(34, 16, 2);
  std::memcpy(&wav[36], "data", 4); put(40, bytes, 4);
  for (int i = 0; i < count; i++) put(44 + static_cast<size_t>(i) * 2, static_cast<uint32_t>(static_cast<int>(mix[i] / peak * .6 * 32767)), 2);
  return wav;
}
