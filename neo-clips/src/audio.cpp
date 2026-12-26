#include "audio.h"
#include <audioclient.h>
#include <avrt.h>
#include <functiondiscoverykeys_devpkey.h>
#include <mferror.h>
#include <mfidl.h>
#include <mmdeviceapi.h>
#include <wmcodecdsp.h>
#include <algorithm>
#include <cmath>

namespace {
constexpr int64_t kDelay = kAudioRate * 15 / 100;     // how far behind the clock the mix runs, so slow devices still make it
constexpr int64_t kRing = kAudioRate * 4;
constexpr int64_t kPriming = 1024;                    // the encoder puts this much silence before the first sound
}

std::vector<AudioDevice> Microphones() {
  std::vector<AudioDevice> out;
  ComPtr<IMMDeviceEnumerator> all; ComPtr<IMMDeviceCollection> list; UINT count = 0;
  if (FAILED(CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, IID_PPV_ARGS(&all))) || FAILED(all->EnumAudioEndpoints(eCapture, DEVICE_STATE_ACTIVE, &list)) || FAILED(list->GetCount(&count))) return out;
  for (UINT i = 0; i < count; i++) {
    ComPtr<IMMDevice> device; ComPtr<IPropertyStore> store; LPWSTR id = nullptr;
    if (FAILED(list->Item(i, &device)) || FAILED(device->GetId(&id))) continue;
    AudioDevice d; d.id = id; CoTaskMemFree(id);
    PROPVARIANT name; PropVariantInit(&name);
    if (SUCCEEDED(device->OpenPropertyStore(STGM_READ, &store)) && SUCCEEDED(store->GetValue(PKEY_Device_FriendlyName, &name)) && name.vt == VT_LPWSTR) d.name = name.pwszVal;
    PropVariantClear(&name);
    out.push_back(d);
  }
  return out;
}

// One device. Its sound is laid out on the session's timeline in a ring; whatever it didn't deliver stays silent.
struct Audio::Source {
  const bool mic; wstring wanted;
  ComPtr<IMMDeviceEnumerator> devices; ComPtr<IAudioClient> client; ComPtr<IAudioCaptureClient> capture;
  wstring openId; long long nextTry = 0, nextCheck = 0;
  std::vector<float> ring = std::vector<float>(kRing * 2);
  int64_t write = -1;       // where the next sample goes, -1 before the first
  bool blocked = false;

