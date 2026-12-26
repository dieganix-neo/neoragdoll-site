// Reading and writing MP4 files. Plain C++, no Windows in here, so test/mp4_test.cpp can run it anywhere.
//
// A file is written in small self-contained pieces ("fragments"), so a recording that is cut off by a
// crash or a power cut still plays up to the last second. finish() then adds a normal index at the end
// and hides the pieces inside one big data box, which makes it an ordinary MP4 for every player.
#pragma once
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <algorithm>
#include <initializer_list>
#include <string>
#include <vector>
#ifdef _WIN32
#include <share.h>
#endif

namespace mp4 {

using Bytes = std::vector<uint8_t>;
constexpr uint32_t kVideoScale = 90000, kMovieScale = 90000;
constexpr double kLead = .05;      // seconds before the first picture on a file's own clock

// ---------------------------------------------------------------- bytes and boxes

struct Out {
  Bytes b;
  void u8(uint32_t v) { b.push_back(static_cast<uint8_t>(v)); }
  void u16(uint32_t v) { u8(v >> 8); u8(v); }
  void u24(uint32_t v) { u8(v >> 16); u16(v); }
  void u32(uint32_t v) { u16(v >> 16); u16(v); }
  void u64(uint64_t v) { u32(static_cast<uint32_t>(v >> 32)); u32(static_cast<uint32_t>(v)); }
  void tag(const char* t) { b.insert(b.end(), t, t + 4); }
  void raw(const Bytes& r) { b.insert(b.end(), r.begin(), r.end()); }
  void zero(size_t n) { b.insert(b.end(), n, 0); }
  size_t open(const char* t) { const size_t at = b.size(); u32(0); tag(t); return at; }
  size_t open(const char* t, uint32_t version, uint32_t flags) { const size_t at = open(t); u8(version); u24(flags); return at; }
  void patch(size_t at, uint32_t v) { for (int i = 0; i < 4; i++) b[at + i] = static_cast<uint8_t>(v >> (24 - 8 * i)); }
  void close(size_t at) { patch(at, static_cast<uint32_t>(b.size() - at)); }
};

inline uint32_t get32(const uint8_t* p) { return uint32_t(p[0]) << 24 | uint32_t(p[1]) << 16 | uint32_t(p[2]) << 8 | p[3]; }
inline uint64_t get64(const uint8_t* p) { return uint64_t(get32(p)) << 32 | get32(p + 4); }

// ---------------------------------------------------------------- H.264 as the encoder gives it

struct Nal { const uint8_t* data; size_t size; };

// Splits "00 00 01 <unit> 00 00 01 <unit>" into its units.
inline std::vector<Nal> splitNals(const uint8_t* p, size_t n) {
  std::vector<Nal> out;
  size_t start = SIZE_MAX, i = 0;
  while (i + 3 <= n) {
    if (p[i + 2] > 1) { i += 3; continue; }
    if (p[i] == 0 && p[i + 1] == 0 && p[i + 2] == 1) {
      if (start != SIZE_MAX) { size_t end = i; while (end > start && p[end - 1] == 0) end--; if (end > start) out.push_back({p + start, end - start}); }
      start = i + 3; i += 3;
    } else i++;
  }
  if (start != SIZE_MAX && start < n) { size_t end = n; while (end > start && p[end - 1] == 0) end--; if (end > start) out.push_back({p + start, end - start}); }
  return out;
}

// Turns one encoded picture into the form MP4 stores: a length before every unit. The two parameter
// sets go to sps and pps when they are present. Returns whether it is a key picture.
inline bool toSample(const uint8_t* p, size_t n, Bytes& sample, Bytes& sps, Bytes& pps) {
  bool key = false;
  sample.clear(); sample.reserve(n + 16);
  for (const Nal& u : splitNals(p, n)) {
    const int type = u.data[0] & 31;
    if (type == 7) { sps.assign(u.data, u.data + u.size); continue; }
    if (type == 8) { pps.assign(u.data, u.data + u.size); continue; }
    if (type == 9) continue;
    if (type == 5) key = true;
    for (int s = 24; s >= 0; s -= 8) sample.push_back(static_cast<uint8_t>(u.size >> s));
    sample.insert(sample.end(), u.data, u.data + u.size);
  }
  return key;
}

inline Bytes avcEntry(int width, int height, const Bytes& sps, const Bytes& pps) {
  Out o; const size_t e = o.open("avc1");
  o.zero(6); o.u16(1); o.zero(16);
  o.u16(width); o.u16(height); o.u32(0x480000); o.u32(0x480000); o.u32(0); o.u16(1); o.zero(32); o.u16(24); o.u16(0xffff);
  const size_t c = o.open("avcC");
  o.u8(1); o.u8(sps.size() > 3 ? sps[1] : 100); o.u8(sps.size() > 3 ? sps[2] : 0); o.u8(sps.size() > 3 ? sps[3] : 51); o.u8(0xff);
  o.u8(0xe1); o.u16(static_cast<uint32_t>(sps.size())); o.raw(sps); o.u8(1); o.u16(static_cast<uint32_t>(pps.size())); o.raw(pps);
  if (sps.size() > 3 && sps[1] >= 100) { o.u8(0xfd); o.u8(0xf8); o.u8(0xf8); o.u8(0); }   // 4:2:0, 8 bits
  o.close(c);
  const size_t k = o.open("colr"); o.tag("nclx"); o.u16(1); o.u16(1); o.u16(1); o.u8(0); o.close(k);   // BT.709
  o.close(e);
  return o.b;
}

inline Bytes aacEntry(int rate, int channels, const Bytes& config, int bitrate) {
  Out o; const size_t e = o.open("mp4a");
  o.zero(6); o.u16(1); o.zero(8); o.u16(channels); o.u16(16); o.zero(4); o.u32(static_cast<uint32_t>(rate) << 16);
  const size_t d = o.open("esds", 0, 0);
  const uint32_t n = static_cast<uint32_t>(config.size());
  o.u8(3); o.u8(23 + n); o.u16(0); o.u8(0);
  o.u8(4); o.u8(15 + n); o.u8(0x40); o.u8(0x15); o.u24(0); o.u32(bitrate); o.u32(bitrate);
  o.u8(5); o.u8(n); o.raw(config);
  o.u8(6); o.u8(1); o.u8(2);
  o.close(d); o.close(e);
  return o.b;
}

// ---------------------------------------------------------------- files

struct File {
  FILE* f = nullptr;
  File() = default;
  File(const File&) = delete;
  File& operator=(const File&) = delete;
  ~File() { close(); }
#ifdef _WIN32
  bool open(const std::wstring& path, bool write) {
    // Others may read while we write. "N": not passed on to programs we start.
    f = _wfsopen(path.c_str(), write ? L"wbN" : L"rbN", write ? _SH_DENYWR : _SH_DENYNO); return f != nullptr;
  }
  static int seek(FILE* f, int64_t at, int from) { return _fseeki64(f, at, from); }
  static int64_t tell(FILE* f) { return _ftelli64(f); }
#else
  bool open(const std::string& path, bool write) { f = fopen(path.c_str(), write ? "wb" : "rb"); return f != nullptr; }
  static int seek(FILE* f, int64_t at, int from) { return fseeko(f, at, from); }
  static int64_t tell(FILE* f) { return ftello(f); }
#endif
  bool close() { if (!f) return true; const bool ok = fclose(f) == 0; f = nullptr; return ok; }
  bool read(int64_t at, void* to, size_t n) { return seek(f, at, SEEK_SET) == 0 && fread(to, 1, n, f) == n; }
  int64_t size() { seek(f, 0, SEEK_END); return tell(f); }
};

// ---------------------------------------------------------------- writing

struct TrackInfo {
  bool video = true;
  uint32_t scale = kVideoScale;
  Bytes entry;             // avcEntry() or aacEntry(), or copied from another file
  int width = 0, height = 0;
};

class Writer {
 public:
  template <class Path> bool open(const Path& path, const std::vector<TrackInfo>& infos) {
    if (!file_.open(path, true)) return false;
    setvbuf(file_.f, nullptr, _IOFBF, 1 << 20);
    for (const TrackInfo& i : infos) { tracks_.emplace_back(); tracks_.back().info = i; }
    Out o; const size_t f = o.open("ftyp"); o.tag("isom"); o.u32(0x200); for (const char* b : {"isom", "iso6", "avc1", "mp41"}) o.tag(b); o.close(f);
    cover_ = o.b.size();
    const size_t s = o.open("free"); o.zero(8); o.close(s);     // becomes the header of the big data box
    o.raw(index(true));
    put(o.b);
    return ok_;
  }

