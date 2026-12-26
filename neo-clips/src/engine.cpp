#include "engine.h"
#include <dxgi1_6.h>
#include <timeapi.h>
#include <algorithm>
#include <cmath>

namespace {

// Bits per pixel for Low, Medium, High and Very high
constexpr double kQuality[] = {.045, .075, .11, .18};

wstring ProgramOf(HWND window) {
  DWORD pid = 0; GetWindowThreadProcessId(window, &pid);
  const HANDLE process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid); if (!process) return L"";
  wchar_t path[1024]; DWORD size = 1024; wstring out;
  if (QueryFullProcessImageNameW(process, 0, path, &size)) out = wstring(path, size);
  CloseHandle(process);
  const size_t slash = out.rfind(L'\\'); return slash == wstring::npos ? out : out.substr(slash + 1);
}

HMONITOR FindMonitor(const wstring& name) {
  struct Search { const wstring& name; HMONITOR found; } search{name, nullptr};
  if (!name.empty()) EnumDisplayMonitors(nullptr, nullptr, [](HMONITOR m, HDC, LPRECT, LPARAM p) -> BOOL {
    auto& s = *reinterpret_cast<Search*>(p); MONITORINFOEXW info{}; info.cbSize = sizeof(info);
    if (GetMonitorInfoW(m, &info) && s.name == info.szDevice) { s.found = m; return FALSE; } return TRUE; }, reinterpret_cast<LPARAM>(&search));
  return search.found ? search.found : MonitorFromPoint({0, 0}, MONITOR_DEFAULTTOPRIMARY);
}

// Graphics cards to try: the one the picture is on first (nothing has to be copied between cards), then the fastest.
std::vector<ComPtr<IDXGIAdapter1>> Adapters(HMONITOR monitor) {
  std::vector<ComPtr<IDXGIAdapter1>> out; size_t front = 0;
  ComPtr<IDXGIFactory6> factory; if (FAILED(CreateDXGIFactory1(IID_PPV_ARGS(&factory)))) return out;
  ComPtr<IDXGIAdapter1> adapter;
  for (UINT i = 0; SUCCEEDED(factory->EnumAdapterByGpuPreference(i, DXGI_GPU_PREFERENCE_HIGH_PERFORMANCE, IID_PPV_ARGS(&adapter))); i++) {
    DXGI_ADAPTER_DESC1 about{}; adapter->GetDesc1(&about);
    if (about.Flags & DXGI_ADAPTER_FLAG_SOFTWARE) continue;
    bool here = false; ComPtr<IDXGIOutput> output;
    for (UINT k = 0; SUCCEEDED(adapter->EnumOutputs(k, &output)); k++) { DXGI_OUTPUT_DESC d{}; output->GetDesc(&d); if (d.Monitor == monitor) here = true; }
    if (here) out.insert(out.begin() + front++, adapter); else out.push_back(adapter);
  }
  return out;
}

ComPtr<ID3D11Device> Device(IDXGIAdapter1* adapter) {
  ComPtr<ID3D11Device> device;
  const D3D_DRIVER_TYPE type = adapter ? D3D_DRIVER_TYPE_UNKNOWN : D3D_DRIVER_TYPE_WARP;
  for (const UINT flags : {UINT(D3D11_CREATE_DEVICE_BGRA_SUPPORT | D3D11_CREATE_DEVICE_VIDEO_SUPPORT), UINT(D3D11_CREATE_DEVICE_BGRA_SUPPORT)})
    if (SUCCEEDED(D3D11CreateDevice(adapter, type, nullptr, flags, nullptr, 0, D3D11_SDK_VERSION, &device, nullptr, nullptr))) break;
  if (!device) return device;
  ComPtr<ID3D11Multithread> threads; if (SUCCEEDED(device.As(&threads))) threads->SetMultithreadProtected(TRUE);
  // A few milliseconds of work a second, but it has to happen on time while a game keeps the card busy.
  ComPtr<IDXGIDevice> dxgi; if (SUCCEEDED(device.As(&dxgi))) dxgi->SetGPUThreadPriority(7);
  return device;
}

}  // namespace

