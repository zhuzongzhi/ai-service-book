# 渲染环境（Windows/Git Bash）：Node + 本地 ffmpeg/ffprobe + 本机 Chrome
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" && pwd)"
export PATH="$ROOT/bin:/d/Program Files/nodejs:$PATH"
export HYPERFRAMES_BROWSER_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe"