  Source(bool isMic, wstring id) : mic(isMic), wanted(std::move(id)) { CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, IID_PPV_ARGS(&devices)); }

  ComPtr<IMMDevice> Device() {
    ComPtr<IMMDevice> device;
    if (!devices) return device;
    if (mic && !wanted.empty() && SUCCEEDED(devices->GetDevice(wanted.c_str(), &device))) { DWORD state = 0; if (SUCCEEDED(device->GetState(&state)) && state == DEVICE_STATE_ACTIVE) return device; device.Reset(); }
    devices->GetDefaultAudioEndpoint(mic ? eCapture : eRender, eConsole, &device);
    return device;
  }
  static wstring Id(IMMDevice* device) { LPWSTR id = nullptr; wstring out; if (device && SUCCEEDED(device->GetId(&id))) out = id; CoTaskMemFree(id); return out; }

  void Close() { if (client) client->Stop(); capture.Reset(); client.Reset(); openId.clear(); write = -1; }

  void Open() {
    const auto device = Device(); if (!device) return;
    if (FAILED(device->Activate(__uuidof(IAudioClient), CLSCTX_ALL, nullptr, reinterpret_cast<void**>(client.ReleaseAndGetAddressOf())))) return;
    WAVEFORMATEX format{}; format.wFormatTag = WAVE_FORMAT_IEEE_FLOAT; format.nChannels = 2; format.nSamplesPerSec = kAudioRate; format.wBitsPerSample = 32; format.nBlockAlign = 8; format.nAvgBytesPerSec = kAudioRate * 8;
    // Windows converts whatever the device uses to this
    const DWORD flags = AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM | AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY | (mic ? 0 : AUDCLNT_STREAMFLAGS_LOOPBACK);
    const HRESULT result = client->Initialize(AUDCLNT_SHAREMODE_SHARED, flags, 5000000, 0, &format, nullptr);
    blocked = result == E_ACCESSDENIED;       // microphones are switched off in Windows' privacy settings
    if (FAILED(result) || FAILED(client->GetService(IID_PPV_ARGS(&capture))) || FAILED(client->Start())) { Close(); return; }
    openId = Id(device.Get());
  }

  // Reads everything the device has. `played` is how far the mix already is.
  void Pull(long long epoch, int64_t played) {
    const long long now = Now();
    if (client && now > nextCheck) { nextCheck = now + 10000000; if (Id(Device().Get()) != openId) Close(); }   // another device became the default
    if (!client && now > nextTry) { nextTry = now + 20000000; Open(); }
    if (!capture) return;
    for (UINT32 waiting = 0;;) {
      if (FAILED(capture->GetNextPacketSize(&waiting))) { Close(); return; }
      if (!waiting) return;
      BYTE* data = nullptr; UINT32 frames = 0; DWORD flags = 0; UINT64 position = 0, stamp = 0;
      if (FAILED(capture->GetBuffer(&data, &frames, &flags, &position, &stamp))) { Close(); return; }
      if (flags & AUDCLNT_BUFFERFLAGS_TIMESTAMP_ERROR || !stamp) stamp = now - frames * 10000000LL / kAudioRate;
      const int64_t should = (static_cast<long long>(stamp) - epoch) * static_cast<int64_t>(kAudioRate) / 10000000;
      const int64_t off = write < 0 ? kRing : should - write;
      if (std::abs(off) > 2400) write = should;                            // a gap, or the start
      const float* in = reinterpret_cast<const float*>(data); const bool silent = flags & AUDCLNT_BUFFERFLAGS_SILENT;
      UINT32 from = 0;
      if (write == should - off && off < -240 && frames > 1) from = 1;     // clocks drift apart slowly: leave out one sample,
      if (write == should - off && off > 240 && !silent) Put(played, in);  // or repeat one, which nobody hears
      for (UINT32 i = from; i < frames; i++) { static const float quiet[2] = {}; Put(played, silent ? quiet : in + i * 2); }
      capture->ReleaseBuffer(frames);
    }
  }
  void Put(int64_t played, const float* sample) {
    if (write >= played && write < played + kRing) { float* to = &ring[write % kRing * 2]; to[0] = sample[0]; to[1] = sample[1]; }
    write++;
  }
  // Adds one sample to the mix and clears its place for the next time round.
  void Take(int64_t at, float volume, float* mix, float& peak) {
    float* from = &ring[at % kRing * 2];
    for (int c = 0; c < 2; c++) { const float v = from[c] * volume; mix[c] += v; peak = std::max(peak, std::abs(v)); from[c] = 0; }
  }
};

Audio::Audio(Levels& levels, const wstring& mic, long long epoch, Sink sink) : levels_(levels), mic_(mic), epoch_(epoch), sink_(std::move(sink)) {
  working_ = OpenEncoder();
  if (working_) thread_ = std::thread([this] { Run(); });
}
Audio::~Audio() { stop_ = true; if (thread_.joinable()) thread_.join(); }

bool Audio::OpenEncoder() {
  if (FAILED(CoCreateInstance(CLSID_AACMFTEncoder, nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(&encoder_)))) return false;
  ComPtr<IMFMediaType> in, out; if (FAILED(MFCreateMediaType(&in)) || FAILED(MFCreateMediaType(&out))) return false;
  for (IMFMediaType* t : {in.Get(), out.Get()}) { t->SetGUID(MF_MT_MAJOR_TYPE, MFMediaType_Audio); t->SetUINT32(MF_MT_AUDIO_BITS_PER_SAMPLE, 16); t->SetUINT32(MF_MT_AUDIO_SAMPLES_PER_SECOND, kAudioRate); t->SetUINT32(MF_MT_AUDIO_NUM_CHANNELS, 2); }
  in->SetGUID(MF_MT_SUBTYPE, MFAudioFormat_PCM); in->SetUINT32(MF_MT_AUDIO_BLOCK_ALIGNMENT, 4); in->SetUINT32(MF_MT_AUDIO_AVG_BYTES_PER_SECOND, kAudioRate * 4);
  out->SetGUID(MF_MT_SUBTYPE, MFAudioFormat_AAC); out->SetUINT32(MF_MT_AUDIO_AVG_BYTES_PER_SECOND, kBitrate / 8);
  return SUCCEEDED(encoder_->SetInputType(0, in.Get(), 0)) && SUCCEEDED(encoder_->SetOutputType(0, out.Get(), 0)) && SUCCEEDED(encoder_->ProcessMessage(MFT_MESSAGE_NOTIFY_BEGIN_STREAMING, 0)) && SUCCEEDED(encoder_->ProcessMessage(MFT_MESSAGE_NOTIFY_START_OF_STREAM, 0));
}

