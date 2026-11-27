package service

import (
	"context"
	"errors"
	"math"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func TestNormalizeVideoOptions(t *testing.T) {
	valid := VideoCompressOptions{Quality: 70, Width: 1280, Format: "mp4"}
	if got, err := normalizeVideoOptions(valid); err != nil || got != valid {
		t.Fatalf("valid options = %#v, %v", got, err)
	}
	for _, options := range []VideoCompressOptions{
		{Quality: 0, Width: 0, Format: "mp4"},
		{Quality: 101, Width: 0, Format: "mp4"},
		{Quality: 70, Width: 10000, Format: "mp4"},
		{Quality: 70, Height: 32, Format: "mp4"},
		{Quality: 70, FPS: 144, Format: "mp4"},
		{Quality: 70, Width: 0, Format: "mov"},
		{Quality: 70, Width: 0, Format: "mp4", Audio: "loud"},
		{Quality: 70, Width: 0, Format: "mp4", TrimStart: -1},
		{Quality: 70, Width: 0, Format: "mp4", TrimStart: math.Inf(1)},
	} {
		if _, err := normalizeVideoOptions(options); err == nil {
			t.Fatalf("expected %#v to fail", options)
		}
	}
}

func TestVideoCompressArgs(t *testing.T) {
	args := strings.Join(videoCompressArgs("in.mp4", "out.mp4", VideoCompressOptions{
		Quality: 70,
		Width:   1280,
		Format:  "mp4",
	}), " ")
	for _, want := range []string{
		"-i in.mp4",
		"scale='min(1280,iw)':-2",
		"-c:v libx264",
		"-crf 24",
		"-map 0:v:0",
		"-map 0:a?",
		"-movflags +faststart",
		"out.mp4",
	} {
		if !strings.Contains(args, want) {
			t.Fatalf("args %q missing %q", args, want)
		}
	}

	webm := strings.Join(videoCompressArgs("in.mp4", "out.webm", VideoCompressOptions{
		Quality: 50,
		Format:  "webm",
	}), " ")
	for _, want := range []string{"-c:v libvpx-vp9", "-c:a libopus", "out.webm"} {
		if !strings.Contains(webm, want) {
			t.Fatalf("webm args %q missing %q", webm, want)
		}
	}

	advanced := strings.Join(videoCompressArgs("in.mp4", "out.mp4", VideoCompressOptions{
		Quality:      80,
		Width:        1920,
		Height:       1080,
		FPS:          30,
		Format:       "mp4",
		Audio:        "mute",
		TrimStart:    3.5,
		TrimDuration: 12.25,
	}), " ")
	for _, want := range []string{
		"force_original_aspect_ratio=decrease",
		"fps=30",
		"-ss 3.500",
		"-t 12.250",
		"-an",
	} {
		if !strings.Contains(advanced, want) {
			t.Fatalf("advanced args %q missing %q", advanced, want)
		}
	}
	if startIndex := strings.Index(advanced, "-ss 3.500"); startIndex < 0 || startIndex > strings.Index(advanced, "-i") {
		t.Fatalf("trim start should be an input seek before -i: %q", advanced)
	}
}

func TestVideoDownloadFilename(t *testing.T) {
	if got := videoDownloadFilename("/tmp/demo.mov", "mp4"); got != "demo.mp4" {
		t.Fatalf("filename = %q", got)
	}
	if got := safeVideoExtension("clip.MKV"); got != ".mkv" {
		t.Fatalf("extension = %q", got)
	}
}

func TestFFmpegVersionSupported(t *testing.T) {
	for _, output := range []string{
		"ffmpeg version 4.4.2 Copyright",
		"ffmpeg version 7.1 Copyright",
		"ffmpeg version n8.1.3 Copyright",
	} {
		if !ffmpegVersionSupported(output) {
			t.Fatalf("version should be supported: %q", output)
		}
	}
	for _, output := range []string{
		"ffmpeg version 4.2.7 Copyright",
		"ffmpeg version 3.4 Copyright",
	} {
		if ffmpegVersionSupported(output) {
			t.Fatalf("version should be rejected: %q", output)
		}
	}
	if !ffmpegVersionSupported("ffmpeg version N-129288-gc81e35cf2b Copyright") {
		t.Fatal("git snapshot version should be treated as current")
	}
}

func TestCompressStatusProbesEncoders(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("test helper uses a POSIX shell script")
	}
	dir := t.TempDir()
	ffmpeg := filepath.Join(dir, "ffmpeg")
	script := `#!/bin/sh
case " $* " in
*" -version "*)
  echo "ffmpeg version 7.1 Copyright"
  exit 0
  ;;
*" -encoders "*)
  echo " V..... libx264              H.264"
  echo " V..... libvpx-vp9           VP9"
  exit 0
  ;;
esac
exit 1
`
	if err := os.WriteFile(ffmpeg, []byte(script), 0o755); err != nil {
		t.Fatal(err)
	}
	status := (&CompressService{ffmpegPath: ffmpeg}).Status(context.Background())
	if !status.Video || !status.Encoders.H264 || !status.Encoders.VP9 {
		t.Fatalf("status = %#v", status)
	}
	if status.MaxUploadBytes != MaxVideoUploadBytes || status.Version == "" {
		t.Fatalf("status metadata = %#v", status)
	}
}

func TestCompressVideoRejectsWhenBusy(t *testing.T) {
	compress := &CompressService{slots: make(chan struct{}, 1)}
	compress.slots <- struct{}{}
	_, err := compress.CompressVideo(
		context.Background(),
		strings.NewReader("not a video"),
		"clip.mp4",
		VideoCompressOptions{Quality: 70, Format: "mp4", Audio: "compressed"},
	)
	if !errors.Is(err, ErrCompressBusy) {
		t.Fatalf("error = %v, want ErrCompressBusy", err)
	}
}

func TestFFmpegPathBeside(t *testing.T) {
	dir := t.TempDir()
	executable := filepath.Join(dir, "navigation")
	if got := ffmpegPathBeside(executable, "linux"); got != "ffmpeg" {
		t.Fatalf("missing bundled ffmpeg should fall back to PATH, got %q", got)
	}

	linuxFFmpeg := filepath.Join(dir, "ffmpeg")
	if err := os.WriteFile(linuxFFmpeg, []byte("binary"), 0o755); err != nil {
		t.Fatal(err)
	}
	if got := ffmpegPathBeside(executable, "linux"); got != linuxFFmpeg {
		t.Fatalf("linux ffmpeg path = %q, want %q", got, linuxFFmpeg)
	}

	windowsExecutable := filepath.Join(dir, "navigation.exe")
	windowsFFmpeg := filepath.Join(dir, "ffmpeg.exe")
	if err := os.WriteFile(windowsFFmpeg, []byte("binary"), 0o755); err != nil {
		t.Fatal(err)
	}
	if got := ffmpegPathBeside(windowsExecutable, "windows"); got != windowsFFmpeg {
		t.Fatalf("windows ffmpeg path = %q, want %q", got, windowsFFmpeg)
	}
}
