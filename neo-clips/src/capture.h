#pragma once
#include <d3d11_4.h>
#include "common.h"

struct Target { HMONITOR monitor = nullptr; HWND window = nullptr; };   // one of the two

// Pictures of a screen or a window, straight from Windows (Windows.Graphics.Capture). They stay on the graphics card.
class Capture {
 public:
  virtual ~Capture() = default;
  struct Frame { ComPtr<ID3D11Texture2D> texture; int width = 0, height = 0; std::shared_ptr<void> keep; };
  virtual bool Latest(Frame& frame) = 0;     // false until the first picture arrives
  virtual SIZE Size() const = 0;
  virtual bool Closed() const = 0;           // the window is gone
};
std::unique_ptr<Capture> StartCapture(ID3D11Device* device, const Target& target, bool cursor, HRESULT& error);
