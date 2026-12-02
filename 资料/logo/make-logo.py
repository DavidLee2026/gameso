"""从 Gemini 原稿重制顶栏徽章。

用法：python3 资料/logo/make-logo.py

原稿是 2048 见方、带白边的方图，存在两个问题：
1. 徽章右缘中段凹进去约 19px，像被咬掉一角；
2. 徽章外缘带一圈 1 到 3px 的浅色抗锯齿毛边，贴到米白顶栏上像一道白缝。

处理顺序：从四边泛洪把浅色（白底、毛边、凹陷）填成徽章绿，
再补成正方形，最后套几何圆角蒙版，保证四条边平直、四个角同半径。
"""

from collections import deque
from pathlib import Path

from PIL import Image, ImageDraw

GREEN = (23, 55, 40)          # 徽章底色，取自原稿
BOX = (364, 344, 1685, 1694)  # 原稿里深色方块的边界
RADIUS_RATIO = 0.119          # 圆角半径占边长比例
OUT_SIZE = 256                # 输出边长，顶栏显示 44px，约 5.8 倍密度

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "gemini-logo-original.jpeg"
TARGET = ROOT.parent.parent / "web" / "assets" / "logo-badge.png"


def pale(pixel, threshold=200):
    r, g, b = pixel[:3]
    return r > threshold and g > threshold and b > threshold


def fill_pale_from_border(image):
    """把从四条边能走到的浅色像素全部换成徽章绿，返回换色数量。"""
    px = image.load()
    w, h = image.size
    seen = bytearray(w * h)
    queue = deque()
    for x in range(w):
        queue.append((x, 0))
        queue.append((x, h - 1))
    for y in range(h):
        queue.append((0, y))
        queue.append((w - 1, y))
    filled = 0
    while queue:
        x, y = queue.popleft()
        if x < 0 or y < 0 or x >= w or y >= h:
            continue
        index = y * w + x
        if seen[index]:
            continue
        seen[index] = 1
        if not pale(px[x, y]):
            continue
        px[x, y] = GREEN
        filled += 1
        queue.extend([(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)])
    return filled


def rounded_mask(size, radius, supersample=4):
    big = supersample
    mask = Image.new("L", (size * big, size * big), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        [0, 0, size * big - 1, size * big - 1], radius=radius * big, fill=255
    )
    return mask.resize((size, size), Image.LANCZOS)


def main():
    badge = Image.open(SOURCE).convert("RGB").crop(BOX)
    filled = fill_pale_from_border(badge)

    # 原稿 1321×1350，补成正方形时左右各留绿边，画面比例不变
    side = badge.size[1]
    canvas = Image.new("RGB", (side, side), GREEN)
    canvas.paste(badge, ((side - badge.size[0]) // 2, 0))

    tile = canvas.convert("RGBA")
    tile.putalpha(rounded_mask(side, int(side * RADIUS_RATIO)))
    out = tile.resize((OUT_SIZE, OUT_SIZE), Image.LANCZOS)
    out = out.quantize(colors=200, method=Image.FASTOCTREE, dither=Image.NONE)
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    out.save(TARGET, optimize=True)
    print(f"填绿 {filled} 像素，输出 {TARGET} {OUT_SIZE}×{OUT_SIZE}")


if __name__ == "__main__":
    main()