  // Times are in the track's own scale. dts must rise; pts is when the picture is shown.
  void add(size_t track, const uint8_t* data, size_t size, int64_t dts, int64_t pts, bool key) {
    Track& t = tracks_[track];
    if (t.info.video && key && !t.waiting.empty() && dts - t.waiting.front().dts >= t.info.scale) flush(dts);
    Sample s{dts, static_cast<int32_t>(pts - dts), static_cast<uint32_t>(size), key};
    t.waiting.push_back(s);
    t.data.insert(t.data.end(), data, data + size);
    if (t.data.size() > (64u << 20)) flush(-1);
  }

  // Everything shown before `start` (seconds, on the same clock as the timestamps) is skipped by players.
  // It still has to be in the file, because a video can only be decoded from a key picture.
  bool finish(double start, double lastFrame = 1.0 / 60) {
    lastFrame_ = lastFrame; start_ = start;
    flush(-1);
    if (tracks_.empty() || tracks_[0].all.empty()) ok_ = false;
    const uint64_t end = at_;
    put(index(false));
    Out h; h.u32(1); h.tag("mdat"); h.u64(end - cover_);
    if (fflush(file_.f) || File::seek(file_.f, static_cast<int64_t>(cover_), SEEK_SET) || fwrite(h.b.data(), 1, 16, file_.f) != 16) ok_ = false;
    if (!file_.close()) ok_ = false;
    return ok_;
  }
  bool ok() const { return ok_; }          // false once the disk is full or gone
  uint64_t bytes() const { return at_; }

