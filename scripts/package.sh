#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET_OS="${TARGET_OS:-linux}"
TARGET_ARCH="${TARGET_ARCH:-amd64}"
FFMPEG_FLAVOR="${FFMPEG_FLAVOR:-gpl}"
FFMPEG_RELEASE_TAG="${FFMPEG_RELEASE_TAG:-autobuild-2026-11-25-12-41}"
FFMPEG_BUILD="${FFMPEG_BUILD:-N-129288-gc81e35cf2b}"
GIFSICLE_VERSION="${GIFSICLE_VERSION:-1.97}"
OUT_DIR="${OUT_DIR:-$ROOT/release}"
CACHE_DIR="${FFMPEG_CACHE_DIR:-$ROOT/tmp/ffmpeg-cache}"
GIFSICLE_CACHE_DIR="${GIFSICLE_CACHE_DIR:-$ROOT/tmp/gifsicle-cache}"

VERSION="${PACKAGE_VERSION:-}"
if [[ -z "$VERSION" ]]; then
  VERSION="$(git -C "$ROOT" describe --tags --always --dirty 2>/dev/null || date +%Y%m%d-%H%M%S)"
fi
VERSION="$(printf '%s' "$VERSION" | tr '/ ' '__')"

case "$TARGET_OS/$TARGET_ARCH" in
  linux/amd64) FFMPEG_ASSET="linux64" ; FFMPEG_EXT="tar.xz" ; FFMPEG_FILE="ffmpeg" ;;
  linux/arm64) FFMPEG_ASSET="linuxarm64" ; FFMPEG_EXT="tar.xz" ; FFMPEG_FILE="ffmpeg" ;;
  windows/amd64) FFMPEG_ASSET="win64" ; FFMPEG_EXT="zip" ; FFMPEG_FILE="ffmpeg.exe" ;;
  windows/arm64) FFMPEG_ASSET="winarm64" ; FFMPEG_EXT="zip" ; FFMPEG_FILE="ffmpeg.exe" ;;
  *) FFMPEG_ASSET="" ; FFMPEG_EXT="" ; FFMPEG_FILE="ffmpeg" ;;
esac

GIFSICLE_ASSET=""
GIFSICLE_FILE=""
case "$TARGET_OS/$TARGET_ARCH" in
  windows/amd64) GIFSICLE_ASSET="win64" ; GIFSICLE_FILE="gifsicle.exe" ;;
  windows/arm64) GIFSICLE_ASSET="winarm64" ; GIFSICLE_FILE="gifsicle.exe" ;;
esac

if [[ -z "${FFMPEG_BIN:-}" && -z "$FFMPEG_ASSET" ]]; then
  echo "没有可用于 $TARGET_OS/$TARGET_ARCH 的内置 FFmpeg 下载。" >&2
  echo "请设置 FFMPEG_BIN=/absolute/path/to/ffmpeg 后再打包。" >&2
  exit 1
fi

sha256_of() {
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  else
    sha256sum "$1" | awk '{print $1}'
  fi
}

REQUIRED_COMMANDS=(go pnpm)
if [[ -z "${FFMPEG_BIN:-}" ]]; then
  REQUIRED_COMMANDS+=(curl)
  if [[ "$FFMPEG_EXT" == "tar.xz" ]]; then
    REQUIRED_COMMANDS+=(tar)
  else
    REQUIRED_COMMANDS+=(unzip)
  fi
fi
if [[ -n "$GIFSICLE_ASSET" && -z "${GIFSICLE_BIN:-}" ]]; then
  REQUIRED_COMMANDS+=(curl unzip)
fi
if [[ "$TARGET_OS" == "linux" ]]; then
  REQUIRED_COMMANDS+=(tar)
fi
if [[ "$TARGET_OS" == "windows" ]]; then
  REQUIRED_COMMANDS+=(zip)
fi

for command in "${REQUIRED_COMMANDS[@]}"; do
  command -v "$command" >/dev/null 2>&1 || {
    echo "缺少依赖命令：$command" >&2
    exit 1
  }
done

