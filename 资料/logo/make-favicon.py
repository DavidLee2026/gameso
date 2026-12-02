"""从正式徽章的视觉语言画出页签图标（favicon）。

用法：python3 资料/logo/make-favicon.py

为什么不直接把 256 徽章缩小：16px 下徽章里的 GAMESO 会糊成噪点。
这里只留两个最强识别元素，手柄十字与声波柱，配色沿用徽章。

32 与 16 各按自己的网格画，不做缩放，保证每个像素都落在整数格上。
"""

from pathlib import Path

from PIL import Image, ImageDraw

GREEN = (23, 55, 40)
CREAM = (233, 224, 196)
PEACH = (232, 180, 140)

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT.parent.parent / "web" / "assets"


def draw_32():
    """32px 档：十字加三根声波柱。"""
    im = Image.new("RGB", (32, 32), GREEN)
    d = ImageDraw.Draw(im)
    # 手柄十字，中间挖十字缝，避免看成医疗十字
    d.rectangle([7, 4, 14, 25], fill=CREAM)
    d.rectangle([3, 10, 18, 19], fill=CREAM)
    d.rectangle([10, 7, 11, 22], fill=GREEN)
    d.rectangle([6, 13, 15, 16], fill=GREEN)
    # 声波柱，中间高两边低
    d.rectangle([21, 9, 23, 22], fill=CREAM)
    d.rectangle([25, 12, 27, 19], fill=PEACH)
    d.rectangle([29, 14, 30, 17], fill=PEACH)
    return im


def draw_16():
    """16px 档：只留十字，撑满画布，声波柱在这个尺寸会变成噪点。"""
    im = Image.new("RGB", (16, 16), GREEN)
    d = ImageDraw.Draw(im)
    d.rectangle([5, 2, 10, 13], fill=CREAM)
    d.rectangle([2, 5, 13, 10], fill=CREAM)
    d.rectangle([7, 4, 8, 11], fill=GREEN)
    d.rectangle([4, 7, 11, 8], fill=GREEN)
    return im


def touch_icon():
    """iOS 主屏图标：用完整徽章，压到绿底上，不留透明边。"""
    badge = Image.open(ASSETS / "logo-badge.png").convert("RGBA")
    canvas = Image.new("RGB", (180, 180), GREEN)
    canvas.paste(badge.resize((180, 180), Image.LANCZOS), (0, 0), badge.resize((180, 180), Image.LANCZOS))
    return canvas


def main():
    small, medium = draw_16(), draw_32()
    small.save(ASSETS / "favicon-16.png", optimize=True)
    medium.save(ASSETS / "favicon-32.png", optimize=True)
    medium.save(ASSETS / "favicon.ico", sizes=[(16, 16), (32, 32)])
    touch_icon().save(ASSETS / "apple-touch-icon.png", optimize=True)
    print("已生成 favicon-16.png / favicon-32.png / favicon.ico / apple-touch-icon.png")


if __name__ == "__main__":
    main()