 private:
  struct Sample { int64_t dts; int32_t offset; uint32_t size; bool key; };
  struct Chunk { uint64_t at; uint32_t count; };
  struct Track { TrackInfo info; std::vector<Sample> waiting, all; Bytes data; std::vector<Chunk> chunks; };

  void put(const Bytes& b) { if (ok_ && fwrite(b.data(), 1, b.size(), file_.f) != b.size()) ok_ = false; at_ += b.size(); }

  int64_t lastDuration(const Track& t) const { return t.info.video ? std::max<int64_t>(1, static_cast<int64_t>(lastFrame_ * t.info.scale + .5)) : 1024; }

  // `next` is when the following video picture is decoded, so the last one here gets the right length.
  void flush(int64_t next) {
    Out o; const size_t moof = o.open("moof");
    const size_t mfhd = o.open("mfhd", 0, 0); o.u32(++sequence_); o.close(mfhd);
    std::vector<size_t> offsets(tracks_.size());
    bool any = false;
    for (size_t i = 0; i < tracks_.size(); i++) {
      Track& t = tracks_[i]; if (t.waiting.empty()) continue;
      any = true;
      const size_t traf = o.open("traf");
      const size_t tfhd = o.open("tfhd", 0, 0x020000); o.u32(static_cast<uint32_t>(i + 1)); o.close(tfhd);
      const size_t tfdt = o.open("tfdt", 1, 0); o.u64(static_cast<uint64_t>(t.waiting[0].dts)); o.close(tfdt);
      const size_t trun = o.open("trun", 1, 0xf01); o.u32(static_cast<uint32_t>(t.waiting.size())); offsets[i] = o.b.size(); o.u32(0);
      for (size_t k = 0; k < t.waiting.size(); k++) {
        const Sample& s = t.waiting[k];
        const int64_t after = k + 1 < t.waiting.size() ? t.waiting[k + 1].dts : t.info.video && next >= 0 ? next : s.dts + lastDuration(t);
        o.u32(static_cast<uint32_t>(after - s.dts)); o.u32(s.size); o.u32(s.key ? 0x02000000 : 0x01010000); o.u32(static_cast<uint32_t>(s.offset));
      }
      o.close(trun); o.close(traf);
    }
    if (!any) return;
    o.close(moof);
    uint64_t total = 8; for (Track& t : tracks_) total += t.data.size();
    uint64_t at = o.b.size() + 8;
    for (size_t i = 0; i < tracks_.size(); i++) {
      Track& t = tracks_[i]; if (t.waiting.empty()) continue;
      o.patch(offsets[i], static_cast<uint32_t>(at));
      t.chunks.push_back({at_ + at, static_cast<uint32_t>(t.waiting.size())});
      at += t.data.size();
      t.all.insert(t.all.end(), t.waiting.begin(), t.waiting.end()); t.waiting.clear();
    }
    o.u32(static_cast<uint32_t>(total)); o.tag("mdat");
    put(o.b);
    for (Track& t : tracks_) { put(t.data); t.data.clear(); }
    if (ok_ && fflush(file_.f)) ok_ = false;
  }

