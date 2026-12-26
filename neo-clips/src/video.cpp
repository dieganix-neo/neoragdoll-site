#include "video.h"
#include <d3dcompiler.h>
#include <mferror.h>
#include <algorithm>
#include <cmath>

// ---------------------------------------------------------------- picture conversion

namespace {
const char kShader[] = R"(
Texture2D picture : register(t0); SamplerState smooth : register(s0);
cbuffer Size : register(b0) { float2 used; float2 step; }     // the part of the texture in use, and how far to look aside
struct Point { float4 at : SV_Position; float2 uv : TEXCOORD; };
Point vertex(uint i : SV_VertexID) { Point p; p.uv = float2(i << 1 & 2, i & 2); p.at = float4(p.uv * float2(2, -2) + float2(-1, 1), 0, 1); return p; }
float3 look(float2 uv, float2 aside) { return picture.Sample(smooth, min(uv * used, used - abs(step) * .5) + aside * step).rgb; }
// Four looks around the middle, so shrinking 4K to 1080p skips no pixels
float3 colour(float2 uv, float2 wide) { return (look(uv, float2(-wide.x, -wide.y)) + look(uv, float2(wide.x, -wide.y)) + look(uv, float2(-wide.x, wide.y)) + look(uv, wide)) * .25; }
static const float3 weights = float3(.2126, .7152, .0722);    // BT.709, limited range
float luma(Point p) : SV_Target { return 16. / 255 + 219. / 255 * dot(colour(p.uv, float2(.25, .25)), weights); }
float2 chroma(Point p) : SV_Target { float3 c = colour(p.uv, float2(.25, .25)); float y = dot(c, weights); return 128. / 255 + 224. / 255 * float2((c.b - y) / 1.8556, (c.r - y) / 1.5748); }
)";

ComPtr<ID3DBlob> Compile(const char* entry, const char* model) {
  ComPtr<ID3DBlob> code, errors;
  if (FAILED(D3DCompile(kShader, sizeof(kShader) - 1, nullptr, nullptr, nullptr, entry, model, D3DCOMPILE_OPTIMIZATION_LEVEL3, 0, &code, &errors)) && errors) OutputDebugStringA(static_cast<const char*>(errors->GetBufferPointer()));
  return code;
}
}  // namespace

bool Converter::Open(ID3D11Device* device, int width, int height) {
  device_ = device; device->GetImmediateContext(&context_); width_ = width; height_ = height;
  const auto vertex = Compile("vertex", "vs_4_0"), luma = Compile("luma", "ps_4_0"), chroma = Compile("chroma", "ps_4_0");
  if (!vertex || !luma || !chroma) return false;
  D3D11_SAMPLER_DESC sampler{}; sampler.Filter = D3D11_FILTER_MIN_MAG_MIP_LINEAR; sampler.AddressU = sampler.AddressV = sampler.AddressW = D3D11_TEXTURE_ADDRESS_CLAMP; sampler.MaxLOD = D3D11_FLOAT32_MAX;
  D3D11_BUFFER_DESC constants{}; constants.ByteWidth = 16; constants.Usage = D3D11_USAGE_DEFAULT; constants.BindFlags = D3D11_BIND_CONSTANT_BUFFER;
  D3D11_RASTERIZER_DESC raster{}; raster.FillMode = D3D11_FILL_SOLID; raster.CullMode = D3D11_CULL_NONE;
  return SUCCEEDED(device->CreateVertexShader(vertex->GetBufferPointer(), vertex->GetBufferSize(), nullptr, &vertex_))
    && SUCCEEDED(device->CreatePixelShader(luma->GetBufferPointer(), luma->GetBufferSize(), nullptr, &luma_))
    && SUCCEEDED(device->CreatePixelShader(chroma->GetBufferPointer(), chroma->GetBufferSize(), nullptr, &chroma_))
    && SUCCEEDED(device->CreateSamplerState(&sampler, &sampler_)) && SUCCEEDED(device->CreateBuffer(&constants, nullptr, &constants_)) && SUCCEEDED(device->CreateRasterizerState(&raster, &raster_));
}