STAGE_NAME="isee-navigation-${VERSION}-${TARGET_OS}-${TARGET_ARCH}"
STAGE="$OUT_DIR/$STAGE_NAME"
mkdir -p "$OUT_DIR"
rm -rf "$STAGE"
mkdir -p "$STAGE"

echo "构建前端..."
pnpm --dir "$ROOT/web" install --frozen-lockfile
pnpm --dir "$ROOT/web" build
rm -rf "$ROOT/internal/static/dist"
mkdir -p "$ROOT/internal/static/dist"
cp -R "$ROOT/web/dist/." "$ROOT/internal/static/dist/"

echo "编译 $TARGET_OS/$TARGET_ARCH..."
APP_NAME="navigation"
if [[ "$TARGET_OS" == "windows" ]]; then
  APP_NAME="navigation.exe"
fi
CGO_ENABLED=0 GOOS="$TARGET_OS" GOARCH="$TARGET_ARCH" \
  go -C "$ROOT" build -tags embeddist -trimpath -ldflags="-s -w" \
  -o "$STAGE/$APP_NAME" ./cmd/server

if [[ -n "${FFMPEG_BIN:-}" ]]; then
  if [[ ! -f "$FFMPEG_BIN" ]]; then
    echo "FFMPEG_BIN 不存在：$FFMPEG_BIN" >&2
    exit 1
  fi
  echo "使用指定 FFmpeg：$FFMPEG_BIN"
  cp "$FFMPEG_BIN" "$STAGE/$FFMPEG_FILE"
else
  mkdir -p "$CACHE_DIR"
  ASSET_NAME="ffmpeg-${FFMPEG_BUILD}-${FFMPEG_ASSET}-${FFMPEG_FLAVOR}.${FFMPEG_EXT}"
  ARCHIVE="$CACHE_DIR/$ASSET_NAME"
  URL="${FFMPEG_URL:-https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/${FFMPEG_RELEASE_TAG}/$ASSET_NAME}"
  EXPECTED_SHA="${FFMPEG_SHA256:-}"
  if [[ -n "${FFMPEG_URL:-}" && -z "$EXPECTED_SHA" ]]; then
    echo "使用自定义 FFMPEG_URL 时必须同时设置 FFMPEG_SHA256，避免跳过校验。" >&2
    exit 1
  fi
  # 已知构建的内置校验值；上游 checksums 地址失效时仍可离线/用缓存打包。
  if [[ -z "$EXPECTED_SHA" && -z "${FFMPEG_URL:-}" ]]; then
    case "${FFMPEG_BUILD}/${FFMPEG_ASSET}/${FFMPEG_FLAVOR}" in
      N-129288-gc81e35cf2b/win64/gpl)
        EXPECTED_SHA="ee17bc29170b6f1d6685985260900c57c92967aaaabaf6f2bc8c65b67d76b8c5"
        ;;
    esac
  fi
  if [[ -z "$EXPECTED_SHA" && -z "${FFMPEG_URL:-}" ]]; then
    CHECKSUMS_URL="${FFMPEG_CHECKSUMS_URL:-https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/${FFMPEG_RELEASE_TAG}/checksums.sha256}"
    if CHECKSUMS="$(curl -fsSL --retry 3 --connect-timeout 20 "$CHECKSUMS_URL" 2>/dev/null)"; then
      EXPECTED_SHA="$(printf '%s\n' "$CHECKSUMS" | awk -v name="$ASSET_NAME" '$2 == name { print $1; exit }')"
      if [[ -z "$EXPECTED_SHA" ]]; then
        echo "没有在 checksums.sha256 中找到 $ASSET_NAME。" >&2
        exit 1
      fi
    elif [[ -f "$ARCHIVE" ]]; then
      echo "无法获取 FFmpeg 校验列表，不能验证本地缓存：$ARCHIVE" >&2
      echo "请设置 FFMPEG_SHA256 后重试，或改用 FFMPEG_BIN。" >&2
      exit 1
    else
      echo "无法获取 FFmpeg 校验列表，且本地没有缓存。" >&2
      echo "请设置 FFMPEG_SHA256、FFMPEG_URL 或 FFMPEG_BIN 后重试。" >&2
      exit 1
    fi
  fi

  if [[ -f "$ARCHIVE" && -n "$EXPECTED_SHA" ]] && [[ "$(sha256_of "$ARCHIVE")" != "$EXPECTED_SHA" ]]; then
    echo "缓存的 FFmpeg 校验失败，重新下载。"
    rm -f "$ARCHIVE"
  fi
  if [[ ! -f "$ARCHIVE" ]]; then
    echo "下载 FFmpeg：$URL"
    PART="$ARCHIVE.part"
    curl -fL --retry 3 --connect-timeout 20 -o "$PART" "$URL"
    mv "$PART" "$ARCHIVE"
  fi

  if [[ -n "$EXPECTED_SHA" ]]; then
    ACTUAL_SHA="$(sha256_of "$ARCHIVE")"
    if [[ "$ACTUAL_SHA" != "$EXPECTED_SHA" ]]; then
      echo "FFmpeg 校验失败：$ACTUAL_SHA" >&2
      exit 1
    fi
  fi

  echo "提取 FFmpeg..."
  if [[ "$FFMPEG_EXT" == "tar.xz" ]]; then
    EXTRACT_DIR="$CACHE_DIR/extract-${FFMPEG_ASSET}"
    rm -rf "$EXTRACT_DIR"
    mkdir -p "$EXTRACT_DIR"
    ENTRY="$(tar -tJf "$ARCHIVE" | awk '/\/bin\/ffmpeg$/ { print; exit }')"
    if [[ -z "$ENTRY" ]]; then
      echo "FFmpeg 压缩包中没有 bin/ffmpeg：$ARCHIVE" >&2
      exit 1
    fi
    tar -xJf "$ARCHIVE" -C "$EXTRACT_DIR" --strip-components=2 "$ENTRY"
    cp "$EXTRACT_DIR/ffmpeg" "$STAGE/$FFMPEG_FILE"
    rm -rf "$EXTRACT_DIR"
  else
    unzip -p "$ARCHIVE" "*/bin/ffmpeg.exe" > "$STAGE/$FFMPEG_FILE"
  fi