  Bytes index(bool empty) const {
    const int64_t begin = static_cast<int64_t>(start_ * kMovieScale + .5);
    std::vector<int64_t> length(tracks_.size());      // shown length, in the movie's scale
    std::vector<int64_t> first(tracks_.size());
    int64_t longest = 0;
    if (!empty) for (size_t i = 0; i < tracks_.size(); i++) {
      const Track& t = tracks_[i]; if (t.all.empty()) continue;
      first[i] = t.all[0].dts + t.all[0].offset;
      const int64_t end = (t.all.back().dts + t.all.back().offset + lastDuration(t)) * kMovieScale / t.info.scale;
      length[i] = std::max<int64_t>(0, end - begin); longest = std::max(longest, length[i]);
    }
    Out o; const size_t moov = o.open("moov");
    const size_t mvhd = o.open("mvhd", 1, 0); o.u64(0); o.u64(0); o.u32(kMovieScale); o.u64(longest); o.u32(0x10000); o.u16(0x100); o.zero(10); matrix(o); o.zero(24); o.u32(static_cast<uint32_t>(tracks_.size() + 1)); o.close(mvhd);
    for (size_t i = 0; i < tracks_.size(); i++) {
      const Track& t = tracks_[i]; if (!empty && t.all.empty()) continue;
      const bool video = t.info.video;
      const size_t trak = o.open("trak");
      const size_t tkhd = o.open("tkhd", 1, 3); o.u64(0); o.u64(0); o.u32(static_cast<uint32_t>(i + 1)); o.u32(0); o.u64(length[i]); o.zero(8); o.u16(0); o.u16(video ? 0 : 1); o.u16(video ? 0 : 0x100); o.u16(0); matrix(o); o.u32(static_cast<uint32_t>(t.info.width) << 16); o.u32(static_cast<uint32_t>(t.info.height) << 16); o.close(tkhd);
      if (!empty) {
        // Where to start: later than the first sample when trimmed, or after a short wait when the track begins late.
        const int64_t late = first[i] * kMovieScale / t.info.scale - begin;
        const int64_t skip = t.all[0].offset + std::max<int64_t>(0, static_cast<int64_t>(start_ * t.info.scale + .5) - first[i]);
        const size_t edts = o.open("edts"), elst = o.open("elst", 1, 0);
        o.u32(late > 0 ? 2 : 1);
        if (late > 0) { o.u64(late); o.u64(~0ull); o.u32(0x10000); }
        o.u64(late > 0 ? length[i] - late : length[i]); o.u64(skip); o.u32(0x10000);
        o.close(elst); o.close(edts);
      }
      const size_t mdia = o.open("mdia");
      const size_t mdhd = o.open("mdhd", 1, 0); o.u64(0); o.u64(0); o.u32(t.info.scale); o.u64(empty ? 0 : t.all.back().dts - t.all[0].dts + lastDuration(t)); o.u16(0x55c4); o.u16(0); o.close(mdhd);
      const size_t hdlr = o.open("hdlr", 0, 0); o.u32(0); o.tag(video ? "vide" : "soun"); o.zero(12); o.tag("NEO "); o.u8(0); o.close(hdlr);
      const size_t minf = o.open("minf");
      if (video) { const size_t v = o.open("vmhd", 0, 1); o.zero(8); o.close(v); } else { const size_t s = o.open("smhd", 0, 0); o.zero(4); o.close(s); }
      const size_t dinf = o.open("dinf"), dref = o.open("dref", 0, 0); o.u32(1); const size_t url = o.open("url ", 0, 1); o.close(url); o.close(dref); o.close(dinf);
      const size_t stbl = o.open("stbl");
      const size_t stsd = o.open("stsd", 0, 0); o.u32(1); o.raw(t.info.entry); o.close(stsd);
      tables(o, t, empty);
      o.close(stbl); o.close(minf); o.close(mdia); o.close(trak);
    }
    if (empty) {
      const size_t mvex = o.open("mvex");
      for (size_t i = 0; i < tracks_.size(); i++) { const size_t x = o.open("trex", 0, 0); o.u32(static_cast<uint32_t>(i + 1)); o.u32(1); o.zero(12); o.close(x); }
      o.close(mvex);
    }
    o.close(moov);
    return o.b;
  }

