package service

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"log/slog"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
)

type VideoCompressOptions struct {
	Quality      int
	Width        int
	Height       int
	FPS          int
	Format       string
	Audio        string
	TrimStart    float64
	TrimDuration float64
}

type CompressedVideo struct {
	Path         string
	Filename     string
	ContentType  string
	OriginalSize int64
	Size         int64
	tempDir      string
}

func (result *CompressedVideo) Cleanup() {
	if result != nil && result.tempDir != "" {
		_ = os.RemoveAll(result.tempDir)
	}
}

type CompressService struct {
	ffmpegPath string
}

func NewCompressService() *CompressService {
	path := strings.TrimSpace(os.Getenv("FFMPEG_PATH"))
	if path == "" {
		path = bundledFFmpegPath()
	}
	return &CompressService{ffmpegPath: path}
}

// bundledFFmpegPath 优先使用与主程序同目录的 ffmpeg，未找到时回退到 PATH。
// 发布包会把 navigation 和 ffmpeg 放在一起，避免服务器还要单独安装。
func bundledFFmpegPath() string {
	executable, err := os.Executable()
	if err != nil {
		return "ffmpeg"
	}
	return ffmpegPathBeside(executable, runtime.GOOS)
}

func ffmpegPathBeside(executable, goos string) string {
	name := "ffmpeg"
	if goos == "windows" {
		name = "ffmpeg.exe"
	}
	candidate := filepath.Join(filepath.Dir(executable), name)
	info, err := os.Stat(candidate)
	if err == nil && !info.IsDir() {
		return candidate
	}
	return "ffmpeg"
}

func (s *CompressService) VideoAvailable() bool {
	_, err := exec.LookPath(s.ffmpegPath)
	return err == nil
}

// CompressVideo 把上传内容写成临时文件，调用 FFmpeg 转码后返回临时输出。
// 调用方负责在响应发送完成后执行 Cleanup。
func (s *CompressService) CompressVideo(ctx context.Context, src io.Reader, inputName string, options VideoCompressOptions) (*CompressedVideo, error) {
	if !s.VideoAvailable() {
		return nil, ErrCompressUnavailable
	}
	options, err := normalizeVideoOptions(options)
	if err != nil {
		return nil, err
	}
	tempDir, err := os.MkdirTemp("", "isee-compress-*")
	if err != nil {
		return nil, fmt.Errorf("创建压缩临时目录: %w", err)
	}
	cleanupOnError := true
	defer func() {
		if cleanupOnError {
			_ = os.RemoveAll(tempDir)
		}
	}()

	inputPath := filepath.Join(tempDir, "input"+safeVideoExtension(inputName))
	input, err := os.Create(inputPath)
	if err != nil {
		return nil, fmt.Errorf("创建视频临时文件: %w", err)
	}
	originalSize, copyErr := io.Copy(input, src)
	closeErr := input.Close()
	if copyErr != nil {
		return nil, fmt.Errorf("保存上传视频: %w", copyErr)
	}
	if closeErr != nil {
		return nil, fmt.Errorf("关闭上传视频: %w", closeErr)
	}
	if originalSize == 0 {
		return nil, fmt.Errorf("%w: 视频文件为空", ErrBadRequest)
	}

	extension, contentType := videoOutputType(options.Format)
	outputPath := filepath.Join(tempDir, "output."+extension)
	args := videoCompressArgs(inputPath, outputPath, options)
	cmd := exec.CommandContext(ctx, s.ffmpegPath, args...)
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		slog.Warn("视频压缩失败", "err", err, "stderr", tail(stderr.String(), 2000))
		return nil, fmt.Errorf("%w: 视频压缩失败，请检查文件格式或编码", ErrBadRequest)
	}
	info, err := os.Stat(outputPath)
	if err != nil {
		return nil, fmt.Errorf("读取压缩结果: %w", err)
	}
	filename := compressedVideoFilename(inputName, extension)
	cleanupOnError = false
	return &CompressedVideo{
		Path:         outputPath,
		Filename:     filename,
		ContentType:  contentType,
		OriginalSize: originalSize,
		Size:         info.Size(),
		tempDir:      tempDir,
	}, nil
}