void Audio::Encode(const short* samples) {
  ComPtr<IMFMediaBuffer> buffer; ComPtr<IMFSample> sample; BYTE* bytes = nullptr; constexpr DWORD size = kAudioFrame * 4;
  if (FAILED(MFCreateMemoryBuffer(size, &buffer)) || FAILED(MFCreateSample(&sample)) || FAILED(buffer->Lock(&bytes, nullptr, nullptr))) return;
  memcpy(bytes, samples, size); buffer->Unlock(); buffer->SetCurrentLength(size); sample->AddBuffer(buffer.Get());
  sample->SetSampleTime(fed_ * 10000000 / kAudioRate); sample->SetSampleDuration(kAudioFrame * 10000000LL / kAudioRate); fed_ += kAudioFrame;
  if (FAILED(encoder_->ProcessInput(0, sample.Get(), 0))) return;
  for (;;) {
    MFT_OUTPUT_STREAM_INFO info{}; encoder_->GetOutputStreamInfo(0, &info);
    ComPtr<IMFSample> made; ComPtr<IMFMediaBuffer> to; if (FAILED(MFCreateSample(&made)) || FAILED(MFCreateMemoryBuffer(std::max<DWORD>(info.cbSize, 8192), &to))) return;
    made->AddBuffer(to.Get());
    MFT_OUTPUT_DATA_BUFFER out{}; out.pSample = made.Get(); DWORD status = 0;
    const HRESULT result = encoder_->ProcessOutput(0, 1, &out, &status); if (out.pEvents) out.pEvents->Release();
    if (FAILED(result)) return;                  // wants more sound first
    BYTE* data = nullptr; DWORD length = 0;
    if (FAILED(to->Lock(&data, nullptr, &length))) return;
    auto packet = std::make_shared<Packet>(); packet->video = false; packet->data.assign(data, data + length); to->Unlock();
    packet->dts = packet->pts = made_ - kPriming; made_ += kAudioFrame;
    if (length && packet->pts >= 0) sink_(packet);
  }
}

void Audio::Run() {
  CoInitializeEx(nullptr, COINIT_MULTITHREADED);
  DWORD task = 0; const HANDLE boost = AvSetMmThreadCharacteristicsW(L"Audio", &task);
  {
    Source system(false, L""), mic(true, mic_);
    std::vector<short> block; block.reserve(kAudioFrame * 2);
    int64_t played = 0;
    float systemPeak = 0, micPeak = 0; long long nextPeak = 0;
    while (!stop_) {
      if (levels_.system) system.Pull(epoch_, played); else system.Close();
      if (levels_.mic) mic.Pull(epoch_, played); else { mic.Close(); mic.blocked = false; }
      levels_.micBlocked = mic.blocked;
      const int64_t until = (Now() - epoch_) * static_cast<int64_t>(kAudioRate) / 10000000 - kDelay;
      for (; played < until; played++) {
        float mix[2] = {};
        system.Take(played, levels_.systemVolume, mix, systemPeak); mic.Take(played, levels_.micVolume, mix, micPeak);
        for (const float v : mix) block.push_back(static_cast<short>(std::lround(std::clamp(v, -1.f, 1.f) * 32767)));
        if (block.size() == kAudioFrame * 2) { Encode(block.data()); block.clear(); }
      }
      if (Now() > nextPeak) { levels_.systemPeak = systemPeak; levels_.micPeak = micPeak; systemPeak = micPeak = 0; nextPeak = Now() + 1000000; }
      Sleep(10);
    }
    system.Close(); mic.Close();
    levels_.systemPeak = levels_.micPeak = 0;
  }
  if (boost) AvRevertMmThreadCharacteristics(boost);
  CoUninitialize();
}