  static void matrix(Out& o) { for (uint32_t v : {0x10000u, 0u, 0u, 0u, 0x10000u, 0u, 0u, 0u, 0x40000000u}) o.u32(v); }

  template <class Value> static void runs(Out& o, const char* name, uint32_t version, size_t n, Value value) {
    const size_t box = o.open(name, version, 0), count = o.b.size(); o.u32(0);
    uint32_t entries = 0;
    for (size_t i = 0; i < n;) { const int64_t v = value(i); size_t k = i + 1; while (k < n && value(k) == v) k++; o.u32(static_cast<uint32_t>(k - i)); o.u32(static_cast<uint32_t>(v)); entries++; i = k; }
    o.patch(count, entries); o.close(box);
  }

  void tables(Out& o, const Track& t, bool empty) const {
    const std::vector<Sample>& all = t.all; const size_t n = empty ? 0 : all.size();
    runs(o, "stts", 0, n, [&](size_t i) { return i + 1 < n ? all[i + 1].dts - all[i].dts : lastDuration(t); });
    if (std::any_of(all.begin(), all.end(), [](const Sample& s) { return s.offset != 0; })) runs(o, "ctts", 1, n, [&](size_t i) { return static_cast<int64_t>(all[i].offset); });
    if (t.info.video && n) {
      const size_t stss = o.open("stss", 0, 0), count = o.b.size(); o.u32(0); uint32_t keys = 0;
      for (size_t i = 0; i < n; i++) if (all[i].key) { o.u32(static_cast<uint32_t>(i + 1)); keys++; }
      o.patch(count, keys); o.close(stss);
    }
    const size_t stsc = o.open("stsc", 0, 0), count = o.b.size(); o.u32(0); uint32_t entries = 0;
    if (n) for (size_t i = 0; i < t.chunks.size(); i++) if (!i || t.chunks[i].count != t.chunks[i - 1].count) { o.u32(static_cast<uint32_t>(i + 1)); o.u32(t.chunks[i].count); o.u32(1); entries++; }
    o.patch(count, entries); o.close(stsc);
    const size_t stsz = o.open("stsz", 0, 0); o.u32(0); o.u32(static_cast<uint32_t>(n)); for (size_t i = 0; i < n; i++) o.u32(all[i].size); o.close(stsz);
    const size_t co64 = o.open("co64", 0, 0); o.u32(n ? static_cast<uint32_t>(t.chunks.size()) : 0); if (n) for (const Chunk& c : t.chunks) o.u64(c.at); o.close(co64);
  }

  File file_;
  std::vector<Track> tracks_;
  uint64_t at_ = 0, cover_ = 0;
  uint32_t sequence_ = 0;
  double lastFrame_ = 1.0 / 60, start_ = 0;
  bool ok_ = true;
};

// ---------------------------------------------------------------- reading (for the clips list and trimming)

struct ReadSample { uint64_t at; uint32_t size; int64_t dts, pts; bool key; };
struct ReadTrack { TrackInfo info; uint32_t id = 0; std::vector<ReadSample> samples; double start = 0; int64_t lastDuration = 0; };   // start: seconds into the track where it begins to show

struct Info { double seconds = 0; int width = 0, height = 0; };

class Reader {
 public:
  std::vector<ReadTrack> tracks;
  Info info;
  bool unfinished = false;      // cut off by a crash: no index at the end

