// Checks src/mp4.h without Windows: packs an H.264 + AAC stream into an MP4, cuts it off, trims it.
//   test/mp4_test.sh      (needs g++ and ffmpeg)
#include "../src/mp4.h"
#include <iostream>
using namespace mp4;

static Bytes load(const char* path) { File f; f.open(path, false); Bytes b(static_cast<size_t>(f.size())); f.read(0, b.data(), b.size()); return b; }

int main(int argc, char** argv) {
  const std::string mode = argv[1];
  if (mode == "info") { Reader r; const bool ok = r.open(std::string(argv[2]), false); std::cout << ok << " " << r.info.seconds << " " << r.info.width << "x" << r.info.height << " " << r.unfinished << "\n"; return !ok; }
  if (mode == "trim") return !trim(std::string(argv[2]), std::string(argv[3]), atof(argv[4]), atof(argv[5]));
  // pack video.h264 audio.aac out.mp4 fps start [cut]
  const Bytes h264 = load(argv[2]), adts = load(argv[3]); const int fps = atoi(argv[5]); const double start = atof(argv[6]);
  std::vector<Bytes> pictures; std::vector<bool> keys; Bytes sps, pps;
  // One picture per access unit delimiter
  size_t from = 0; std::vector<size_t> at;
  for (size_t i = 0; i + 5 < h264.size(); i++) if (!h264[i] && !h264[i + 1] && !h264[i + 2] && h264[i + 3] == 1 && (h264[i + 4] & 31) == 9) at.push_back(i);
  for (size_t i = 0; i < at.size(); i++) { from = at[i]; const size_t to = i + 1 < at.size() ? at[i + 1] : h264.size(); Bytes s; keys.push_back(toSample(&h264[from], to - from, s, sps, pps)); pictures.push_back(s); }
  std::vector<Bytes> sound;
  for (size_t i = 0; i + 7 < adts.size();) { const size_t n = (adts[i + 3] & 3) << 11 | adts[i + 4] << 3 | adts[i + 5] >> 5; sound.emplace_back(adts.begin() + i + 7, adts.begin() + i + n); i += n; }
  Reader size; Writer w;
  if (!w.open(std::string(argv[4]), {{true, kVideoScale, avcEntry(320, 240, sps, pps), 320, 240}, {false, 48000, aacEntry(48000, 2, {0x11, 0x90}, 128000)}})) return 1;
  size_t a = 0;
  for (size_t i = 0; i < pictures.size(); i++) {
    const int64_t t = static_cast<int64_t>((kLead + double(i) / fps) * kVideoScale + .5);
    w.add(0, pictures[i].data(), pictures[i].size(), t, t, keys[i]);
    for (; a < sound.size() && a * 1024 / 48000. < double(i + 1) / fps; a++) { const int64_t s = static_cast<int64_t>(kLead * 48000) + a * 1024; w.add(1, sound[a].data(), sound[a].size(), s, s, true); }
  }
  if (argc > 7) _Exit(0);      // a crash
  return !w.finish(kLead + start, 1. / fps);
}
