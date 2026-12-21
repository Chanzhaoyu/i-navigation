package service

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"log/slog"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/Chanzhaoyu/i-navigation/internal/config"
)

const MaxVideoUploadBytes int64 = 500 << 20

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
	ffmpegPath        string
	gifsiclePath      string
	tempDir           string
	slots             chan struct{}
	gifSlots          chan struct{}
	gifMaxUploadBytes int64
	gifMaxDimension   int
	gifMaxFrames      int
	gifTimeout        time.Duration
	probeMu           sync.Mutex
	probe             CompressStatus
	probeAt           time.Time
	gifProbeMu        sync.Mutex
	gifProbe          GIFToolStatus
	gifProbeAt        time.Time
}

func NewCompressService(cfg *config.Config) *CompressService {
	var ffmpegPath, gifsiclePath, configuredTempDir string
	concurrency := 1
	gifConcurrency := 2
	gifMaxUploadBytes := defaultGIFMaxUploadBytes
	gifMaxDimension := defaultGIFMaxDimension
	gifMaxFrames := defaultGIFMaxFrames
	gifTimeout := defaultGIFTimeout
	if cfg != nil {
		ffmpegPath = strings.TrimSpace(cfg.FFmpegPath)
		gifsiclePath = strings.TrimSpace(cfg.GifsiclePath)
		configuredTempDir = strings.TrimSpace(cfg.CompressTmpDir)
		if cfg.CompressMaxConcurrency >= 1 && cfg.CompressMaxConcurrency <= 8 {
			concurrency = cfg.CompressMaxConcurrency
		}
		if cfg.GIFMaxConcurrency >= 1 && cfg.GIFMaxConcurrency <= 8 {
			gifConcurrency = cfg.GIFMaxConcurrency
		}
		if cfg.GIFMaxUploadBytes > 0 {
			gifMaxUploadBytes = cfg.GIFMaxUploadBytes
		}
		if cfg.GIFMaxDimension > 0 {
			gifMaxDimension = cfg.GIFMaxDimension
		}
		if cfg.GIFMaxFrames > 0 {
			gifMaxFrames = cfg.GIFMaxFrames
		}
		if cfg.GIFTimeout > 0 {
			gifTimeout = cfg.GIFTimeout
		}
	}
	if ffmpegPath == "" {
		ffmpegPath = bundledFFmpegPath()
	}
	if gifsiclePath == "" {
		gifsiclePath = bundledGifsiclePath()
	}
	tempDir := resolveCompressTempDir(configuredTempDir)
	cleanupStaleCompressTempDirs(tempDir, 24*time.Hour)
	svc := &CompressService{
		ffmpegPath:        ffmpegPath,
		gifsiclePath:      gifsiclePath,
		tempDir:           tempDir,
		slots:             make(chan struct{}, concurrency),
		gifSlots:          make(chan struct{}, gifConcurrency),
		gifMaxUploadBytes: gifMaxUploadBytes,
		gifMaxDimension:   gifMaxDimension,
		gifMaxFrames:      gifMaxFrames,
		gifTimeout:        gifTimeout,
	}
	// 启动自检：gifsicle 不可用只警告，不影响服务启动，GIF 接口会返回友好错误。
	if status := svc.gifToolStatus(context.Background()); !status.Available {
		slog.Warn("GIF 压缩不可用：未找到可用的 gifsicle", "message", status.Message, "path", gifsiclePath)
	} else {
		slog.Info("GIF 压缩可用", "gifsicle", status.Version, "lossy", status.LossySupported)
	}
	return svc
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

type CompressEncoders struct {
	H264 bool `json:"h264"`
	VP9  bool `json:"vp9"`
}

type CompressStatus struct {
	Video             bool             `json:"video"`
	Version           string           `json:"version,omitempty"`
	Encoders          CompressEncoders `json:"encoders"`
	MaxUploadBytes    int64            `json:"maxUploadBytes"`
	Message           string           `json:"message,omitempty"`
	GIF               bool             `json:"gif"`
	GIFVersion        string           `json:"gifVersion,omitempty"`
	GIFLossy          bool             `json:"gifLossy"`
	GIFMessage        string           `json:"gifMessage,omitempty"`
	MaxGIFUploadBytes int64            `json:"maxGifUploadBytes"`
}

// Status 检查 FFmpeg 与 gifsicle 是否可用。
// 结果缓存 30 秒，避免每次页面加载都启动多个外部进程。
func (s *CompressService) Status(ctx context.Context) CompressStatus {
	s.probeMu.Lock()
	if s.probeAt.After(time.Now().Add(-30 * time.Second)) {
		status := s.probe
		s.probeMu.Unlock()
		return status
	}
	s.probeMu.Unlock()

	status := s.probeFFmpeg(ctx)
	gif := s.gifToolStatus(ctx)
	status.GIF = gif.Available
	status.GIFVersion = gif.Version
	status.GIFLossy = gif.LossySupported
	status.GIFMessage = gif.Message
	status.MaxGIFUploadBytes = s.maxGIFUploadBytes()
	if ctx.Err() == nil {
		s.probeMu.Lock()
		s.probe = status
		s.probeAt = time.Now()
		s.probeMu.Unlock()
	}
	return status
}

// CompressVideo 把上传内容写成临时文件，调用 FFmpeg 转码后返回临时输出。
// 调用方负责在响应发送完成后执行 Cleanup。
func (s *CompressService) CompressVideo(ctx context.Context, src io.Reader, inputName string, options VideoCompressOptions) (*CompressedVideo, error) {
	return s.compressVideo(ctx, inputName, options, func(inputPath string) (int64, error) {
		input, err := os.Create(inputPath)
		if err != nil {
			return 0, fmt.Errorf("创建视频临时文件: %w", err)
		}
		size, copyErr := io.Copy(input, src)
		closeErr := input.Close()
		if copyErr != nil {
			return 0, fmt.Errorf("保存上传视频: %w", copyErr)
		}
		if closeErr != nil {
			return 0, fmt.Errorf("关闭上传视频: %w", closeErr)
		}
		return size, nil
	})
}

// CompressVideoFromPath 直接接管 multipart 已落盘的临时文件，优先 rename，
// 避免 500MB 视频在系统临时目录里再复制一份。
func (s *CompressService) CompressVideoFromPath(ctx context.Context, inputPath, inputName string, options VideoCompressOptions) (*CompressedVideo, error) {
	return s.compressVideo(ctx, inputName, options, func(destination string) (int64, error) {
		if err := os.Rename(inputPath, destination); err == nil {
			info, statErr := os.Stat(destination)
			if statErr != nil {
				return 0, fmt.Errorf("读取视频临时文件: %w", statErr)
			}
			return info.Size(), nil
		}
		source, err := os.Open(inputPath)
		if err != nil {
			return 0, fmt.Errorf("打开上传的视频: %w", err)
		}
		defer source.Close()
		input, err := os.Create(destination)
		if err != nil {
			return 0, fmt.Errorf("创建视频临时文件: %w", err)
		}
		size, copyErr := io.Copy(input, source)
		closeErr := input.Close()
		if copyErr != nil {
			return 0, fmt.Errorf("保存上传视频: %w", copyErr)
		}
		if closeErr != nil {
			return 0, fmt.Errorf("关闭上传视频: %w", closeErr)
		}
		return size, nil
	})
}

func (s *CompressService) compressVideo(
	ctx context.Context,
	inputName string,
	options VideoCompressOptions,
	writeInput func(string) (int64, error),
) (*CompressedVideo, error) {
	if s.slots != nil {
		select {
		case s.slots <- struct{}{}:
			defer func() { <-s.slots }()
		default:
			return nil, ErrCompressBusy
		}
	}

	status := s.Status(ctx)
	if !status.Video {
		return nil, ErrCompressUnavailable
	}
	options, err := normalizeVideoOptions(options)
	if err != nil {
		return nil, err
	}
	if options.Format == "mp4" && !status.Encoders.H264 {
		return nil, fmt.Errorf("%w: 当前 FFmpeg 未启用 libx264，无法输出 MP4", ErrCompressUnavailable)
	}
	if options.Format == "webm" && !status.Encoders.VP9 {
		return nil, fmt.Errorf("%w: 当前 FFmpeg 未启用 libvpx-vp9，无法输出 WebM", ErrCompressUnavailable)
	}

	tempDir, err := os.MkdirTemp(s.tempDir, "isee-compress-*")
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
	originalSize, err := writeInput(inputPath)
	if err != nil {
		return nil, err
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
	filename := videoDownloadFilename(inputName, extension)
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

func (s *CompressService) probeFFmpeg(ctx context.Context) CompressStatus {
	status := CompressStatus{MaxUploadBytes: MaxVideoUploadBytes}
	if _, err := exec.LookPath(s.ffmpegPath); err != nil {
		status.Message = "服务器未找到 FFmpeg"
		return status
	}
	probeCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	versionOutput, err := exec.CommandContext(probeCtx, s.ffmpegPath, "-hide_banner", "-version").CombinedOutput()
	if err != nil {
		slog.Warn("读取 FFmpeg 版本失败", "err", err, "output", tail(string(versionOutput), 500))
		status.Message = "FFmpeg 无法启动"
		return status
	}
	status.Version = firstLine(string(versionOutput))
	versionSupported := ffmpegVersionSupported(string(versionOutput))

	encoderOutput, err := exec.CommandContext(probeCtx, s.ffmpegPath, "-hide_banner", "-encoders").CombinedOutput()
	if err != nil {
		slog.Warn("读取 FFmpeg 编码器失败", "err", err, "output", tail(string(encoderOutput), 500))
		status.Message = "无法读取 FFmpeg 编码器"
		return status
	}
	encoders := string(encoderOutput)
	status.Encoders.H264 = strings.Contains(encoders, "libx264")
	status.Encoders.VP9 = strings.Contains(encoders, "libvpx-vp9")
	status.Video = versionSupported && (status.Encoders.H264 || status.Encoders.VP9)
	switch {
	case !versionSupported:
		status.Message = "FFmpeg 版本过低，需要 4.4 或更新版本"
	case !status.Encoders.H264 && !status.Encoders.VP9:
		status.Message = "FFmpeg 未启用 libx264 或 libvpx-vp9"
	case !status.Encoders.H264:
		status.Message = "FFmpeg 未启用 libx264，暂时只能输出 WebM"
	case !status.Encoders.VP9:
		status.Message = "FFmpeg 未启用 libvpx-vp9，暂时只能输出 MP4"
	default:
		status.Message = ""
	}
	return status
}

func ffmpegVersionSupported(output string) bool {
	fields := strings.Fields(output)
	for i, field := range fields {
		if field != "version" || i+1 >= len(fields) {
			continue
		}
		token := strings.TrimPrefix(strings.TrimPrefix(fields[i+1], "n"), "N-")
		parts := strings.Split(token, ".")
		if len(parts) < 2 {
			return true
		}
		major, err := strconv.Atoi(parts[0])
		if err != nil {
			return true
		}
		minor, err := strconv.Atoi(parts[1])
		if err != nil {
			return true
		}
		return major > 4 || (major == 4 && minor >= 4)
	}
	return false
}

func firstLine(value string) string {
	value = strings.TrimSpace(value)
	if index := strings.IndexByte(value, '\n'); index >= 0 {
		return strings.TrimSpace(value[:index])
	}
	return value
}

func resolveCompressTempDir(dir string) string {
	if dir == "" {
		return ""
	}
	if err := os.MkdirAll(dir, 0o700); err != nil {
		slog.Warn("无法创建压缩临时目录", "dir", dir, "err", err)
		return ""
	}
	return dir
}

func cleanupStaleCompressTempDirs(base string, maxAge time.Duration) {
	if base == "" {
		base = os.TempDir()
	}
	entries, err := os.ReadDir(base)
	if err != nil {
		return
	}
	cutoff := time.Now().Add(-maxAge)
	for _, entry := range entries {
		name := entry.Name()
		if !entry.IsDir() || (!strings.HasPrefix(name, "isee-compress-") && !strings.HasPrefix(name, "isee-gif-")) {
			continue
		}
		info, err := entry.Info()
		if err == nil && info.ModTime().Before(cutoff) {
			_ = os.RemoveAll(filepath.Join(base, entry.Name()))
		}
	}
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
	if math.IsNaN(options.TrimStart) || math.IsInf(options.TrimStart, 0) ||
		math.IsNaN(options.TrimDuration) || math.IsInf(options.TrimDuration, 0) {
		return options, fmt.Errorf("%w: 裁剪时间不合法", ErrBadRequest)
	}
	return options, nil
}

func videoCompressArgs(inputPath, outputPath string, options VideoCompressOptions) []string {
	args := []string{"-y"}
	if options.TrimStart > 0 {
		args = append(args, "-ss", formatVideoSeconds(options.TrimStart))
	}
	args = append(args,
		"-i", inputPath,
		"-map", "0:v:0",
		"-map", "0:a?",
		"-sn",
		"-dn",
		"-map_metadata", "-1",
	)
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
	extension := strings.ToLower(filepath.Ext(strings.ReplaceAll(name, "\\", "/")))
	switch extension {
	case ".mp4", ".m4v", ".mov", ".webm", ".mkv", ".avi":
		return extension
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

func videoDownloadFilename(inputName, extension string) string {
	name := strings.ReplaceAll(inputName, "\\", "/")
	base := strings.TrimSuffix(filepath.Base(name), filepath.Ext(name))
	if strings.TrimSpace(base) == "" || base == "." {
		base = "video"
	}
	return base + "." + extension
}

func tail(value string, max int) string {
	value = strings.TrimSpace(value)
	if len(value) <= max {
		return value
	}
	return value[len(value)-max:]
}
