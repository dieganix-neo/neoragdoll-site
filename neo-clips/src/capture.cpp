#include "capture.h"
#include <windows.graphics.capture.interop.h>
#include <windows.graphics.directx.direct3d11.interop.h>
#include <winrt/base.h>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Foundation.Metadata.h>
#include <winrt/Windows.Graphics.h>
#include <winrt/Windows.Graphics.Capture.h>
#include <winrt/Windows.Graphics.DirectX.h>
#include <winrt/Windows.Graphics.DirectX.Direct3D11.h>
#include <winrt/Windows.Security.Authorization.AppCapabilityAccess.h>

namespace wgc = winrt::Windows::Graphics::Capture;
using winrt::Windows::Foundation::Metadata::ApiInformation;
using winrt::Windows::Graphics::DirectX::DirectXPixelFormat;

namespace {

constexpr int kBuffers = 3;

class ScreenCapture final : public Capture {
  // Kept alive by the callbacks too, which can still be running while the capture is being closed.
  struct Shared {
    std::mutex lock;
    winrt::Windows::Graphics::DirectX::Direct3D11::IDirect3DDevice device{nullptr};
    wgc::Direct3D11CaptureFrame frame{nullptr};
    winrt::Windows::Graphics::SizeInt32 size{};
    std::atomic<bool> closed{false};
  };

 public:
  ScreenCapture(ID3D11Device* device, const Target& target, bool cursor) : shared_(std::make_shared<Shared>()) {
    ComPtr<IDXGIDevice> dxgi; winrt::check_hresult(device->QueryInterface(IID_PPV_ARGS(&dxgi)));
    winrt::com_ptr<::IInspectable> inspectable; winrt::check_hresult(CreateDirect3D11DeviceFromDXGIDevice(dxgi.Get(), inspectable.put()));
    shared_->device = inspectable.as<winrt::Windows::Graphics::DirectX::Direct3D11::IDirect3DDevice>();

    const auto interop = winrt::get_activation_factory<wgc::GraphicsCaptureItem, IGraphicsCaptureItemInterop>();
    if (target.window) winrt::check_hresult(interop->CreateForWindow(target.window, winrt::guid_of<wgc::GraphicsCaptureItem>(), winrt::put_abi(item_)));
    else winrt::check_hresult(interop->CreateForMonitor(target.monitor, winrt::guid_of<wgc::GraphicsCaptureItem>(), winrt::put_abi(item_)));
    shared_->size = item_.Size();
    shared_->size.Width = std::max(1, shared_->size.Width); shared_->size.Height = std::max(1, shared_->size.Height);
    closed_ = item_.Closed(winrt::auto_revoke, [s = shared_](auto&&, auto&&) { s->closed = true; });

    pool_ = wgc::Direct3D11CaptureFramePool::CreateFreeThreaded(shared_->device, DirectXPixelFormat::B8G8R8A8UIntNormalized, kBuffers, shared_->size);
    arrived_ = pool_.FrameArrived(winrt::auto_revoke, [s = shared_](const wgc::Direct3D11CaptureFramePool& pool, auto&&) {
      try {
        const auto frame = pool.TryGetNextFrame(); if (!frame) return;
        const auto size = frame.ContentSize();
        std::lock_guard hold(s->lock);
        const bool resized = size.Width > 0 && size.Height > 0 && (size.Width != s->size.Width || size.Height != s->size.Height);
        s->frame = frame;
        if (resized) { s->size = size; pool.Recreate(s->device, DirectXPixelFormat::B8G8R8A8UIntNormalized, kBuffers, size); }
      } catch (const winrt::hresult_error&) {}      // closing, or the graphics driver restarted
    });

    session_ = pool_.CreateCaptureSession(item_);
    const wchar_t name[] = L"Windows.Graphics.Capture.GraphicsCaptureSession";
    if (ApiInformation::IsPropertyPresent(name, L"IsCursorCaptureEnabled")) session_.IsCursorCaptureEnabled(cursor);
    if (ApiInformation::IsPropertyPresent(name, L"IsBorderRequired")) {     // no yellow frame around the screen (Windows 11)
      try { wgc::GraphicsCaptureAccess::RequestAccessAsync(wgc::GraphicsCaptureAccessKind::Borderless).get(); } catch (const winrt::hresult_error&) {}
      try { session_.IsBorderRequired(false); } catch (const winrt::hresult_error&) {}      // often works even when asking didn't
    }
    if (ApiInformation::IsPropertyPresent(name, L"MinUpdateInterval")) {    // otherwise newer versions stop at 60 a second
      try { session_.MinUpdateInterval(std::chrono::milliseconds(1)); } catch (const winrt::hresult_error&) {}
    }
    session_.StartCapture();
  }

  ~ScreenCapture() override {
    try {
      arrived_.revoke(); closed_.revoke();
      { std::lock_guard hold(shared_->lock); shared_->frame = nullptr; }
      session_.Close(); pool_.Close();
    } catch (const winrt::hresult_error&) {}
  }

  bool Latest(Frame& out) override {
    wgc::Direct3D11CaptureFrame frame{nullptr};
    { std::lock_guard hold(shared_->lock); frame = shared_->frame; }
    if (!frame) return false;
    try {
      const auto size = frame.ContentSize();
      const auto access = frame.Surface().as<::Windows::Graphics::DirectX::Direct3D11::IDirect3DDxgiInterfaceAccess>();
      if (FAILED(access->GetInterface(IID_PPV_ARGS(&out.texture)))) return false;
      out.width = size.Width; out.height = size.Height;
      out.keep = std::make_shared<wgc::Direct3D11CaptureFrame>(frame);      // the texture may be reused once this is let go
      return true;
    } catch (const winrt::hresult_error&) { return false; }
  }
  SIZE Size() const override { std::lock_guard hold(shared_->lock); return {shared_->size.Width, shared_->size.Height}; }
  bool Closed() const override { return shared_->closed; }

 private:
  std::shared_ptr<Shared> shared_;
  wgc::GraphicsCaptureItem item_{nullptr};
  wgc::Direct3D11CaptureFramePool pool_{nullptr};
  wgc::GraphicsCaptureSession session_{nullptr};
  wgc::GraphicsCaptureItem::Closed_revoker closed_;
  wgc::Direct3D11CaptureFramePool::FrameArrived_revoker arrived_;
};

}  // namespace

std::unique_ptr<Capture> StartCapture(ID3D11Device* device, const Target& target, bool cursor, HRESULT& error) {
  try { return std::make_unique<ScreenCapture>(device, target, cursor); }
  catch (const winrt::hresult_error& e) { error = e.code(); return nullptr; }
}
