# Put finished gear drawings into the app (BRAND.md, "Gear portraits").
# Takes a folder of <gear id>.png drawings and writes, to assets/guitars or assets/gear,
#   <id>.webp        the portrait on its paper, 864x1152
#   <id>-line.webp   the ink alone on clear ground, cropped close, 360x480: a page draws it in its own ink
# Usage: python3 scripts/add-gear-portraits.py <folder>
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageFilter

ASSETS = Path(__file__).resolve().parent.parent / 'assets'

def subject(im):
    """The box around the drawing: whatever is clearly darker than the paper."""
    grey = im.convert('L').filter(ImageFilter.GaussianBlur(1))
    paper = grey.filter(ImageFilter.GaussianBlur(60))
    return ImageChops.subtract(paper, grey).point(lambda p: 255 if p > 34 else 0).getbbox()

def frame(im, fill):
    """Crop to 3:4 around the drawing, so that it takes up `fill` of the picture."""
    l, t, r, b = subject(im)
    h = max((b - t) / fill, (r - l) / fill * 4 / 3)
    h = min(h, im.height, im.width * 4 / 3)
    w = h * 3 / 4
    x = min(max((l + r - w) / 2, 0), im.width - w)
    y = min(max((t + b - h) / 2, 0), im.height - h)
    return im.crop((round(x), round(y), round(x + w), round(y + h)))

def ink(im):
    """The drawing without its paper: how dark it is becomes how solid it is."""
    grey = im.convert('L')
    paper = grey.resize((im.width // 8, im.height // 8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(5)).resize(im.size)
    dark = ImageChops.subtract(paper, grey)
    dark = Image.blend(dark, dark.filter(ImageFilter.MaxFilter(3)), .75)      # a little heavier, so fine lines last when it is shown small
    line = dark.point(lambda p: max(0, min(255, round((p - 30) / 120 * 255))))
    solid = line.filter(ImageFilter.GaussianBlur(9)).point(lambda p: round(255 - .5 * max(0, min(255, (p - 110) * 3))))
    line = ImageChops.multiply(line, solid)                                   # and wide dark areas lighter, so they do not glare
    clear = Image.new('RGBA', im.size)
    clear.putalpha(line)
    return clear

for path in sorted(Path(sys.argv[1]).glob('*.png')):
    guitar = path.stem.startswith('g-')
    im = Image.open(path).convert('RGB')
    out = ASSETS / ('guitars' if guitar else 'gear')
    out.mkdir(exist_ok=True)
    frame(im, .9 if guitar else .74).resize((864, 1152), Image.LANCZOS).save(out / f'{path.stem}.webp', quality=84, method=6)
    ink(frame(im, .96)).resize((360, 480), Image.LANCZOS).save(out / f'{path.stem}-line.webp', quality=80, method=6)
    print(path.stem)
