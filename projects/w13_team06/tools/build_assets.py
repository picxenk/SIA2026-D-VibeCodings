#!/usr/bin/env python3
"""
가챠 굿즈 GIF → 웹용 애니메이션 WebP 변환기.

사용법:
    python3 tools/build_assets.py              # ~/Downloads 의 GIF 사용
    python3 tools/build_assets.py ./gifs       # 다른 폴더 사용

두 가지 모드:
  cutout : 단색 배경을 지워서 투명하게 (일반 굿즈)
  full   : 배경까지 그림의 일부인 카드형 (전설 '심연')
  tall   : 이미 투명한 세로형 원화 (전설 '리바이')
"""
import os
import sys
from collections import Counter, deque
from PIL import Image, ImageFilter

SRC = os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else "~/Downloads")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "char")

# 배경이 외곽선과 같은 색(검정 배경 + 검정 외곽선)이라 외곽선까지 지워지는 파일들
OUTLINE_FILES = {"cute_pixel_cat.gif"}

JOBS = [
    # 일반 굿즈 (투명 배경)
    dict(src="cute_pixel_cat.gif",       out="cat",      mode="cutout", size=256),
    dict(src="cute_pixel_penguin.gif",   out="penguin",  mode="cutout", size=256),
    dict(src="cute_pixel_duck.gif",      out="duck",     mode="cutout", size=256),
    dict(src="christmas_snowman.gif",    out="snowman",  mode="cutout", size=256),
    dict(src="christmas_polar_bear.gif", out="bear",     mode="cutout", size=256),
    dict(src="halloween_black_cat.gif",  out="blackcat", mode="cutout", size=256),
    dict(src="halloween_ghost.gif",      out="ghost",    mode="cutout", size=256),
    # 전설 카드 (배경 유지, 세로형)
    dict(src="founding_titan_animated_2x.gif", out="titan", mode="full",
         width=384, quality=85),
    # 전설 원화 (이미 투명 배경, 세로형)
    dict(src="levi_refined_cape_hq.gif", out="levi", mode="tall",
         height=480, quality=82),
    # 전설 카드 (배경 유지, 세로형)
    dict(src="rei_stronger_wind_hq.gif", out="rei", mode="full",
         width=288, quality=75),
]


def border_mostly_transparent(px, w, h):
    edge = [(x, 0) for x in range(w)] + [(x, h - 1) for x in range(w)]
    edge += [(0, y) for y in range(h)] + [(w - 1, y) for y in range(h)]
    return sum(1 for x, y in edge if px[x, y][3] < 16) > len(edge) * 0.5


def border_color(px, w, h):
    c = Counter()
    for x in range(w):
        c[px[x, 0][:3]] += 1
        c[px[x, h - 1][:3]] += 1
    for y in range(h):
        c[px[0, y][:3]] += 1
        c[px[w - 1, y][:3]] += 1
    return c.most_common(1)[0][0]


def remove_bg(frame):
    """가장자리에서 시작하는 flood fill 로 배경만 투명하게."""
    im = frame.copy()
    px = im.load()
    w, h = im.size
    if border_mostly_transparent(px, w, h):
        return im, False

    br, bg, bb = border_color(px, w, h)
    dark_bg = max(br, bg, bb) < 50
    if dark_bg:
        def is_bg(p):
            r, g, b, a = p
            return a > 0 and (0.299 * r + 0.587 * g + 0.114 * b) < 78
    else:
        def is_bg(p):
            r, g, b, a = p
            return a > 0 and abs(r - br) + abs(g - bg) + abs(b - bb) < 40

    seen = bytearray(w * h)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            i = y * w + x
            if not seen[i] and is_bg(px[x, y]):
                seen[i] = 1
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            i = y * w + x
            if not seen[i] and is_bg(px[x, y]):
                seen[i] = 1
                q.append((x, y))

    while q:
        x, y = q.popleft()
        r, g, b, _ = px[x, y]
        px[x, y] = (r, g, b, 0)
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h:
                i = ny * w + nx
                if not seen[i] and is_bg(px[nx, ny]):
                    seen[i] = 1
                    q.append((nx, ny))
    return im, True


def add_outline(im, color=(20, 18, 30)):
    w, h = im.size
    grown = im.getchannel("A").filter(ImageFilter.MaxFilter(13))
    o = Image.new("RGBA", (w, h), color + (255,))
    o.putalpha(grown)
    o.alpha_composite(im)
    return o


def process(job):
    src = os.path.join(SRC, job["src"])
    im = Image.open(src)
    n = getattr(im, "n_frames", 1)
    frames, durations = [], []
    lost_outline = False

    for i in range(n):
        im.seek(i)
        durations.append(im.info.get("duration", 90))
        if job["mode"] == "full":
            frames.append(im.convert("RGB"))
            continue
        if job["mode"] == "tall":
            frames.append(im.convert("RGBA"))
            continue
        f, removed = remove_bg(im.convert("RGBA"))
        if removed:
            lost_outline = lost_outline or (job["src"] in OUTLINE_FILES)
        frames.append(f)

    if job["mode"] == "cutout" and lost_outline:
        frames = [add_outline(f) for f in frames]

    if job["mode"] == "full":
        w = job["width"]
        h = round(frames[0].height * w / frames[0].width)
        frames = [f.resize((w, h), Image.LANCZOS) for f in frames]
        kwargs = dict(quality=job.get("quality", 85))
    elif job["mode"] == "tall":
        h = job["height"]
        w = round(frames[0].width * h / frames[0].height)
        frames = [f.resize((w, h), Image.LANCZOS) for f in frames]
        kwargs = dict(quality=job.get("quality", 88))
    else:
        s = job["size"]
        frames = [f.resize((s, s), Image.NEAREST) for f in frames]
        kwargs = dict(lossless=True)

    os.makedirs(OUT, exist_ok=True)
    dest = os.path.join(OUT, job["out"] + ".webp")
    frames[0].save(dest, save_all=True, append_images=frames[1:],
                   duration=durations, loop=0, method=6, **kwargs)
    print(f"  {job['src']:34s} -> {job['out']}.webp  "
          f"({n} frames, {frames[0].size[0]}x{frames[0].size[1]}, "
          f"{os.path.getsize(dest)//1024} KB)")


if __name__ == "__main__":
    print("building assets...")
    for job in JOBS:
        process(job)
    print("done.")
