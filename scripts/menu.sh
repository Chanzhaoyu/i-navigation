#!/usr/bin/env bash
# make 菜单：方向键上下选择，回车执行，q 退出。由 Makefile 的 menu 目标调用。
set -euo pipefail

if [[ ! -t 0 || ! -t 1 ]]; then
  echo "用法：make <目标>。直接运行 make 可选择命令。" >&2
  exit 1
fi

# 每项格式：目标名|说明
TARGETS=(
  "dev|同时启动 Go API（air 热重载）和 Vite"
  "dev-api|只启动带热重载的 Go API"
  "dev-web|只启动 Vite 前端"
  "build|构建前端并编译出带页面的二进制 bin/navigation"
  "build-web|只构建前端（web/dist）"
  "build-windows|交叉编译 Windows 可执行文件 bin/navigation.exe"
  "run|构建后直接运行"
  "package|生成带 ffmpeg 的 Linux 发布包"
  "package-windows|生成带 ffmpeg.exe 的 Windows 发布包"
  "docker|构建 Docker 镜像 navigation:local"
  "test|跑 Go 测试"
  "test-web|跑前端测试"
  "vet|go vet"
  "lint|前端 lint"
  "fmt|go fmt"
  "fmt-check|检查 gofmt"
  "check|全部检查 + 前端构建 + 编译"
  "tidy|go mod tidy"
  "swagger|重新生成 docs/"
)

count=${#TARGETS[@]}
lines=$(( count + 2 )) # 标题 + 空行 + 每项一行
width=0
for item in "${TARGETS[@]}"; do
  t="${item%%|*}"
  if (( ${#t} > width )); then
    width=${#t}
  fi
done

sel=0

render() {
  printf '可用命令（↑↓ 选择，Enter 执行，q 退出）\n\n'
  local i item t d
  for (( i = 0; i < count; i++ )); do
    item="${TARGETS[i]}"
    t="${item%%|*}"
    d="${item#*|}"
    if (( i == sel )); then
      printf '\033[7m > %-*s  %s \033[0m\n' "$width" "$t" "$d"
    else
      printf '   %-*s  %s\n' "$width" "$t" "$d"
    fi
  done
}

clear_menu() {
  printf '\033[%dA\r\033[J' "$lines"
}

saved="$(stty -g)"
cleanup() {
  stty "$saved"
  printf '\033[?25h'
}
trap cleanup EXIT
trap 'exit 130' INT TERM

stty -echo -icanon min 1 time 0
printf '\033[?25l'
render

while true; do
  key=''
  IFS= read -rsn1 key || key=''
  case "$key" in
    '' | $'\n' | $'\r')
      break
      ;;
    q | Q)
      clear_menu
      exit 0
      ;;
    k | K)
      sel=$(( (sel - 1 + count) % count ))
      ;;
    j | J)
      sel=$(( (sel + 1) % count ))
      ;;
    $'\e')
      # 方向键是 ESC [ A/B；单独按 Esc 忽略
      rest=''
      IFS= read -rsn1 -t 1 rest || true
      if [[ "$rest" == '[' ]]; then
        IFS= read -rsn1 -t 1 rest || true
        case "$rest" in
          A) sel=$(( (sel - 1 + count) % count )) ;;
          B) sel=$(( (sel + 1) % count )) ;;
        esac
      fi
      ;;
    *)
      continue
      ;;
  esac
  printf '\033[%dA\r' "$lines"
  render
done

target="${TARGETS[sel]%%|*}"
clear_menu
trap - EXIT
cleanup
echo "执行：make $target"
exec "${MAKE:-make}" "$target"
