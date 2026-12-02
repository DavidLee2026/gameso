#!/usr/bin/env bash
# 重新生成 README 里的界面截图。
#
# 用法：bash docs/make-screenshots.sh
#
# 依赖：Google Chrome（无头模式）、Python 3 与 Pillow。
# 行为：自动确保本地服务在跑；截主工作台与导出弹窗两张图；
#      裁掉浏览器工具栏、下采样到 1600 宽，覆盖 docs/screenshots/ 下的旧图。

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
PORT="${PAY_PORT:-8787}"
SHOT_WIDTH=1600
CROP_HEIGHT=1600
TMP_DIR="$(mktemp -d)"
TMP_WEB="$ROOT/web/_shot.html"
TMP_MAIN="$ROOT/web/_shot_main.html"
STARTED_SERVER=0

cleanup() {
  rm -f "$TMP_WEB" "$TMP_MAIN"
  rm -rf "$TMP_DIR"
  if [ "$STARTED_SERVER" = "1" ]; then
    kill "$SERVER_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT

if [ ! -x "$CHROME" ]; then
  echo "找不到 Chrome：$CHROME" >&2
  echo "可以用 CHROME=/path/to/chrome bash docs/make-screenshots.sh 指定。" >&2
  exit 1
fi

python3 -c "import PIL" 2>/dev/null || {
  echo "缺少 Pillow，先装：python3 -m pip install pillow" >&2
  exit 1
}

echo "== 检查本地服务 =="
if curl -s -o /dev/null -m 3 "http://127.0.0.1:${PORT}/"; then
  echo "服务已在 ${PORT} 端口运行"
else
  echo "服务未启动，临时起一个"
  PAY_PORT="$PORT" python3 pay/server.py >"$TMP_DIR/server.log" 2>&1 &
  SERVER_PID=$!
  STARTED_SERVER=1
  for _ in $(seq 1 20); do
    sleep 0.5
    curl -s -o /dev/null -m 2 "http://127.0.0.1:${PORT}/" && break
  done
  curl -s -o /dev/null -m 2 "http://127.0.0.1:${PORT}/" || {
    echo "服务起不来，看日志：$TMP_DIR/server.log" >&2
    exit 1
  }
fi

shot() {
  local url="$1"
  local out="$2"
  "$CHROME" \
    --headless \
    --user-data-dir="$TMP_DIR/profile" \
    --no-sandbox \
    --disable-gpu \
    --disable-software-rasterizer \
    --disable-dev-shm-usage \
    --hide-scrollbars \
    --force-device-scale-factor=2 \
    --window-size=1400,900 \
    --virtual-time-budget=4000 \
    --screenshot="$out" \
    "$url" >/dev/null 2>&1
  [ -s "$out" ] || { echo "截图失败：$url" >&2; exit 1; }
}

echo "== 截主工作台 =="
# 临时页：加载后点一次「格挡弹反」，用 0 削波的干净波形做首图，截完即删
python3 - "$TMP_MAIN" <<'PY'
import sys
from pathlib import Path

target = Path(sys.argv[1])
html = Path("web/index.html").read_text(encoding="utf-8")
inject = """<script>
window.addEventListener('load', () => setTimeout(() => {
  const target = [...document.querySelectorAll('.event-item')].find(el => el.textContent.includes('格挡弹反'));
  if (target) target.click();
}, 400));
</script>
</body>"""
target.write_text(html.replace("</body>", inject, 1), encoding="utf-8")
PY
shot "http://127.0.0.1:${PORT}/_shot_main.html" "$TMP_DIR/main.png"
rm -f "$TMP_MAIN"

echo "== 截导出弹窗 =="
# 临时页：先点「格挡弹反」保持 0 削波，再全选 16 个并打开导出弹窗，截完即删
python3 - "$TMP_WEB" <<'PY'
import sys
from pathlib import Path

target = Path(sys.argv[1])
html = Path("web/index.html").read_text(encoding="utf-8")
inject = """<script>
window.addEventListener('load', () => setTimeout(() => {
  const target = [...document.querySelectorAll('.event-item')].find(el => el.textContent.includes('格挡弹反'));
  if (target) target.click();
  setTimeout(() => {
    document.getElementById('batchAgentBtn').click();
    document.getElementById('openExportBtn').click();
  }, 600);
}, 400));
</script>
</body>"""
target.write_text(html.replace("</body>", inject, 1), encoding="utf-8")
PY
shot "http://127.0.0.1:${PORT}/_shot.html" "$TMP_DIR/modal.png"
rm -f "$TMP_WEB"

echo "== 裁切并压缩 =="
python3 - "$TMP_DIR" "$SHOT_WIDTH" "$CROP_HEIGHT" <<'PY'
import sys
from pathlib import Path
from PIL import Image

tmp = Path(sys.argv[1])
width = int(sys.argv[2])
crop_h = int(sys.argv[3])
out = Path("docs/screenshots")
out.mkdir(parents=True, exist_ok=True)

jobs = [(tmp / "main.png", out / "main-workspace.png"),
        (tmp / "modal.png", out / "export-package.png")]

for src, dst in jobs:
    image = Image.open(src).convert("RGB")
    image = image.crop((0, 0, image.width, min(crop_h, image.height)))
    ratio = width / image.width
    image = image.resize((width, int(image.height * ratio)), Image.LANCZOS)
    image.save(dst, "PNG", optimize=True)
    print(f"  {dst}  {image.width}x{image.height}  {dst.stat().st_size // 1024} KB")
PY

echo "== 完成 =="
echo "截图已更新，README 会直接引用新图。"
