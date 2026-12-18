package service

import (
	"bytes"
	"context"
	"errors"
	"image"
	"image/color"
	"image/gif"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/Chanzhaoyu/i-navigation/internal/config"
)

func requireGifsicle(t *testing.T) string {
	t.Helper()
	path, err := exec.LookPath("gifsicle")
	if err != nil {
		t.Skip("gifsicle not installed; install with brew install gifsicle or apt-get install gifsicle")
	}
	return path
}

func newTestGIFService(gifsiclePath string) *CompressService {
	return NewCompressService(&config.Config{
		GifsiclePath:      gifsiclePath,
		GIFMaxUploadBytes: 30 << 20,
		GIFMaxDimension:   4096,
		GIFMaxFrames:      2000,
		GIFTimeout:        30 * time.Second,
		GIFMaxConcurrency: 1,
	})
}

func makeTestGIF(t *testing.T, width, height, frameCount int) []byte {
	t.Helper()
	palette := make(color.Palette, 256)
	for i := range palette {
		palette[i] = color.RGBA{R: uint8(i), G: uint8(255 - i), B: uint8((i * 37) % 256), A: 255}
	}
	animation := &gif.GIF{LoopCount: 0}
	seed := uint32(1)
	for frame := 0; frame < frameCount; frame++ {
		img := image.NewPaletted(image.Rect(0, 0, width, height), palette)
		for y := 0; y < height; y++ {
			for x := 0; x < width; x++ {
				seed = seed*1664525 + 1013904223
				idx := uint8((x*3 + y*5 + frame*17 + int((seed>>24)&0x3f)) % 256)
				img.SetColorIndex(x, y, idx)
			}
		}
		animation.Image = append(animation.Image, img)
		animation.Delay = append(animation.Delay, 10)
		animation.Disposal = append(animation.Disposal, gif.DisposalNone)
	}
	var buffer bytes.Buffer
	if err := gif.EncodeAll(&buffer, animation); err != nil {
		t.Fatalf("encode test gif: %v", err)
	}
	return buffer.Bytes()
}

func TestNormalizeGIFOptions(t *testing.T) {
	valid := GIFCompressOptions{Colors: 128, Lossy: 80, Width: 480, Height: 360}
	if got, err := normalizeGIFOptions(valid, 4096); err != nil || got != valid {
		t.Fatalf("valid options = %#v, %v", got, err)
	}
	if _, err := normalizeGIFOptions(GIFCompressOptions{Colors: 2, Lossy: 0, Width: 0, Height: 0}, 4096); err != nil {
		t.Fatalf("boundary options rejected: %v", err)
	}
	if _, err := normalizeGIFOptions(GIFCompressOptions{Colors: 256, Lossy: 200, Width: 4096, Height: 4096}, 4096); err != nil {
		t.Fatalf("boundary options rejected: %v", err)
	}
	for _, options := range []GIFCompressOptions{
		{Colors: 1, Lossy: 80},
		{Colors: 257, Lossy: 80},
		{Colors: 128, Lossy: -1},
		{Colors: 128, Lossy: 201},
		{Colors: 128, Lossy: 80, Width: -1},
		{Colors: 128, Lossy: 80, Width: 4097},
		{Colors: 128, Lossy: 80, Height: -1},
		{Colors: 128, Lossy: 80, Height: 4097},
	} {
		if _, err := normalizeGIFOptions(options, 4096); err == nil {
			t.Fatalf("expected %#v to fail", options)
		}
	}
}

func TestGIFCompressArgs(t *testing.T) {
	args := strings.Join(gifCompressArgs("in.gif", "out.gif", GIFCompressOptions{Colors: 128, Lossy: 80, Width: 480}), " ")
	for _, want := range []string{"-O3", "--lossy=80", "--colors=128", "--resize-fit 480x", "in.gif -o out.gif"} {
		if !strings.Contains(args, want) {
			t.Fatalf("args %q missing %q", args, want)
		}
	}
	fit := strings.Join(gifCompressArgs("in.gif", "out.gif", GIFCompressOptions{Colors: 128, Width: 480, Height: 360}), " ")
	if !strings.Contains(fit, "--resize-fit 480x360") {
		t.Fatalf("fit args %q missing --resize-fit 480x360", fit)
	}
	heightOnly := strings.Join(gifCompressArgs("in.gif", "out.gif", GIFCompressOptions{Colors: 128, Height: 360}), " ")
	if !strings.Contains(heightOnly, "--resize-fit x360") {
		t.Fatalf("height-only args %q missing --resize-fit x360", heightOnly)
	}
	plain := strings.Join(gifCompressArgs("in.gif", "out.gif", GIFCompressOptions{Colors: 256, Lossy: 0}), " ")
	if strings.Contains(plain, "--lossy") || strings.Contains(plain, "--resize-fit") {
		t.Fatalf("unexpected optional args in %q", plain)
	}
	if !strings.Contains(plain, "--colors=256") {
		t.Fatalf("colors missing in %q", plain)
	}
}