bool Converter::Draw(const Capture::Frame& frame, ID3D11RenderTargetView* luma, ID3D11RenderTargetView* chroma) {
  D3D11_TEXTURE2D_DESC source; frame.texture->GetDesc(&source);
  ComPtr<ID3D11ShaderResourceView> view;
  if (FAILED(device_->CreateShaderResourceView(frame.texture.Get(), nullptr, &view))) return false;
  // Keep the shape: a window that changes size gets black bars instead of being stretched.
  const float w = static_cast<float>(std::min<UINT>(frame.width, source.Width)), h = static_cast<float>(std::min<UINT>(frame.height, source.Height));
  if (w < 1 || h < 1) return false;
  const float scale = std::min(width_ / w, height_ / h);
  // Whole pairs of pixels, so brightness and colour cover the same area
  float fitW = std::round(w * scale / 2) * 2, fitH = std::round(h * scale / 2) * 2;
  if (std::abs(fitW - width_) <= 2) fitW = static_cast<float>(width_);
  if (std::abs(fitH - height_) <= 2) fitH = static_cast<float>(height_);
  const float left = std::floor((width_ - fitW) / 4) * 2, top = std::floor((height_ - fitH) / 4) * 2;
  context_->IASetInputLayout(nullptr); context_->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
  context_->VSSetShader(vertex_.Get(), nullptr, 0); context_->RSSetState(raster_.Get());
  context_->PSSetShaderResources(0, 1, view.GetAddressOf()); context_->PSSetSamplers(0, 1, sampler_.GetAddressOf()); context_->PSSetConstantBuffers(0, 1, constants_.GetAddressOf());
  for (int plane = 0; plane < 2; plane++) {
    ID3D11RenderTargetView* target = plane ? chroma : luma;
    const float half = plane ? .5f : 1.f, black[4] = {plane ? 128 / 255.f : 16 / 255.f, 128 / 255.f, 0, 0};
    // How far apart the looks are: one output pixel, or nothing when the sizes match and every pixel is copied as it is.
    const float wideX = w / (fitW * half), wideY = h / (fitH * half);
    const float constants[4] = {w / source.Width, h / source.Height, wideX > 1.01f ? wideX / source.Width : 0, wideY > 1.01f ? wideY / source.Height : 0};
    context_->UpdateSubresource(constants_.Get(), 0, nullptr, constants, 0, 0);
    const D3D11_VIEWPORT port{left * half, top * half, fitW * half, fitH * half, 0, 1};
    context_->OMSetRenderTargets(1, &target, nullptr); context_->ClearRenderTargetView(target, black);
    context_->RSSetViewports(1, &port); context_->PSSetShader(plane ? chroma_.Get() : luma_.Get(), nullptr, 0);
    context_->Draw(3, 0);
  }
  ID3D11ShaderResourceView* none = nullptr; context_->PSSetShaderResources(0, 1, &none);
  context_->OMSetRenderTargets(0, nullptr, nullptr);
  return true;
}

bool Converter::ToTexture(const Capture::Frame& frame, ID3D11Texture2D* nv12) {
  ComPtr<ID3D11RenderTargetView> views[2];
  for (int plane = 0; plane < 2; plane++) {
    D3D11_RENDER_TARGET_VIEW_DESC view{}; view.Format = plane ? DXGI_FORMAT_R8G8_UNORM : DXGI_FORMAT_R8_UNORM; view.ViewDimension = D3D11_RTV_DIMENSION_TEXTURE2D;
    if (FAILED(device_->CreateRenderTargetView(nv12, &view, &views[plane]))) return false;
  }
  if (!Draw(frame, views[0].Get(), views[1].Get())) return false;
  context_->Flush();
  return true;
}

