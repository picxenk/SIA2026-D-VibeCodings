#!/usr/bin/env python3
"""
새 픽셀 캐릭터를 코드로 직접 그려서 애니메이션 webp 로 저장합니다.
(외부 이미지 없이 32x32 픽셀 그리드를 그린 뒤 8배 확대)

    python3 tools/make_characters.py

결과: assets/char/{slime,mushroom,cloud}.webp  (256x256, 4프레임, 투명 배경)
"""
import math
import os
from PIL import Image, ImageDraw, ImageFilter, ImageChops

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "char")
S = 32          # 작업 해상도
SCALE = 8       # 256x256 으로 확대
INK = (32, 24, 50, 255)


def new():
    return Image.new("RGBA", (S, S), (0, 0, 0, 0))


def outline(im, color=INK, width=1):
    """알파 실루엣 바깥에 1픽셀 외곽선."""
    a = im.getchannel("A")
    grown = a.filter(ImageFilter.MaxFilter(1 + width * 2))
    o = Image.new("RGBA", im.size, color)
    o.putalpha(grown)
    o.alpha_composite(im)
    return o


def shade(im, box, color):
    """사각 영역에 음영/하이라이트 덧칠 (원본 알파 유지)."""
    layer = Image.new("RGBA", im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.rectangle(box, fill=color)
    # 레이어 알파 ∩ 캐릭터 알파 (캐릭터 안쪽에만 칠하기)
    layer.putalpha(ImageChops.multiply(layer.getchannel("A"), im.getchannel("A")))
    im.alpha_composite(layer)
    return im


def face(d, eye_y, eye_xs, blink=False, blush=None, mouth=True, ink=INK):
    for x in eye_xs:
        if blink:
            d.rectangle((x, eye_y + 1, x + 2, eye_y + 1), fill=ink)
        else:
            d.rectangle((x, eye_y, x + 2, eye_y + 3), fill=ink)
            d.point((x, eye_y), fill=(255, 255, 255, 255))
    if blush:
        for x in blush:
            d.rectangle((x, eye_y + 3, x + 2, eye_y + 4), fill=(255, 150, 180, 255))
    if mouth:
        mx = (eye_xs[0] + eye_xs[-1]) // 2
        d.point((mx - 1, eye_y + 5), fill=ink)
        d.point((mx, eye_y + 6), fill=ink)
        d.point((mx + 1, eye_y + 5), fill=ink)


# ---------------------------------------------------------------- 슬라임
def slime(blink=False, dy=0):
    im = new()
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((3, 9 + dy, 28, 28 + dy), radius=10, fill=(111, 227, 180, 255))
    # 아래 그림자
    shade(im, (3, 25 + dy, 28, 28 + dy), (69, 185, 141, 150))
    # 하이라이트 (눈 위쪽으로)
    d.ellipse((6, 11 + dy, 12, 15 + dy), fill=(185, 245, 216, 255))
    d.point((14, 12 + dy), fill=(230, 255, 245, 255))
    face(d, 17 + dy, [10, 19], blink, blush=[6, 23])
    return outline(im)


# ---------------------------------------------------------------- 버섯
def mushroom(blink=False, dy=0):
    im = new()
    d = ImageDraw.Draw(im)
    # 기둥
    d.rounded_rectangle((9, 14 + dy, 23, 29 + dy), radius=5, fill=(255, 230, 199, 255))
    shade(im, (9, 25 + dy, 23, 29 + dy), (233, 196, 160, 170))
    # 갓
    d.ellipse((4, 4 + dy, 28, 20 + dy), fill=(255, 107, 107, 255))
    d.rectangle((4, 15 + dy, 28, 18 + dy), fill=(255, 107, 107, 255))
    # 갓 아래 그늘
    shade(im, (4, 16 + dy, 28, 18 + dy), (206, 74, 74, 210))
    # 흰 점
    for cx, cy, r in ((9, 10, 2), (17, 8, 2), (23, 13, 2)):
        d.ellipse((cx - r, cy - r + dy, cx + r, cy + r + dy), fill=(255, 245, 240, 255))
    # 갓 하이라이트
    d.point((8, 6 + dy), fill=(255, 190, 190, 255))
    face(d, 20 + dy, [12, 18], blink, blush=[9, 22])
    return outline(im)


# ---------------------------------------------------------------- 별
def star(blink=False, dy=0):
    im = new()
    d = ImageDraw.Draw(im)
    cx, cy = 16, 15.5
    pts = []
    for i in range(10):
        ang = -math.pi / 2 + i * math.pi / 5
        r = 14 if i % 2 == 0 else 6.8
        pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r + dy))
    d.polygon(pts, fill=(255, 211, 78, 255))
    # 아래쪽 살짝 그늘
    shade(im, (0, 22 + dy, 32, 32 + dy), (224, 165, 48, 110))
    # 반짝임
    d.point((7, 8 + dy), fill=(255, 249, 205, 255))
    d.point((8, 8 + dy), fill=(255, 249, 205, 255))
    face(d, 14 + dy, [12, 19], blink, blush=None)
    return outline(im)


# ---------------------------------------------------------------- 저장
def build(fn, name):
    frames = [
        fn(blink=False, dy=0),
        fn(blink=False, dy=1),
        fn(blink=True,  dy=0),
        fn(blink=False, dy=1),
    ]
    big = [f.resize((S * SCALE, S * SCALE), Image.NEAREST) for f in frames]
    os.makedirs(OUT, exist_ok=True)
    dest = os.path.join(OUT, name + ".webp")
    big[0].save(dest, save_all=True, append_images=big[1:],
                duration=[220, 140, 180, 140], loop=0, lossless=True, method=6)
    print(f"  {name}.webp  ({os.path.getsize(dest)//1024} KB)")


# ---------------------------------------------------------------- 후광(진화)
def halo():
    """진화한 캐릭터 뒤에 까는 픽셀 후광. 64x64 -> 4배 확대"""
    N = 64
    im = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    px = im.load()
    cx = cy = (N - 1) / 2
    for y in range(N):
        for x in range(N):
            dx, dy = x - cx, y - cy
            r = math.hypot(dx, dy)
            if r < 1e-6:
                ang = 0.0
            else:
                ang = math.atan2(dy, dx)
            # 안쪽 은은한 빛
            if r <= 13:
                a = int(38 * (1 - r / 14))
                if a > 0:
                    px[x, y] = (255, 236, 150, a)
            # 링
            elif 14 <= r < 17:
                px[x, y] = (255, 214, 92, 210)
            # 12갈래 빛줄기
            elif 17 <= r < 28:
                ray = math.cos(ang * 12)
                if ray > 0.86:
                    a = int(230 * (1 - (r - 17) / 12))
                    px[x, y] = (255, 226, 130, max(a, 0))
    out = im.resize((N * 4, N * 4), Image.NEAREST)
    os.makedirs(os.path.join(OUT, "..", "ui"), exist_ok=True)
    dest = os.path.join(OUT, "..", "ui", "halo.png")
    out.save(dest)
    print(f"  halo.png  ({os.path.getsize(dest)//1024} KB)")


if __name__ == "__main__":
    print("drawing characters...")
    build(slime, "slime")
    build(mushroom, "mushroom")
    build(star, "star")
    halo()
    print("done.")