func TestCompressGIFKeepsAnimation(t *testing.T) {
	path := requireGifsicle(t)
	svc := newTestGIFService(path)
	input := makeTestGIF(t, 160, 120, 6)
	result, err := svc.CompressGIF(context.Background(), bytes.NewReader(input), "demo.gif", GIFCompressOptions{
		Colors: 128,
		Lossy:  80,
		Width:  0,
	})
	if err != nil {
		t.Fatalf("CompressGIF: %v", err)
	}
	defer result.Cleanup()

	if result.OriginalSize != int64(len(input)) {
		t.Fatalf("original size = %d, want %d", result.OriginalSize, len(input))
	}
	if result.Size > result.OriginalSize {
		t.Fatalf("compressed size %d > original %d", result.Size, result.OriginalSize)
	}
	if result.Skipped && result.Size != result.OriginalSize {
		t.Fatalf("skipped result should return original size, got %d", result.Size)
	}
	if result.Filename != "demo.gif" || result.ContentType != "image/gif" {
		t.Fatalf("result metadata = %q, %q", result.Filename, result.ContentType)
	}
	output, err := os.ReadFile(result.Path)
	if err != nil {
		t.Fatal(err)
	}
	decoded, err := gif.DecodeAll(bytes.NewReader(output))
	if err != nil {
		t.Fatalf("decode compressed gif: %v", err)
	}
	if len(decoded.Image) <= 1 {
		t.Fatalf("compressed gif has %d frames, want animation", len(decoded.Image))
	}
}

func TestCompressGIFResizeOnlyShrinks(t *testing.T) {
	path := requireGifsicle(t)
	svc := newTestGIFService(path)
	input := makeTestGIF(t, 80, 60, 3)
	result, err := svc.CompressGIF(context.Background(), bytes.NewReader(input), "wide.gif", GIFCompressOptions{
		Colors: 64,
		Lossy:  0,
		Width:  480,
	})
	if err != nil {
		t.Fatalf("CompressGIF: %v", err)
	}
	defer result.Cleanup()
	if result.Skipped {
		t.Fatalf("expected small gif to be recompressed, got skipped")
	}
	output, err := os.ReadFile(result.Path)
	if err != nil {
		t.Fatal(err)
	}
	config, err := gif.DecodeConfig(bytes.NewReader(output))
	if err != nil {
		t.Fatal(err)
	}
	if config.Width != 80 {
		t.Fatalf("width upscaled to %d, want 80", config.Width)
	}

	shrunk, err := svc.CompressGIF(context.Background(), bytes.NewReader(input), "wide.gif", GIFCompressOptions{
		Colors: 64,
		Lossy:  0,
		Width:  40,
	})
	if err != nil {
		t.Fatalf("CompressGIF shrink: %v", err)
	}
	defer shrunk.Cleanup()
	if shrunk.Skipped {
		t.Fatalf("expected downscaled gif to be recompressed, got skipped")
	}
	shrunkOutput, err := os.ReadFile(shrunk.Path)
	if err != nil {
		t.Fatal(err)
	}
	shrunkConfig, err := gif.DecodeConfig(bytes.NewReader(shrunkOutput))
	if err != nil {
		t.Fatal(err)
	}
	if shrunkConfig.Width != 40 {
		t.Fatalf("width = %d, want 40", shrunkConfig.Width)
	}

	heightShrunk, err := svc.CompressGIF(context.Background(), bytes.NewReader(input), "tall.gif", GIFCompressOptions{
		Colors: 64,
		Lossy:  0,
		Height: 30,
	})
	if err != nil {
		t.Fatalf("CompressGIF height shrink: %v", err)
	}
	defer heightShrunk.Cleanup()
	heightOutput, err := os.ReadFile(heightShrunk.Path)
	if err != nil {
		t.Fatal(err)
	}
	heightConfig, err := gif.DecodeConfig(bytes.NewReader(heightOutput))
	if err != nil {
		t.Fatal(err)
	}
	if heightConfig.Height != 30 || heightConfig.Width != 40 {
		t.Fatalf("dimensions = %dx%d, want 40x30", heightConfig.Width, heightConfig.Height)
	}
}