  // Only the length and size: quick, for the list. `samples` also reads where everything is, for trimming.
  template <class Path> bool open(const Path& path, bool samples) {
    if (!file.open(path, false)) return false;
    const int64_t size = file.size();
    bool found = false; bool& pieces = unfinished;
    for (int64_t at = 0; at + 8 <= size;) {
      uint8_t h[16]; if (!file.read(at, h, 8)) break;
      uint64_t length = get32(h); size_t head = 8;
      if (length == 1) { if (!file.read(at + 8, h + 8, 8)) break; length = get64(h + 8); head = 16; }
      if (length == 0) length = static_cast<uint64_t>(size - at);
      if (length < head || at + static_cast<int64_t>(length) > size) break;           // cut off here
      const bool moov = !memcmp(h + 4, "moov", 4), moof = !memcmp(h + 4, "moof", 4);
      if ((moov || (moof && pieces)) && length < (512u << 20)) {
        Bytes b(static_cast<size_t>(length - head)); if (!file.read(at + static_cast<int64_t>(head), b.data(), b.size())) break;
        if (moov) { tracks.clear(); readMoov(b, samples, pieces); found = true; }
        else readMoof(b, static_cast<uint64_t>(at));
      }
      at += static_cast<int64_t>(length);
    }
    if (pieces) for (const ReadTrack& t : tracks) if (!t.samples.empty())
      info.seconds = std::max(info.seconds, static_cast<double>(t.samples.back().pts - t.samples.front().pts + t.lastDuration) / t.info.scale);
    return found && !tracks.empty();
  }
  bool sample(const ReadSample& s, Bytes& to) { to.resize(s.size); return s.size == 0 || file.read(static_cast<int64_t>(s.at), to.data(), s.size); }

 private:
  File file;
  struct Box { const uint8_t* p = nullptr; size_t n = 0; explicit operator bool() const { return p != nullptr; } };

  template <class Each> static void boxes(Box in, Each each) {
    for (size_t at = 0; at + 8 <= in.n;) {
      const size_t length = get32(in.p + at); if (length < 8 || length > in.n - at) return;
      each(reinterpret_cast<const char*>(in.p + at + 4), Box{in.p + at + 8, length - 8});
      at += length;
    }
  }
  static Box find(Box in, const char* name) { Box out; boxes(in, [&](const char* t, Box b) { if (!out && !memcmp(t, name, 4)) out = b; }); return out; }
  static Box find(Box in, std::initializer_list<const char*> path) { for (const char* name : path) { in = find(in, name); if (!in) break; } return in; }
  // Entries of a table: `skip` bytes, a count, then rows of `width` bytes. Never more than really fit.
  static uint32_t rows(Box b, size_t skip, size_t width) { return b.n < skip + 4 ? 0 : static_cast<uint32_t>(std::min<size_t>(get32(b.p + skip), (b.n - skip - 4) / width)); }