// ---------------------------------------------------------------- writing a recording

struct Engine::Recorder {
  Engine& engine; wstring path; double start, frame; std::vector<mp4::TrackInfo> tracks;
  std::mutex lock; std::condition_variable wake; std::deque<PacketPtr> queue;
  double end = 1e18; bool cut = false;       // cut: nothing more is coming
  std::atomic<bool> ok{true}, finished{false}; std::atomic<double> seconds{0};
  double key = 0;
  std::thread thread;

  Recorder(Engine& e, wstring p, Clip&& clip) : engine(e), path(std::move(p)), start(clip.start), frame(clip.frame), tracks(std::move(clip.tracks)), queue(clip.packets.begin(), clip.packets.end()), key(clip.key) { thread = std::thread([this] { Run(); }); }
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
    if (seconds <= 0) { good = false; DeleteFileW(path.c_str()); }      // stopped before the first picture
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

void Engine::StartRecording(const wstring& path) {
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
void Engine::Say(EngineState state, const wstring& problem) { std::lock_guard hold(lock_); status_.state = state; status_.problem = problem; }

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

void Engine::SaveReplay(int seconds, const wstring& path) {
  const double to = Clock(); const long long session = epoch_;
  std::lock_guard hold(lock_);
  if (savers_.size() > 8) { std::vector<std::thread> old; old.swap(savers_); std::thread([old = std::move(old)]() mutable { for (auto& t : old) t.join(); }).detach(); }
  savers_.emplace_back([this, seconds, path, to, session] {
    Sleep(350);      // the last moments are still on their way through the encoders
    Clip clip;
    { std::lock_guard inner(lock_); if (session == epoch_ && !tracks_.empty()) clip = Cut(to - seconds, to, tracks_); }
    if (clip.packets.empty()) { saved_(false, false, L"", 0); return; }
    mp4::Writer writer; bool ok = writer.open(path, clip.tracks); double end = clip.start;
    for (const PacketPtr& p : clip.packets) { if (!ok) break; Recorder::Write(writer, *p, clip.key); if (p->video) end = p->seconds() + clip.frame; ok = writer.ok(); }
    ok = ok && writer.finish(clip.start - clip.key + mp4::kLead, clip.frame);
    if (!ok) DeleteFileW(path.c_str());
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

HWND Engine::FindTarget(const wstring& source) {
  const size_t colon = source.find(L':', 7); if (colon == wstring::npos) return nullptr;
  const HWND known = reinterpret_cast<HWND>(static_cast<intptr_t>(_wcstoi64(source.c_str() + 7, nullptr, 10)));
  const wstring program = source.substr(colon + 1);
  if (IsWindow(known) && ProgramOf(known) == program) return known;
  struct Search { const wstring& program; HWND found; } search{program, nullptr};    // it was opened again since
  EnumWindows([](HWND w, LPARAM p) -> BOOL {
    auto& s = *reinterpret_cast<Search*>(p);
    if (!IsWindowVisible(w) || GetWindow(w, GW_OWNER) || !GetWindowTextLengthW(w) || ProgramOf(w) != s.program) return TRUE;
    s.found = w; return FALSE; }, reinterpret_cast<LPARAM>(&search));
  return search.found;
}

void Engine::Run() {
  CoInitializeEx(nullptr, COINIT_MULTITHREADED);
  const bool media = SUCCEEDED(MFStartup(MF_VERSION, MFSTARTUP_LITE));
  SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_ABOVE_NORMAL);
  timeBeginPeriod(1);
  while (!quit_) {
    { std::unique_lock hold(lock_); if (!Wanted()) { status_ = {}; wake_.wait(hold, [&] { return quit_ || Wanted(); }); } changed_ = false; }
    if (quit_) break;
    bool fine = false;
    if (!media) Say(EngineState::Failed, L"media"); else fine = Session();
    FinishRecorder();
    {
      std::unique_lock hold(lock_);
      video_.clear(); sound_.clear(); memory_ = 0; tracks_.clear(); epoch_ = 0;
      const bool stuck = wantRecording_ && (!fine || recordTo_ < 1e17);     // it never began
      if (stuck) { wantRecording_ = false; hold.unlock(); saved_(true, false, L"", 0); hold.lock(); }
      if (!fine) wake_.wait_for(hold, std::chrono::seconds(2), [&] { return quit_ || changed_ || !Wanted(); });
    }
  }
  timeEndPeriod(1);
  if (media) MFShutdown();
  CoUninitialize();
}

// Captures until something changes. False: it could not start or broke, try again in a moment.
bool Engine::Session() {
  EngineConfig config; { std::lock_guard hold(lock_); config = config_; }
  Target target;
  if (config.source.rfind(L"window:", 0) == 0) {
    target.window = FindTarget(config.source);
    if (!target.window) { Say(EngineState::Waiting); return false; }
  } else target.monitor = FindMonitor(config.source.size() > 7 ? config.source.substr(7) : L"");
  Say(EngineState::Starting);

  const HMONITOR monitor = target.window ? MonitorFromWindow(target.window, MONITOR_DEFAULTTOPRIMARY) : target.monitor;
  SIZE size{};
  if (target.window) { RECT r{}; GetWindowRect(target.window, &r); if (IsIconic(target.window)) { Say(EngineState::Waiting); return false; } size = {r.right - r.left, r.bottom - r.top}; }
  else { MONITORINFO info{}; info.cbSize = sizeof(info); GetMonitorInfoW(monitor, &info); size = {info.rcMonitor.right - info.rcMonitor.left, info.rcMonitor.bottom - info.rcMonitor.top}; }

  std::unique_ptr<Capture> capture; std::unique_ptr<VideoEncoder> encoder; VideoSettings video; HRESULT error = S_OK;
  const auto start = [&](IDXGIAdapter1* adapter, bool hardware) {
    const auto device = Device(adapter); if (!device) return false;
    auto screen = StartCapture(device.Get(), target, config.cursor, error); if (!screen) return false;
    const SIZE real = screen->Size(); if (real.cx > 1 && real.cy > 1) size = real;
    double scale = config.height ? std::min(1., double(config.height) / std::min(size.cx, size.cy)) : 1.;    // the short side, so upright screens work too
    scale = std::min({scale, 4096. / std::max(size.cx, size.cy), 1.});                                          // the most H.264 encoders take
    video.width = std::max(128, static_cast<int>(size.cx * scale / 2 + .25) * 2); video.height = std::max(128, static_cast<int>(size.cy * scale / 2 + .25) * 2);
    video.fps = config.fps; video.bitrate = std::max(1500000LL, static_cast<long long>(double(video.width) * video.height * video.fps * kQuality[std::clamp(config.quality, 0, 3)]));
    auto maker = std::make_unique<VideoEncoder>(); if (!maker->Open(device.Get(), video, hardware)) return false;
    capture = std::move(screen); encoder = std::move(maker); return true;
  };
  const auto adapters = Adapters(monitor);
  bool started = false;
  if (!noHardware_) for (const auto& a : adapters) if (!started) started = start(a.Get(), true);
  for (const auto& a : adapters) if (!started) started = start(a.Get(), false);       // no video encoder on any card: let the processor do it
  if (!started) started = start(nullptr, false);
  if (!started) { wchar_t code[16]; swprintf_s(code, L"%08lX", static_cast<unsigned long>(error)); Say(EngineState::Failed, FAILED(error) ? wstring(L"capture ") + code : L"encoder"); return false; }

  Capture::Frame frame;
  for (int i = 0; i < 300 && !capture->Latest(frame); i++) { if (quit_ || capture->Closed()) break; Sleep(10); }
  if (!frame.texture) { Say(EngineState::Failed, L"no picture"); return false; }

  const long long epoch = Now(); epoch_ = epoch;
  mp4::Bytes sps, pps;
  std::unique_ptr<Audio> audio;
  audio = std::make_unique<Audio>(levels, config.mic, epoch, [this](PacketPtr p) { Push(std::move(p)); });
  const bool sound = audio->Working();
  const long long ticks = mp4::kVideoScale / video.fps;
  const auto toTicks = [&](long long time) { return static_cast<int64_t>(std::llround(static_cast<double>(time) * video.fps / 1e7)) * ticks; };    // back to whole pictures
  const VideoEncoder::Sink sink = [&](const BYTE* data, size_t length, long long pts, long long dts) {
    auto packet = std::make_shared<Packet>();
    packet->key = mp4::toSample(data, length, packet->data, sps, pps);
    if (packet->data.empty()) return;
    packet->pts = toTicks(pts); packet->dts = std::min(toTicks(dts), packet->pts);
    if (tracks_.empty()) {
      if (!packet->key || sps.empty()) return;
      std::vector<mp4::TrackInfo> tracks; tracks.push_back({true, mp4::kVideoScale, mp4::avcEntry(video.width, video.height, sps, pps), video.width, video.height});
      if (sound) tracks.push_back({false, kAudioRate, mp4::aacEntry(kAudioRate, 2, {0x11, 0x90}, Audio::kBitrate), 0, 0});     // AAC-LC, 48 kHz, stereo
      std::lock_guard hold(lock_); tracks_ = std::move(tracks); frame_ = 1. / video.fps;
    }
    Push(std::move(packet));
  };

  {
    std::lock_guard hold(lock_);
    status_ = {}; status_.state = EngineState::Running; status_.encoder = encoder->Name(); status_.hardware = encoder->Hardware(); status_.width = video.width; status_.height = video.height; status_.fps = video.fps;
    if (!sound) status_.problem = L"no sound";
    if (wantRecording_ && recordFrom_ < 0) recordFrom_ = 0;
  }

  HANDLE timer = CreateWaitableTimerExW(nullptr, nullptr, CREATE_WAITABLE_TIMER_HIGH_RESOLUTION, TIMER_ALL_ACCESS);
  if (!timer) timer = CreateWaitableTimerExW(nullptr, nullptr, 0, TIMER_ALL_ACCESS);
  bool fine = true; long long number = 0, dropped = 0, lastPicture = Now();
  for (;;) {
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
    if (capture->Closed() || (target.window && !IsWindow(target.window))) { fine = false; break; }

    const long long due = epoch + number * 10000000 / video.fps, left = due - Now();
    if (left > 0) { LARGE_INTEGER when; when.QuadPart = -left; SetWaitableTimer(timer, &when, 0, nullptr, nullptr, FALSE); WaitForSingleObject(timer, 100); }
    encoder->Poll(sink);
    capture->Latest(frame);
    bool sent = false;
    const long long giveUp = due + 10000000 / video.fps;
    do { sent = encoder->Encode(frame, number * 10000000 / video.fps); if (sent || encoder->Failed()) break; Sleep(1); encoder->Poll(sink); } while (Now() < giveUp);
    encoder->Poll(sink);
    if (sent) lastPicture = Now(); else dropped++;
    if (encoder->Failed() || Now() - lastPicture > 50000000 || (tracks_.empty() && Clock() > 5)) {
      if (encoder->Hardware() && tracks_.empty()) noHardware_ = true;      // it starts but gives nothing: the processor takes over
      fine = false; Say(EngineState::Failed, L"encoder"); break;
    }
    // Too slow to keep up: skip pictures, but keep the clock right.
    const long long now = (Now() - epoch) * video.fps / 10000000;
    number++;
    if (now > number + 1) { dropped += now - number; number = now; }
    if (number % 8 == 0) { std::lock_guard hold(lock_); status_.pictures = number; status_.dropped = dropped; }
  }
  CloseHandle(timer);
  encoder->Drain(sink);
  audio.reset();
  FinishRecorder();
  return fine;
}