func TestCompressGIFRejectsNonGIF(t *testing.T) {
	svc := &CompressService{}
	for _, input := range [][]byte{
		[]byte("not a gif at all"),
		[]byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'},
		{},
	} {
		_, err := svc.CompressGIF(context.Background(), bytes.NewReader(input), "fake.gif", GIFCompressOptions{
			Colors: 128,
			Lossy:  80,
		})
		if !errors.Is(err, ErrGIFInvalid) {
			t.Fatalf("input %q error = %v, want ErrGIFInvalid", input, err)
		}
	}
}

func TestCompressGIFRejectsOversizedDimensions(t *testing.T) {
	svc := &CompressService{}
	// 宽 5000、高 16 的最小 GIF 头，DecodeConfig 可读取但超过 4096 上限。
	input := []byte{
		'G', 'I', 'F', '8', '9', 'a',
		0x88, 0x13, 0x10, 0x00, 0x00, 0x00, 0x00,
		0x3B,
	}
	_, err := svc.CompressGIF(context.Background(), bytes.NewReader(input), "huge.gif", GIFCompressOptions{
		Colors: 128,
		Lossy:  80,
	})
	if !errors.Is(err, ErrGIFTooLarge) {
		t.Fatalf("error = %v, want ErrGIFTooLarge", err)
	}
}

func TestCompressGIFRejectsTooManyFrames(t *testing.T) {
	svc := &CompressService{gifMaxFrames: 2}
	input := makeTestGIF(t, 20, 20, 3)
	_, err := svc.CompressGIF(context.Background(), bytes.NewReader(input), "frames.gif", GIFCompressOptions{
		Colors: 128,
		Lossy:  80,
	})
	if !errors.Is(err, ErrGIFTooLarge) {
		t.Fatalf("error = %v, want ErrGIFTooLarge", err)
	}
}

func TestCompressGIFUnavailableWhenToolMissing(t *testing.T) {
	svc := newTestGIFService(filepath.Join(t.TempDir(), "missing-gifsicle"))
	status := svc.gifToolStatus(context.Background())
	if status.Available || status.Message == "" {
		t.Fatalf("status = %#v, want unavailable with message", status)
	}
	_, err := svc.CompressGIF(context.Background(), bytes.NewReader(makeTestGIF(t, 20, 20, 2)), "clip.gif", GIFCompressOptions{
		Colors: 128,
		Lossy:  80,
	})
	if !errors.Is(err, ErrGIFUnavailable) {
		t.Fatalf("error = %v, want ErrGIFUnavailable", err)
	}
}

func TestCompressGIFTimeout(t *testing.T) {
	fake := writeFakeGifsicle(t, `#!/bin/sh
case " $* " in
*" --version "*) echo "LCDF Gifsicle 1.100"; exit 0 ;;
*" --help "*) echo "  --lossy[=LOSSINESS]"; exit 0 ;;
esac
sleep 5
`)
	tmpDir := t.TempDir()
	svc := NewCompressService(&config.Config{
		GifsiclePath:      fake,
		CompressTmpDir:    tmpDir,
		GIFMaxUploadBytes: 30 << 20,
		GIFMaxDimension:   4096,
		GIFMaxFrames:      2000,
		GIFTimeout:        100 * time.Millisecond,
		GIFMaxConcurrency: 1,
	})
	started := time.Now()
	_, err := svc.CompressGIF(context.Background(), bytes.NewReader(makeTestGIF(t, 20, 20, 2)), "slow.gif", GIFCompressOptions{
		Colors: 128,
		Lossy:  80,
	})
	if !errors.Is(err, ErrGIFTimeout) {
		t.Fatalf("error = %v, want ErrGIFTimeout", err)
	}
	if elapsed := time.Since(started); elapsed > 3*time.Second {
		t.Fatalf("timeout took too long: %s", elapsed)
	}
	entries, err := os.ReadDir(tmpDir)
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != 0 {
		t.Fatalf("temp dir not cleaned after timeout: %v", entries)
	}
}

