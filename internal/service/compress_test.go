package service

import (
	"os"
	"path/filepath"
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
}

func TestCompressedVideoFilename(t *testing.T) {
	if got := compressedVideoFilename("/tmp/demo.mov", "mp4"); got != "demo-compressed.mp4" {
		t.Fatalf("filename = %q", got)
	}
	if got := safeVideoExtension("clip.MKV"); got != ".mkv" {
		t.Fatalf("extension = %q", got)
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
