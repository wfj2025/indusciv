#!/bin/bash
set -e

# Ensure Homebrew (Apple Silicon & Intel) and nvm paths are available when double-clicked from Finder
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.nvm/versions/node/$(ls -1 "$HOME/.nvm/versions/node" 2>/dev/null | tail -n 1)/bin:$PATH"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_DIR=""

if [ -f "$SCRIPT_DIR/web/package.json" ]; then
  REPO_DIR="$SCRIPT_DIR"
elif [ -f "$HOME/Documents/GitHub/indusciv/web/package.json" ]; then
  REPO_DIR="$HOME/Documents/GitHub/indusciv"
elif [ -f "$HOME/Desktop/indusciv/web/package.json" ]; then
  REPO_DIR="$HOME/Desktop/indusciv"
elif [ -f "$HOME/indusciv/web/package.json" ]; then
  REPO_DIR="$HOME/indusciv"
fi

if [ -z "$REPO_DIR" ]; then
  echo "[提示] 未自动找到 indusciv 仓库目录。"
  echo "请把本地 indusciv 文件夹拖入此窗口后按回车："
  read -r INPUT_DIR
  # Strip surrounding quotes/spaces added by Finder drag-and-drop
  REPO_DIR="$(echo "$INPUT_DIR" | sed -e "s/^['\"]//" -e "s/['\"]$//" -e 's/[[:space:]]*$//' -e 's/\\ / /g')"
fi

if [ ! -f "$REPO_DIR/web/package.json" ]; then
  echo "[错误] 无效的仓库路径: $REPO_DIR"
  read -n 1 -s -r -p "按任意键退出..."
  exit 1
fi

cd "$REPO_DIR"
echo "============================================================"
echo "  IndusCiv 启动器 (macOS) | 目录: $REPO_DIR"
echo "============================================================"
echo ""

if command -v git >/dev/null 2>&1; then
  echo "[1/3] 正在从 GitHub 拉取最新代码 (origin/main)..."
  git pull origin main || echo "[警告] git pull 跳过，将使用本地现有代码启动。"
  echo ""
fi

cd "$REPO_DIR/web"
if [ ! -d "node_modules" ]; then
  echo "[2/3] 首次运行，正在安装前端依赖 (npm install)..."
  npm install
  echo ""
else
  echo "[2/3] 前端依赖已就绪。"
fi

echo "[3/3] 正在启动 IndusCiv (端口 5188)..."
echo "      使用期间请保持此终端窗口打开，按 Ctrl+C 可停止服务。"
echo ""

(sleep 2 && open "http://localhost:5188") &
npm run dev -- --port 5188