func normalizeVideoOptions(options VideoCompressOptions) (VideoCompressOptions, error) {
	if options.Quality < 1 || options.Quality > 100 {
		return options, fmt.Errorf("%w: 压缩质量需要在 1–100 之间", ErrBadRequest)
	}
	if options.Width < 0 || options.Width > 7680 {
		return options, fmt.Errorf("%w: 宽度需要在 0–7680 之间", ErrBadRequest)
	}
	if options.Width > 0 && options.Width < 64 {
		return options, fmt.Errorf("%w: 宽度不能小于 64", ErrBadRequest)
	}
	if options.Height < 0 || options.Height > 7680 {
		return options, fmt.Errorf("%w: 高度需要在 0–7680 之间", ErrBadRequest)
	}
	if options.Height > 0 && options.Height < 64 {
		return options, fmt.Errorf("%w: 高度不能小于 64", ErrBadRequest)
	}
	if options.FPS < 0 || options.FPS > 120 {
		return options, fmt.Errorf("%w: 帧率需要在 0–120 之间", ErrBadRequest)
	}
	switch options.Format {
	case "mp4", "webm":
	default:
		return options, fmt.Errorf("%w: 只支持 MP4 或 WebM", ErrBadRequest)
	}
	switch options.Audio {
	case "", "compressed", "high", "mute":
	default:
		return options, fmt.Errorf("%w: 不支持的音频选项", ErrBadRequest)
	}
	if options.TrimStart < 0 || options.TrimStart > 24*60*60 {
		return options, fmt.Errorf("%w: 开始时间不合法", ErrBadRequest)
	}
	if options.TrimDuration < 0 || options.TrimDuration > 24*60*60 {
		return options, fmt.Errorf("%w: 裁剪时长不合法", ErrBadRequest)
	}
	return options, nil
}

func videoCompressArgs(inputPath, outputPath string, options VideoCompressOptions) []string {
	args := []string{
		"-y",
		"-i", inputPath,
		"-map", "0:v:0",
		"-map", "0:a?",
		"-sn",
		"-dn",
		"-map_metadata", "-1",
	}
	if options.TrimStart > 0 {
		args = append(args, "-ss", formatVideoSeconds(options.TrimStart))
	}
	if options.TrimDuration > 0 {
		args = append(args, "-t", formatVideoSeconds(options.TrimDuration))
	}
	if filters := videoFilters(options); len(filters) > 0 {
		args = append(args, "-vf", strings.Join(filters, ","))
	}
	crf := 18 + int(float64(100-options.Quality)*0.22)
	switch options.Format {
	case "webm":
		args = append(args,
			"-c:v", "libvpx-vp9",
			"-crf", strconv.Itoa(crf),
			"-b:v", "0",
			"-deadline", "good",
			"-cpu-used", "2",
			"-row-mt", "1",
		)
		if options.Audio == "mute" {
			args = append(args, "-an")
		} else {
			bitrate := "96k"
			if options.Audio == "high" {
				bitrate = "160k"
			}
			args = append(args, "-c:a", "libopus", "-b:a", bitrate)
		}
	default:
		args = append(args,
			"-c:v", "libx264",
			"-preset", "medium",
			"-crf", strconv.Itoa(crf),
			"-pix_fmt", "yuv420p",
			"-movflags", "+faststart",
		)
		if options.Audio == "mute" {
			args = append(args, "-an")
		} else {
			bitrate := "128k"
			if options.Audio == "high" {
				bitrate = "192k"
			}
			args = append(args, "-c:a", "aac", "-b:a", bitrate)
		}
	}
	return append(args, outputPath)
}

func videoFilters(options VideoCompressOptions) []string {
	filters := make([]string, 0, 2)
	switch {
	case options.Width > 0 && options.Height > 0:
		filters = append(filters, fmt.Sprintf(
			"scale=w='min(%d,iw)':h='min(%d,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
			options.Width,
			options.Height,
		))
	case options.Width > 0:
		filters = append(filters, fmt.Sprintf("scale='min(%d,iw)':-2", options.Width))
	case options.Height > 0:
		filters = append(filters, fmt.Sprintf("scale=-2:'min(%d,ih)'", options.Height))
	}
	if options.FPS > 0 {
		filters = append(filters, fmt.Sprintf("fps=%d", options.FPS))
	}
	return filters
}

func formatVideoSeconds(seconds float64) string {
	return strconv.FormatFloat(seconds, 'f', 3, 64)
}

func safeVideoExtension(name string) string {
	switch strings.ToLower(filepath.Ext(name)) {
	case ".mp4", ".m4v", ".mov", ".webm", ".mkv", ".avi":
		return strings.ToLower(filepath.Ext(name))
	default:
		return ".mp4"
	}
}

func videoOutputType(format string) (extension, contentType string) {
	if format == "webm" {
		return "webm", "video/webm"
	}
	return "mp4", "video/mp4"
}

func compressedVideoFilename(inputName, extension string) string {
	base := strings.TrimSuffix(filepath.Base(inputName), filepath.Ext(inputName))
	if strings.TrimSpace(base) == "" || base == "." {
		base = "video"
	}
	return base + "-compressed." + extension
}

func tail(value string, max int) string {
	value = strings.TrimSpace(value)
	if len(value) <= max {
		return value
	}
	return value[len(value)-max:]
}