  void readMoov(const Bytes& all, bool samples, bool& pieces) {
    const Box moov{all.data(), all.size()};
    pieces = static_cast<bool>(find(moov, "mvex"));
    double movieScale = 1000;
    if (const Box m = find(moov, "mvhd"); m && m.n >= 32) {
      const bool wide = m.p[0] == 1;
      movieScale = std::max(1u, get32(m.p + (wide ? 20 : 12)));
      info.seconds = static_cast<double>(wide ? get64(m.p + 24) : get32(m.p + 16)) / movieScale;
    }
    boxes(moov, [&](const char* name, Box trak) {
      if (memcmp(name, "trak", 4)) return;
      const Box tkhd = find(trak, "tkhd"), mdhd = find(trak, {"mdia", "mdhd"}), hdlr = find(trak, {"mdia", "hdlr"}), stbl = find(trak, {"mdia", "minf", "stbl"}), stsd = find(stbl, "stsd");
      if (!tkhd || tkhd.n < 84 || !mdhd || mdhd.n < 24 || !hdlr || hdlr.n < 12 || !stsd || stsd.n < 16) return;
      ReadTrack t;
      t.info.video = !memcmp(hdlr.p + 8, "vide", 4);
      if (!t.info.video && memcmp(hdlr.p + 8, "soun", 4)) return;
      t.id = get32(tkhd.p + (tkhd.p[0] == 1 ? 20 : 12));
      t.info.width = static_cast<int>(get32(tkhd.p + tkhd.n - 8) >> 16); t.info.height = static_cast<int>(get32(tkhd.p + tkhd.n - 4) >> 16);
      t.info.scale = std::max(1u, get32(mdhd.p + (mdhd.p[0] == 1 ? 20 : 12)));
      const size_t entry = std::min<size_t>(get32(stsd.p + 8), stsd.n - 8);
      t.info.entry.assign(stsd.p + 8, stsd.p + 8 + entry);
      if (t.info.video) { info.width = t.info.width; info.height = t.info.height; }
      if (const Box e = find(trak, {"edts", "elst"}); e) {
        const bool wide = e.p[0] == 1; const size_t w = wide ? 20 : 12; double wait = 0;
        for (uint32_t i = 0, n = rows(e, 4, w); i < n; i++) {
          const uint8_t* r = e.p + 8 + i * w;
          const int64_t from = wide ? static_cast<int64_t>(get64(r + 8)) : static_cast<int32_t>(get32(r + 4));
          if (from < 0) { wait += static_cast<double>(wide ? get64(r) : get32(r)) / movieScale; continue; }
          t.start = static_cast<double>(from) / t.info.scale - wait; break;
        }
      }
      if (samples) readTables(stbl, t);
      tracks.push_back(std::move(t));
    });
  }

  static void readTables(Box stbl, ReadTrack& t) {
    const Box stsz = find(stbl, "stsz"), stsc = find(stbl, "stsc"), stts = find(stbl, "stts"), ctts = find(stbl, "ctts"), stss = find(stbl, "stss");
    const Box co64 = find(stbl, "co64"), stco = find(stbl, "stco"), chunks = co64 ? co64 : stco;
    if (!stsz || stsz.n < 12 || !stsc || !stts || !chunks) return;
    const uint32_t same = get32(stsz.p + 4), n = same ? std::min(get32(stsz.p + 8), 50000000u) : rows(stsz, 8, 4);
    t.samples.resize(n);
    for (uint32_t i = 0; i < n; i++) t.samples[i] = {0, same ? same : get32(stsz.p + 12 + i * 4), 0, 0, !stss};
    uint32_t s = 0; int64_t time = 0;
    for (uint32_t i = 0, m = rows(stts, 4, 8); i < m; i++) for (uint32_t k = get32(stts.p + 8 + i * 8), d = get32(stts.p + 12 + i * 8); k && s < n; k--, s++) { t.samples[s].dts = t.samples[s].pts = time; time += d; t.lastDuration = d; }
    s = 0;
    if (ctts) for (uint32_t i = 0, m = rows(ctts, 4, 8); i < m; i++) for (uint32_t k = get32(ctts.p + 8 + i * 8); k && s < n; k--, s++) t.samples[s].pts += static_cast<int32_t>(get32(ctts.p + 12 + i * 8));
    if (stss) for (uint32_t i = 0, m = rows(stss, 4, 4); i < m; i++) { const uint32_t k = get32(stss.p + 8 + i * 4); if (k && k <= n) t.samples[k - 1].key = true; }
    const uint32_t groups = rows(stsc, 4, 12), count = rows(chunks, 4, co64 ? 8 : 4);
    s = 0;
    for (uint32_t c = 0, g = 0; c < count && s < n; c++) {
      while (g + 1 < groups && get32(stsc.p + 8 + (g + 1) * 12) <= c + 1) g++;
      uint64_t at = co64 ? get64(chunks.p + 8 + c * 8) : get32(chunks.p + 8 + c * 4);
      for (uint32_t k = groups ? get32(stsc.p + 12 + g * 12) : 0; k && s < n; k--, s++) { t.samples[s].at = at; at += t.samples[s].size; }
    }
  }