bool Converter::ToMemory(const Capture::Frame& frame, BYTE* nv12) {
  for (int plane = 0; plane < 2; plane++) if (!memory_[plane]) {
    D3D11_TEXTURE2D_DESC d{}; d.Width = plane ? width_ / 2 : width_; d.Height = plane ? height_ / 2 : height_; d.MipLevels = d.ArraySize = 1; d.SampleDesc.Count = 1;
    d.Format = plane ? DXGI_FORMAT_R8G8_UNORM : DXGI_FORMAT_R8_UNORM; d.BindFlags = D3D11_BIND_RENDER_TARGET;
    if (FAILED(device_->CreateTexture2D(&d, nullptr, &memory_[plane])) || FAILED(device_->CreateRenderTargetView(memory_[plane].Get(), nullptr, &memoryView_[plane]))) return false;
    d.BindFlags = 0; d.Usage = D3D11_USAGE_STAGING; d.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
    if (FAILED(device_->CreateTexture2D(&d, nullptr, &staging_[plane]))) return false;
  }
  if (!Draw(frame, memoryView_[0].Get(), memoryView_[1].Get())) return false;
  for (int plane = 0; plane < 2; plane++) context_->CopyResource(staging_[plane].Get(), memory_[plane].Get());
  for (int plane = 0; plane < 2; plane++) {
    D3D11_MAPPED_SUBRESOURCE map; if (FAILED(context_->Map(staging_[plane].Get(), 0, D3D11_MAP_READ, 0, &map))) return false;
    for (int y = 0; y < (plane ? height_ / 2 : height_); y++, nv12 += width_) memcpy(nv12, static_cast<const BYTE*>(map.pData) + y * static_cast<size_t>(map.RowPitch), width_);
    context_->Unmap(staging_[plane].Get(), 0);
  }
  return true;
}

// ---------------------------------------------------------------- encoder

VideoEncoder::~VideoEncoder() {
  if (transform_) { transform_->ProcessMessage(MFT_MESSAGE_COMMAND_FLUSH, 0); transform_->ProcessMessage(MFT_MESSAGE_NOTIFY_END_STREAMING, 0); }
  events_.Reset(); slots_.clear(); transform_.Reset();
  if (activate_) activate_->ShutdownObject();
}

bool VideoEncoder::Open(ID3D11Device* device, const VideoSettings& settings, bool hardware) {
  device_ = device; settings_ = settings; hardware_ = hardware;
  if (!converter_.Open(device, settings.width, settings.height)) return false;
  const MFT_REGISTER_TYPE_INFO in{MFMediaType_Video, MFVideoFormat_NV12}, out{MFMediaType_Video, MFVideoFormat_H264};
  IMFActivate** list = nullptr; UINT32 count = 0;
  if (hardware) {
    // Only the encoder that belongs to this graphics card: a Ryzen has a second one of its own.
    ComPtr<IDXGIDevice> dxgi; ComPtr<IDXGIAdapter> adapter; DXGI_ADAPTER_DESC about{};
    if (FAILED(device->QueryInterface(IID_PPV_ARGS(&dxgi))) || FAILED(dxgi->GetAdapter(&adapter)) || FAILED(adapter->GetDesc(&about))) return false;
    ComPtr<IMFAttributes> only; if (FAILED(MFCreateAttributes(&only, 1))) return false;
    only->SetBlob(MFT_ENUM_ADAPTER_LUID, reinterpret_cast<const UINT8*>(&about.AdapterLuid), sizeof(LUID));
    if (FAILED(MFTEnum2(MFT_CATEGORY_VIDEO_ENCODER, MFT_ENUM_FLAG_HARDWARE | MFT_ENUM_FLAG_SORTANDFILTER, &in, &out, only.Get(), &list, &count))) return false;
  } else if (FAILED(MFTEnumEx(MFT_CATEGORY_VIDEO_ENCODER, MFT_ENUM_FLAG_SYNCMFT | MFT_ENUM_FLAG_SORTANDFILTER, &in, &out, &list, &count))) return false;
  bool ready = false;
  for (UINT32 i = 0; i < count; i++) { if (!ready) ready = Setup(list[i], settings); list[i]->Release(); }
  CoTaskMemFree(list);
  return ready;
}

