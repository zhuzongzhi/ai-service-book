#!/usr/bin/env bash
# 一键出片：分镜表 → 字幕排期 → 音效提取与混音 → hyperframes 逐帧渲染 → ffmpeg 合成音视频
# 用法：./render.sh <项目目录> [画质 draft|standard|high，默认 high]；质检有 FAIL 时停止，确需跳过用 FORCE=1 ./render.sh …
set -euo pipefail
cd "$(dirname "$0")"
. ./env.sh
PROJECT="${1:-video}"
QUALITY="${2:-high}"
NAME=$(node -e "console.log(require('./$PROJECT/project.json').output)")
TMP="output/.tmp/$PROJECT"
OUT="output/$NAME.mp4"
mkdir -p "$TMP"

# BGM 必须存在（.ncm 先用 scripts/ncm-decode.mjs 解码）
BGM=$(node -e "console.log(require('./$PROJECT/project.json').bgm)")
[ -f "$PROJECT/$BGM" ] || { echo "缺少 BGM：$PROJECT/$BGM"; exit 1; }

node scripts/build-subtitles.mjs "$PROJECT"   # 字幕排期 → schedule.js / 场景时长
node scripts/extract-sfx.mjs "$PROJECT"       # 从合成页面提取音效时间轴
node scripts/qa.mjs "$PROJECT" || { [ "${FORCE:-0}" = 1 ] || { echo "质检未通过：按上面的 FAIL 逐条修改后再出片（确需跳过：FORCE=1 ./render.sh $PROJECT）"; exit 1; }; }
node scripts/mix-audio.mjs "$PROJECT"         # 合成音效 + BGM 混音
(cd "$PROJECT" && npx hyperframes render -q "$QUALITY" -f 30 -o "../$TMP/raw.mp4")
# 视频流直接复制，音频编码为 AAC 192k，moov 前置便于网页/IM 播放
ffmpeg -y -v error -i "$TMP/raw.mp4" -i "$TMP/mix.wav" -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart "$OUT"
rm -rf "$TMP"
ffprobe -v error -show_entries format=duration,size:stream=codec_name,width,height -of default=nw=1 "$OUT"