  // Only the kind Writer makes: every value is written out for every sample.
  void readMoof(const Bytes& all, uint64_t at) {
    boxes(Box{all.data(), all.size()}, [&](const char* name, Box traf) {
      if (memcmp(name, "traf", 4)) return;
      const Box tfhd = find(traf, "tfhd"), tfdt = find(traf, "tfdt"), trun = find(traf, "trun");
      if (!tfhd || tfhd.n < 8 || !tfdt || tfdt.n < 12 || !trun || trun.n < 12 || (get32(trun.p) & 0xffffff) != 0xf01) return;
      for (ReadTrack& t : tracks) if (t.id == get32(tfhd.p + 4)) {
        int64_t time = static_cast<int64_t>(get64(tfdt.p + 4)); uint64_t from = at + get32(trun.p + 8);
        const uint32_t n = static_cast<uint32_t>(std::min<size_t>(get32(trun.p + 4), (trun.n - 12) / 16));
        for (uint32_t i = 0; i < n; i++) {
          const uint8_t* r = trun.p + 12 + i * 16;
          t.samples.push_back({from, get32(r + 4), time, time + static_cast<int32_t>(get32(r + 12)), !(get32(r + 8) & 0x10000)});
          from += get32(r + 4); time += get32(r); t.lastDuration = get32(r);
        }
      }
    });
  }
};

// Copies the part from `from` to `to` (seconds as a player shows them) into a new file, without
// encoding again: quick, and nothing gets blurrier.
template <class Path> bool trim(const Path& source, const Path& target, double from, double to) {
  Reader in; if (!in.open(source, true)) return false;
  const ReadTrack* video = nullptr; for (const ReadTrack& t : in.tracks) if (t.info.video && !t.samples.empty()) { video = &t; break; }
  if (!video || to <= from) return false;
  const double fps = static_cast<double>(video->lastDuration) / video->info.scale;
  // Unfinished recordings have no edit list: their clock may start anywhere, players show it from the first picture.
  const auto zero = [&](const ReadTrack& t) { return t.start > 0 || !in.unfinished ? t.start : static_cast<double>(video->samples[0].pts) / video->info.scale; };
  const auto shown = [&](const ReadTrack& t, int64_t time) { return static_cast<double>(time) / t.info.scale - zero(t); };
  double first = 0; size_t begin = 0;
  for (size_t i = 0; i < video->samples.size(); i++) if (video->samples[i].key && (i == 0 || shown(*video, video->samples[i].pts) <= from + .0005)) { begin = i; first = shown(*video, video->samples[i].pts); }
  std::vector<TrackInfo> infos; std::vector<const ReadTrack*> tracks;
  for (const ReadTrack& t : in.tracks) if (!t.samples.empty() && (&t == video || !t.info.video)) { infos.push_back(t.info); tracks.push_back(&t); }
  if (tracks[0] != video) { std::swap(tracks[0], tracks[1]); std::swap(infos[0], infos[1]); }
  Writer out; if (!out.open(target, infos)) return false;
  std::vector<size_t> next(tracks.size());
  next[0] = begin;
  for (size_t k = 1; k < tracks.size(); k++) while (next[k] < tracks[k]->samples.size() && shown(*tracks[k], tracks[k]->samples[next[k]].pts + 1023) < first) next[k]++;
  // New clock: `first` is zero, plus a little because sound may begin just before it.
  const auto clock = [&](size_t k, int64_t time) { return static_cast<int64_t>((shown(*tracks[k], time) - first + kLead) * tracks[k]->info.scale + .5); };
  Bytes data;
  for (;;) {     // in the order they play, so sound and picture stay near each other in the file
    size_t best = SIZE_MAX; double when = to;
    for (size_t k = 0; k < tracks.size(); k++) if (next[k] < tracks[k]->samples.size()) { const double at = shown(*tracks[k], tracks[k]->samples[next[k]].dts); if (at < when - .0001) { when = at; best = k; } }
    if (best == SIZE_MAX) break;
    const ReadSample& s = tracks[best]->samples[next[best]++];
    if (!in.sample(s, data)) return false;
    out.add(best, data.data(), data.size(), clock(best, s.dts), clock(best, s.pts), s.key);
    if (!out.ok()) return false;
  }
  return out.finish(std::max(from, first) - first + kLead, fps);
}

}  // namespace mp4