bool VideoEncoder::Setup(IMFActivate* activate, const VideoSettings& s) {
  events_.Reset(); transform_.Reset(); slots_.clear(); async_ = gpu_ = failed_ = drained_ = false; credits_ = 0;
  if (FAILED(activate->ActivateObject(IID_PPV_ARGS(&transform_)))) return false;
  activate_ = activate;
  WCHAR* name = nullptr; UINT32 length = 0;
  if (SUCCEEDED(activate->GetAllocatedString(MFT_FRIENDLY_NAME_Attribute, &name, &length))) name_ = name;
  CoTaskMemFree(name);

  ComPtr<IMFAttributes> attributes;
  if (SUCCEEDED(transform_->GetAttributes(&attributes))) {
    UINT32 async = 0, aware = 0;
    attributes->GetUINT32(MF_TRANSFORM_ASYNC, &async); attributes->GetUINT32(MF_SA_D3D11_AWARE, &aware);
    if (async) { async_ = true; attributes->SetUINT32(MF_TRANSFORM_ASYNC_UNLOCK, TRUE); if (FAILED(transform_.As(&events_))) return false; }
    if (hardware_ && aware) {
      UINT token = 0;
      gpu_ = SUCCEEDED(MFCreateDXGIDeviceManager(&token, &manager_)) && SUCCEEDED(manager_->ResetDevice(device_.Get(), token))
        && SUCCEEDED(transform_->ProcessMessage(MFT_MESSAGE_SET_D3D_MANAGER, reinterpret_cast<ULONG_PTR>(manager_.Get())));
    }
  }

  ComPtr<ICodecAPI> codec; transform_.As(&codec);
  const auto set = [&](const GUID& key, UINT32 value) { VARIANT v; VariantInit(&v); v.vt = VT_UI4; v.ulVal = value; if (codec) codec->SetValue(&key, &v); };   // encoders skip what they don't know
  const auto common = [&](IMFMediaType* type) {
    type->SetGUID(MF_MT_MAJOR_TYPE, MFMediaType_Video); type->SetUINT32(MF_MT_INTERLACE_MODE, MFVideoInterlace_Progressive);
    MFSetAttributeSize(type, MF_MT_FRAME_SIZE, s.width, s.height); MFSetAttributeRatio(type, MF_MT_FRAME_RATE, s.fps, 1); MFSetAttributeRatio(type, MF_MT_PIXEL_ASPECT_RATIO, 1, 1);
    type->SetUINT32(MF_MT_VIDEO_PRIMARIES, MFVideoPrimaries_BT709); type->SetUINT32(MF_MT_TRANSFER_FUNCTION, MFVideoTransFunc_709); type->SetUINT32(MF_MT_YUV_MATRIX, MFVideoTransferMatrix_BT709); type->SetUINT32(MF_MT_VIDEO_NOMINAL_RANGE, MFNominalRange_16_235);
  };
  set(CODECAPI_AVEncCommonRateControlMode, eAVEncCommonRateControlMode_PeakConstrainedVBR);
  set(CODECAPI_AVEncCommonMeanBitRate, static_cast<UINT32>(s.bitrate));
  set(CODECAPI_AVEncCommonMaxBitRate, static_cast<UINT32>(s.bitrate * 3 / 2));
  set(CODECAPI_AVEncMPVGOPSize, s.fps);              // a key picture every second: clips can start at any of them
  set(CODECAPI_AVEncMPVDefaultBPictureCount, 0);
  if (!hardware_) set(CODECAPI_AVEncCommonQualityVsSpeed, 0);

  ComPtr<IMFMediaType> out, in;
  if (FAILED(MFCreateMediaType(&out)) || FAILED(MFCreateMediaType(&in))) return false;
  common(out.Get()); out->SetGUID(MF_MT_SUBTYPE, MFVideoFormat_H264); out->SetUINT32(MF_MT_AVG_BITRATE, static_cast<UINT32>(s.bitrate)); out->SetUINT32(MF_MT_MPEG2_PROFILE, eAVEncH264VProfile_High);
  if (FAILED(transform_->SetOutputType(0, out.Get(), 0))) return false;
  common(in.Get()); in->SetGUID(MF_MT_SUBTYPE, MFVideoFormat_NV12); in->SetUINT32(MF_MT_DEFAULT_STRIDE, s.width);
  if (FAILED(transform_->SetInputType(0, in.Get(), 0))) { in->DeleteItem(MF_MT_DEFAULT_STRIDE); if (FAILED(transform_->SetInputType(0, in.Get(), 0))) return false; }
  set(CODECAPI_AVEncMPVGOPSize, s.fps);              // some encoders only take it now

  if (gpu_ && !FreeSlot()) { gpu_ = false; if (FAILED(transform_->ProcessMessage(MFT_MESSAGE_SET_D3D_MANAGER, 0))) return false; }
  return SUCCEEDED(transform_->ProcessMessage(MFT_MESSAGE_NOTIFY_BEGIN_STREAMING, 0)) && SUCCEEDED(transform_->ProcessMessage(MFT_MESSAGE_NOTIFY_START_OF_STREAM, 0));
}

