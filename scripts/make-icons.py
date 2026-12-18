"""RepoLens ikonlarını üretir: koyu zemin üzerinde pirinç bir kamera diyaframı (mercek açıklığı).

Altı kanat, ortada koyu altıgen bir açıklık bırakır. Kanatlar iki pirinç tonu arasında
dönüşümlüdür; küçük boyutlarda (16 px) da altın halka + koyu altıgen olarak okunur.

    python scripts/make-icons.py icons
"""
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

S = 1024  # yüksek çözünürlükte çiz, sonra küçült
C = S / 2
INK_TOP = (30, 34, 42, 255)
INK_BOTTOM = (11, 13, 17, 255)
BRASS_LIGHT = (246, 206, 96, 255)
BRASS = (222, 168, 46, 255)
BRONZE = (168, 112, 18, 255)
SEAM = (20, 22, 28, 255)

R_OUT = 392  # dış halka yarıçapı
R_BLADE = 330  # kanatların dış sınırı
R_HOLE = 150  # altıgen açıklığın köşe yarıçapı
TWIST = math.radians(-18)  # altıgenin dönüşü


def gradient(size, top, bottom):
    img = Image.new("RGBA", (size, size))
    d = ImageDraw.Draw(img)
    for y in range(size):
        t = y / (size - 1)
        d.line([(0, y), (size, y)], fill=tuple(int(top[i] * (1 - t) + bottom[i] * t) for i in range(4)))
    return img


def hexagon(r, twist):
    return [(C + r * math.cos(twist + k * math.pi / 3), C + r * math.sin(twist + k * math.pi / 3)) for k in range(6)]


def extend_to_circle(p, q, r):
    """p→q doğrusunu q'nun ötesine, merkezli r yarıçaplı çembere kadar uzatır."""
    dx, dy = q[0] - p[0], q[1] - p[1]
    fx, fy = q[0] - C, q[1] - C
    a = dx * dx + dy * dy
    b = 2 * (fx * dx + fy * dy)
    c = fx * fx + fy * fy - r * r
    t = (-b + math.sqrt(b * b - 4 * a * c)) / (2 * a)
    return (q[0] + t * dx, q[1] + t * dy)


def arc(a_from, a_to, r, steps=48):
    """a_from açısından a_to açısına, kısa yoldan, çember üzerinde noktalar."""
    diff = (a_to - a_from + math.pi) % (2 * math.pi) - math.pi
    return [(C + r * math.cos(a_from + diff * i / steps), C + r * math.sin(a_from + diff * i / steps)) for i in range(steps + 1)]


def angle(p):
    return math.atan2(p[1] - C, p[0] - C)


def render() -> Image.Image:
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.22), fill=255)
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    img.paste(gradient(S, INK_TOP, INK_BOTTOM), (0, 0), mask)

    # Merceğin arkasında yumuşak sıcak ışık
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([C - 430, C - 430, C + 430, C + 430], fill=(246, 196, 70, 70))
    glow = glow.filter(ImageFilter.GaussianBlur(70))
    img = Image.alpha_composite(img, Image.composite(glow, Image.new("RGBA", (S, S)), mask))

    d = ImageDraw.Draw(img)
    # Dış halka: üstte açık, altta koyu pirinç (iki yarım daire + yumuşatma)
    ring = gradient(S, BRASS_LIGHT, BRONZE)
    ring_mask = Image.new("L", (S, S), 0)
    rm = ImageDraw.Draw(ring_mask)
    rm.ellipse([C - R_OUT, C - R_OUT, C + R_OUT, C + R_OUT], fill=255)
    img.paste(ring, (0, 0), ring_mask)
    d.ellipse([C - R_BLADE - 14, C - R_BLADE - 14, C + R_BLADE + 14, C + R_BLADE + 14], fill=SEAM)

    # Kanatlar
    hexa = hexagon(R_HOLE, TWIST)
    ext = [extend_to_circle(hexa[i], hexa[(i + 1) % 6], R_BLADE) for i in range(6)]
    for i in range(6):
        v0, v1 = hexa[i], hexa[(i + 1) % 6]
        e_prev, e_cur = ext[(i - 1) % 6], ext[i]
        poly = [v0, v1, e_cur, *arc(angle(e_cur), angle(e_prev), R_BLADE), v0]
        d.polygon(poly, fill=BRASS if i % 2 else BRASS_LIGHT)
    # Kanat dikişleri
    for i in range(6):
        d.line([hexa[i], hexa[(i + 1) % 6], ext[i]], fill=SEAM, width=14, joint="curve")

    # Açıklık
    d.polygon(hexa, fill=INK_BOTTOM)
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
