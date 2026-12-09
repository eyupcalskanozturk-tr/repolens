"""RepoLens ikonlarını üretir: koyu zemin üzerinde altın mercek (büyüteç) + kod parantezi."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

S = 1024  # yüksek çözünürlükte çiz, sonra küçült
GOLD = (245, 197, 66, 255)
GOLD_DARK = (224, 169, 27, 255)
BG_TOP = (28, 31, 38, 255)
BG_BOTTOM = (12, 13, 16, 255)


def render() -> Image.Image:
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))

    # Dikey gradyanlı yuvarlak köşeli zemin
    grad = Image.new("RGBA", (S, S))
    gd = ImageDraw.Draw(grad)
    for y in range(S):
        t = y / (S - 1)
        gd.line([(0, y), (S, y)], fill=tuple(int(BG_TOP[i] * (1 - t) + BG_BOTTOM[i] * t) for i in range(4)))
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.22), fill=255)
    img.paste(grad, (0, 0), mask)

    # Altın parıltı
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([200, 160, 760, 720], fill=(245, 197, 66, 90))
    glow = glow.filter(ImageFilter.GaussianBlur(90))
    img = Image.alpha_composite(img, Image.composite(glow, Image.new("RGBA", (S, S)), mask))

    d = ImageDraw.Draw(img)
    cx, cy, r, w = 440, 430, 250, 92
    # Sap
    d.line([(cx + 175, cy + 175), (850, 860)], fill=GOLD_DARK, width=150)
    d.ellipse([850 - 75, 860 - 75, 850 + 75, 860 + 75], fill=GOLD_DARK)
    # Mercek halkası
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=GOLD, width=w)
    # İçte "< >" kod parantezi
    k = 26
    d.line([(cx - 40, cy - 85), (cx - 120, cy), (cx - 40, cy + 85)], fill=GOLD, width=k * 2, joint="curve")
    d.line([(cx + 40, cy - 85), (cx + 120, cy), (cx + 40, cy + 85)], fill=GOLD, width=k * 2, joint="curve")
    return img


def main(out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    big = render()
    for size in (16, 32, 48, 128):
        big.resize((size, size), Image.LANCZOS).save(out / f"icon{size}.png", optimize=True)
    big.resize((512, 512), Image.LANCZOS).save(out / "icon512.png", optimize=True)
    print("icons written to", out)


if __name__ == "__main__":
    main(Path(sys.argv[1] if len(sys.argv) > 1 else "icons"))