// A texture the encoder is finished with. It holds on to the sample for as long as it needs it.
VideoEncoder::Slot* VideoEncoder::FreeSlot() {
  const auto holders = [](IUnknown* object) { object->AddRef(); return object->Release(); };
  for (Slot& s : slots_) if (holders(s.sample.Get()) == 1 && holders(s.buffer.Get()) == 2) return &s;
  if (slots_.size() >= 10) return nullptr;
  Slot s;
  D3D11_TEXTURE2D_DESC d{}; d.Width = settings_.width; d.Height = settings_.height; d.MipLevels = d.ArraySize = 1; d.SampleDesc.Count = 1; d.Format = DXGI_FORMAT_NV12;
  d.BindFlags = D3D11_BIND_RENDER_TARGET | D3D11_BIND_VIDEO_ENCODER;
  if (FAILED(device_->CreateTexture2D(&d, nullptr, &s.texture))) { d.BindFlags = D3D11_BIND_RENDER_TARGET; if (FAILED(device_->CreateTexture2D(&d, nullptr, &s.texture))) return nullptr; }
  if (FAILED(MFCreateDXGISurfaceBuffer(__uuidof(ID3D11Texture2D), s.texture.Get(), 0, FALSE, &s.buffer)) || FAILED(MFCreateSample(&s.sample)) || FAILED(s.sample->AddBuffer(s.buffer.Get()))) return nullptr;
  ComPtr<IMF2DBuffer> flat; DWORD size = 0;
  if (SUCCEEDED(s.buffer.As(&flat)) && SUCCEEDED(flat->GetContiguousLength(&size))) s.buffer->SetCurrentLength(size);
  slots_.push_back(std::move(s));
  return &slots_.back();
}

bool VideoEncoder::Encode(const Capture::Frame& frame, long long pts) {
  if (failed_ || (async_ && credits_ < 1)) return false;
  ComPtr<IMFSample> sample;
  if (gpu_) {
    Slot* slot = FreeSlot(); if (!slot) return false;
    if (!converter_.ToTexture(frame, slot->texture.Get())) { failed_ = true; return false; }
    sample = slot->sample;
  } else {
    const DWORD size = settings_.width * settings_.height * 3 / 2;
    ComPtr<IMFMediaBuffer> buffer; BYTE* bytes = nullptr;
    if (FAILED(MFCreateMemoryBuffer(size, &buffer)) || FAILED(MFCreateSample(&sample)) || FAILED(buffer->Lock(&bytes, nullptr, nullptr))) { failed_ = true; return false; }
    const bool drawn = converter_.ToMemory(frame, bytes);
    buffer->Unlock(); buffer->SetCurrentLength(size); sample->AddBuffer(buffer.Get());
    if (!drawn) { failed_ = true; return false; }
  }
  sample->SetSampleTime(pts); sample->SetSampleDuration(10000000 / settings_.fps);
  const HRESULT result = transform_->ProcessInput(0, sample.Get(), 0);
  if (result == MF_E_NOTACCEPTING) return false;
  if (FAILED(result)) { failed_ = true; return false; }
  if (async_) credits_--;
  return true;
}