fi

if [[ -n "$GIFSICLE_ASSET" ]]; then
  if [[ -n "${GIFSICLE_BIN:-}" ]]; then
    if [[ ! -f "$GIFSICLE_BIN" ]]; then
      echo "GIFSICLE_BIN 不存在：$GIFSICLE_BIN" >&2
      exit 1
    fi
    echo "使用指定 gifsicle：$GIFSICLE_BIN"
    cp "$GIFSICLE_BIN" "$STAGE/$GIFSICLE_FILE"
  else
    mkdir -p "$GIFSICLE_CACHE_DIR"
    ASSET_NAME="gifsicle-${GIFSICLE_VERSION}-${GIFSICLE_ASSET}.zip"
    ARCHIVE="$GIFSICLE_CACHE_DIR/$ASSET_NAME"
    URL="${GIFSICLE_URL:-https://eternallybored.org/misc/gifsicle/releases/$ASSET_NAME}"
    EXPECTED_SHA="${GIFSICLE_SHA256:-}"
    if [[ -z "$EXPECTED_SHA" && -z "${GIFSICLE_URL:-}" ]]; then
      case "${GIFSICLE_VERSION}/${GIFSICLE_ASSET}" in
        1.97/win64) EXPECTED_SHA="bb3ad4e1521a3953152f406eaafabda153fb5986938405860a7e7f12a3d13227" ;;
        1.97/winarm64) EXPECTED_SHA="e368ba04fb4e21b9b40f20927237961ecfb37ec1ae5fb5eb28f37ab36af2d7e9" ;;
      esac
    fi
    if [[ -z "$EXPECTED_SHA" ]]; then
      echo "没有 gifsicle ${GIFSICLE_VERSION} ${GIFSICLE_ASSET} 的内置校验值，请设置 GIFSICLE_SHA256 或 GIFSICLE_BIN。" >&2
      exit 1
    fi

    if [[ -f "$ARCHIVE" && "$(sha256_of "$ARCHIVE")" != "$EXPECTED_SHA" ]]; then
      echo "缓存的 gifsicle 校验失败，重新下载。"
      rm -f "$ARCHIVE"
    fi
    if [[ ! -f "$ARCHIVE" ]]; then
      echo "下载 gifsicle：$URL"
      PART="$ARCHIVE.part"
      curl -fL --retry 3 --connect-timeout 20 -o "$PART" "$URL"
      mv "$PART" "$ARCHIVE"
    fi

    ACTUAL_SHA="$(sha256_of "$ARCHIVE")"
    if [[ "$ACTUAL_SHA" != "$EXPECTED_SHA" ]]; then
      echo "gifsicle 校验失败：$ACTUAL_SHA" >&2
      exit 1
    fi

    echo "提取 gifsicle..."
    if ! unzip -p "$ARCHIVE" "gifsicle.exe" > "$STAGE/$GIFSICLE_FILE"; then
      echo "gifsicle 压缩包中没有 gifsicle.exe：$ARCHIVE" >&2
      exit 1
    fi
    if [[ ! -s "$STAGE/$GIFSICLE_FILE" ]]; then
      echo "提取 gifsicle.exe 失败：$ARCHIVE" >&2
      exit 1
    fi
    unzip -p "$ARCHIVE" "doc/COPYING" > "$STAGE/gifsicle-COPYING.txt" 2>/dev/null || rm -f "$STAGE/gifsicle-COPYING.txt"
  fi