func TestCompressGIFRejectsWhenBusy(t *testing.T) {
	svc := &CompressService{gifSlots: make(chan struct{}, 1)}
	svc.gifSlots <- struct{}{}
	_, err := svc.CompressGIF(context.Background(), bytes.NewReader(makeTestGIF(t, 10, 10, 2)), "clip.gif", GIFCompressOptions{
		Colors: 128,
		Lossy:  80,
	})
	if !errors.Is(err, ErrGIFBusy) {
		t.Fatalf("error = %v, want ErrGIFBusy", err)
	}
}

func writeFakeGifsicle(t *testing.T, script string) string {
	t.Helper()
	if os.PathSeparator == '\\' {
		t.Skip("fake gifsicle helper uses a POSIX shell script")
	}
	path := filepath.Join(t.TempDir(), "gifsicle")
	if err := os.WriteFile(path, []byte(script), 0o755); err != nil {
		t.Fatal(err)
	}
	return path
}

const fakeGifsicleCopyOutput = `#!/bin/sh
case " $* " in
*" --version "*) echo "LCDF Gifsicle 1.100"; exit 0 ;;
*" --help "*) echo "  --lossy[=LOSSINESS]"; exit 0 ;;
esac
out=""
prev=""
for arg in "$@"; do
  if [ "$prev" = "-o" ]; then out="$arg"; fi
  prev="$arg"
done
cp "$FAKE_GIF_OUTPUT" "$out"
`

func TestCompressGIFFallsBackWhenLarger(t *testing.T) {
	fake := writeFakeGifsicle(t, fakeGifsicleCopyOutput)
	small := makeTestGIF(t, 32, 24, 2)
	big := makeTestGIF(t, 160, 120, 6)
	bigPath := filepath.Join(t.TempDir(), "big.gif")
	if err := os.WriteFile(bigPath, big, 0o644); err != nil {
		t.Fatal(err)
	}
	t.Setenv("FAKE_GIF_OUTPUT", bigPath)

	svc := newTestGIFService(fake)
	result, err := svc.CompressGIF(context.Background(), bytes.NewReader(small), "small.gif", GIFCompressOptions{
		Colors: 128,
		Lossy:  80,
	})
	if err != nil {
		t.Fatalf("CompressGIF: %v", err)
	}
	defer result.Cleanup()
	if !result.Skipped {
		t.Fatalf("expected Skipped=true when output is larger")
	}
	if result.Size != int64(len(small)) || result.OriginalSize != int64(len(small)) {
		t.Fatalf("sizes = %d/%d, want %d", result.Size, result.OriginalSize, len(small))
	}
	output, err := os.ReadFile(result.Path)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(output, small) {
		t.Fatalf("skipped result should return original file bytes")
	}
}

func TestCompressGIFIgnoresLossyWhenUnsupported(t *testing.T) {
	script := `#!/bin/sh
case " $* " in
*" --version "*) echo "LCDF Gifsicle 1.90"; exit 0 ;;
*" --help "*) echo "  --colors N"; exit 0 ;;
*" --lossy="*) echo "unsupported --lossy" >&2; exit 1 ;;
esac
out=""
prev=""
for arg in "$@"; do
  if [ "$prev" = "-o" ]; then out="$arg"; fi
  prev="$arg"
done
cp "$FAKE_GIF_OUTPUT" "$out"
`
	fake := writeFakeGifsicle(t, script)
	small := makeTestGIF(t, 32, 24, 2)
	input := makeTestGIF(t, 160, 120, 6)
	smallPath := filepath.Join(t.TempDir(), "small.gif")
	if err := os.WriteFile(smallPath, small, 0o644); err != nil {
		t.Fatal(err)
	}
	t.Setenv("FAKE_GIF_OUTPUT", smallPath)

	svc := newTestGIFService(fake)
	status := svc.gifToolStatus(context.Background())
	if !status.Available || status.LossySupported {
		t.Fatalf("fake tool status = %#v", status)
	}
	result, err := svc.CompressGIF(context.Background(), bytes.NewReader(input), "clip.gif", GIFCompressOptions{
		Colors: 128,
		Lossy:  80,
	})
	if err != nil {
		t.Fatalf("CompressGIF should ignore --lossy: %v", err)
	}
	defer result.Cleanup()
	if result.Skipped {
		t.Fatalf("expected fake smaller output to be used")
	}
}
