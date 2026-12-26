"""Makes app.ico from ui/pin.txt: the pin on dark glass, just the pin where there is no room for more. Needs pillow."""
import io, pathlib, struct
from PIL import Image, ImageDraw
here = pathlib.Path(__file__).parent
colours, drawing = [part.split('\n') for part in (here / '../ui/pin.txt').read_text().strip().split('\n\n')]
colours = {line[0]: tuple(bytes.fromhex(line[2:])) + (255,) for line in colours}
pin = Image.new('RGBA', (len(drawing[0]), len(drawing)))
for y, row in enumerate(drawing):
    for x, c in enumerate(row):
        if c in colours: pin.putpixel((x, y), colours[c])

def glass(size):
    big = size * 4; image = Image.new('RGBA', (big, big)); shade = Image.new('RGBA', (big, big))
    stops = [(0, (59, 74, 134)), (.5, (20, 26, 51)), (1, (5, 7, 15))]
    for d in range(2 * big):   # top right to bottom left
        t = d / (2 * big); (a, one), (b, two) = stops[:2] if t < .5 else stops[1:]
        k = (t - a) / (b - a)
        ImageDraw.Draw(shade).line([(big - d, 0), (2 * big - d, big)], fill=tuple(round(p + (q - p) * k) for p, q in zip(one, two)) + (255,), width=3)
    mask = Image.new('L', (big, big)); ImageDraw.Draw(mask).rounded_rectangle((0, 0, big - 1, big - 1), big * .24, fill=255)
    image.paste(shade, (0, 0), mask)
    ImageDraw.Draw(image).rounded_rectangle((big // 64, big // 64, big - 1 - big // 64, big - 1 - big // 64), big * .23, outline=(150, 165, 215, 255), width=max(4, big // 40))
    return image.resize((size, size), Image.LANCZOS)

images = []
for size, scale, back in ((16, 1, False), (24, 1, True), (32, 2, False), (48, 2, True), (64, 3, True), (128, 5, True), (256, 11, True)):
    image = glass(size) if back else Image.new('RGBA', (size, size))
    art = pin.resize((pin.width * scale, pin.height * scale), Image.NEAREST)
    image.alpha_composite(art, ((size - art.width) // 2, (size - art.height) // 2))
    data = io.BytesIO(); image.save(data, 'PNG'); images.append((size, data.getvalue()))
at = 6 + 16 * len(images); head = struct.pack('<3H', 0, 1, len(images))
for size, data in images:
    head += struct.pack('<4B2H2I', size % 256, size % 256, 0, 0, 1, 32, len(data), at); at += len(data)
(here / 'app.ico').write_bytes(head + b''.join(data for _, data in images))