fi

chmod 0755 "$STAGE/$APP_NAME" "$STAGE/$FFMPEG_FILE"
if [[ -n "$GIFSICLE_FILE" ]]; then
  chmod 0755 "$STAGE/$GIFSICLE_FILE"
fi
cp "$ROOT/.env.example" "$STAGE/.env.example"
cp "$ROOT/README.md" "$STAGE/README.md"
if [[ "$TARGET_OS" == "windows" ]]; then
  cp "$ROOT/ecosystem.windows.config.cjs" "$STAGE/ecosystem.windows.config.cjs"
else
  cp "$ROOT/ecosystem.config.cjs" "$STAGE/ecosystem.config.cjs"
fi
if [[ -f "$ROOT/THIRD_PARTY_NOTICES.md" ]]; then
  cp "$ROOT/THIRD_PARTY_NOTICES.md" "$STAGE/THIRD_PARTY_NOTICES.md"
fi

echo "生成发布压缩包..."
ARCHIVE_PATH="$OUT_DIR/$STAGE_NAME"
if [[ "$TARGET_OS" == "windows" ]]; then
  ARCHIVE_PATH="$ARCHIVE_PATH.zip"
  rm -f "$ARCHIVE_PATH"
  (cd "$OUT_DIR" && zip -qr "$(basename "$ARCHIVE_PATH")" "$STAGE_NAME")
else
  ARCHIVE_PATH="$ARCHIVE_PATH.tar.gz"
  rm -f "$ARCHIVE_PATH"
  tar -C "$OUT_DIR" -czf "$ARCHIVE_PATH" "$STAGE_NAME"
fi

ARCHIVE_BASENAME="$(basename "$ARCHIVE_PATH")"
if command -v shasum >/dev/null 2>&1; then
  (cd "$OUT_DIR" && shasum -a 256 "$ARCHIVE_BASENAME" > "$ARCHIVE_BASENAME.sha256")
else
  (cd "$OUT_DIR" && sha256sum "$ARCHIVE_BASENAME" > "$ARCHIVE_BASENAME.sha256")
fi

echo
echo "发布包：$ARCHIVE_PATH"
echo "校验值：$ARCHIVE_PATH.sha256"
du -sh "$ARCHIVE_PATH" "$STAGE/$APP_NAME" "$STAGE/$FFMPEG_FILE"
if [[ -n "$GIFSICLE_FILE" ]]; then
  du -sh "$STAGE/$GIFSICLE_FILE"
fi
