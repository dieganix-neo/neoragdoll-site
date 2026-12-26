#pragma once
#include <d3d11_4.h>
#include <codecapi.h>
#include <mfapi.h>
#include <mfidl.h>
#include <mftransform.h>
#include <strmif.h>
#include <functional>
#include "capture.h"

struct VideoSettings { int width = 1920, height = 1080, fps = 60; long long bitrate = 15000000; };

// Shrinks a picture to the video's size and turns it into NV12, the form encoders take, on the graphics card.
class Converter {
 public:
  bool Open(ID3D11Device* device, int width, int height);
  // Draws into an NV12 texture on the card, or (when that isn't possible) into ordinary memory.
  bool ToTexture(const Capture::Frame& frame, ID3D11Texture2D* nv12);
  bool ToMemory(const Capture::Frame& frame, BYTE* nv12);
 private:
  bool Draw(const Capture::Frame& frame, ID3D11RenderTargetView* luma, ID3D11RenderTargetView* chroma);
  ComPtr<ID3D11Device> device_; ComPtr<ID3D11DeviceContext> context_;
  ComPtr<ID3D11VertexShader> vertex_; ComPtr<ID3D11PixelShader> luma_, chroma_;
  ComPtr<ID3D11SamplerState> sampler_; ComPtr<ID3D11Buffer> constants_; ComPtr<ID3D11RasterizerState> raster_;
  ComPtr<ID3D11Texture2D> memory_[2], staging_[2]; ComPtr<ID3D11RenderTargetView> memoryView_[2];
  int width_ = 0, height_ = 0;
};

// H.264 through Media Foundation, which finds the graphics card's own encoder (NVENC, AMF or Quick Sync).
class VideoEncoder {
 public:
  using Sink = std::function<void(const BYTE* data, size_t size, long long pts, long long dts)>;   // 100 ns
  ~VideoEncoder();
  bool Open(ID3D11Device* device, const VideoSettings& settings, bool hardware);
  const wstring& Name() const { return name_; }
  bool Hardware() const { return hardware_; }
  bool Failed() const { return failed_; }
  bool Encode(const Capture::Frame& frame, long long pts);   // false when it is still busy with earlier ones
  void Poll(const Sink& sink);                               // hands over finished pictures
  void Drain(const Sink& sink);
 private:
  bool Setup(IMFActivate* activate, const VideoSettings& settings);
  bool Read(const Sink& sink);
  struct Slot { ComPtr<ID3D11Texture2D> texture; ComPtr<IMFMediaBuffer> buffer; ComPtr<IMFSample> sample; };
  Slot* FreeSlot();
  ComPtr<ID3D11Device> device_; ComPtr<IMFDXGIDeviceManager> manager_;
  ComPtr<IMFTransform> transform_; ComPtr<IMFMediaEventGenerator> events_; ComPtr<IMFActivate> activate_;
  Converter converter_; std::vector<Slot> slots_;
  VideoSettings settings_; wstring name_;
  bool hardware_ = false, async_ = false, gpu_ = false, failed_ = false, drained_ = false;
  int credits_ = 0;
};