bool VideoEncoder::Read(const Sink& sink) {
  MFT_OUTPUT_STREAM_INFO info{}; transform_->GetOutputStreamInfo(0, &info);
  MFT_OUTPUT_DATA_BUFFER out{}; ComPtr<IMFSample> own;
  if (!(info.dwFlags & (MFT_OUTPUT_STREAM_PROVIDES_SAMPLES | MFT_OUTPUT_STREAM_CAN_PROVIDE_SAMPLES))) {
    ComPtr<IMFMediaBuffer> buffer;
    if (FAILED(MFCreateSample(&own)) || FAILED(MFCreateMemoryBuffer(std::max<DWORD>(info.cbSize, settings_.width * settings_.height * 3 / 2), &buffer))) { failed_ = true; return false; }
    own->AddBuffer(buffer.Get()); out.pSample = own.Get();
  }
  DWORD status = 0;
  const HRESULT result = transform_->ProcessOutput(0, 1, &out, &status);
  if (out.pEvents) out.pEvents->Release();
  ComPtr<IMFSample> sample; if (own) sample = own; else sample.Attach(out.pSample);
  if (result == MF_E_TRANSFORM_NEED_MORE_INPUT) return false;
  if (result == MF_E_TRANSFORM_STREAM_CHANGE) {
    ComPtr<IMFMediaType> type;
    if (FAILED(transform_->GetOutputAvailableType(0, 0, &type)) || FAILED(transform_->SetOutputType(0, type.Get(), 0))) failed_ = true;
    return !failed_ && !async_;
  }
  if (FAILED(result) || !sample) { failed_ = true; return false; }
  LONGLONG pts = 0; sample->GetSampleTime(&pts);
  UINT64 dts = 0; if (FAILED(sample->GetUINT64(MFSampleExtension_DecodeTimestamp, &dts))) dts = pts;
  ComPtr<IMFMediaBuffer> buffer; BYTE* bytes = nullptr; DWORD size = 0;
  if (SUCCEEDED(sample->ConvertToContiguousBuffer(&buffer)) && SUCCEEDED(buffer->Lock(&bytes, nullptr, &size))) { if (size) sink(bytes, size, pts, static_cast<long long>(dts)); buffer->Unlock(); }
  return true;
}

void VideoEncoder::Poll(const Sink& sink) {
  if (failed_) return;
  if (!async_) { while (Read(sink)) {} return; }
  for (ComPtr<IMFMediaEvent> event; SUCCEEDED(events_->GetEvent(MF_EVENT_FLAG_NO_WAIT, &event)); event.Reset()) {
    MediaEventType type = MEUnknown; event->GetType(&type);
    if (type == METransformNeedInput) credits_++;
    else if (type == METransformHaveOutput) Read(sink);
    else if (type == METransformDrainComplete) drained_ = true;
    else if (type == MEError) failed_ = true;
  }
}

void VideoEncoder::Drain(const Sink& sink) {
  if (failed_ || !transform_) return;
  transform_->ProcessMessage(MFT_MESSAGE_NOTIFY_END_OF_STREAM, 0); transform_->ProcessMessage(MFT_MESSAGE_COMMAND_DRAIN, 0);
  for (int i = 0; i < 100 && !failed_; i++) { Poll(sink); if (!async_ || drained_) break; Sleep(5); }
}
