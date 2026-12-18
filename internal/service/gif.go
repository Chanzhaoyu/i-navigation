package service

import (
	"bufio"
	"bytes"
	"context"
	"errors"
	"fmt"
	"image/gif"
	"io"
	"log/slog"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"
)

const (
	defaultGIFMaxUploadBytes int64 = 30 << 20
	defaultGIFMaxDimension         = 4096
	defaultGIFMaxFrames            = 2000
	defaultGIFTimeout              = 30 * time.Second
)

var errGIFFrameLimit = errors.New("gif frame limit exceeded")

// GIFCompressOptions 是 gifsicle 的压缩参数，均需在调用前校验范围。
type GIFCompressOptions struct {
	Colors int
	Lossy  int
	Width  int
	Height int
}

// CompressedGIF 是压缩结果。Path 指向临时文件，调用方响应结束后必须 Cleanup。
type CompressedGIF struct {
	Path         string
	Filename     string
	ContentType  string
	OriginalSize int64
	Size         int64
	SavedPercent float64
	Skipped      bool
	tempDir      string
}

func (result *CompressedGIF) Cleanup() {
	if result != nil && result.tempDir != "" {
		_ = os.RemoveAll(result.tempDir)
	}
}

// GIFToolStatus 描述 gifsicle 是否可用以及是否支持 --lossy。
type GIFToolStatus struct {
	Available      bool
	Version        string
	LossySupported bool
	Message        string
}

type gifMetadata struct {
	Width  int
	Height int
	Frames int
}

func (s *CompressService) gifsicle() string {
	if path := strings.TrimSpace(s.gifsiclePath); path != "" {
		return path
	}
	return "gifsicle"
}

func (s *CompressService) maxGIFUploadBytes() int64 {
	if s.gifMaxUploadBytes > 0 {
		return s.gifMaxUploadBytes
	}
	return defaultGIFMaxUploadBytes
}

// GIFMaxUploadBytes 供 HTTP 层配置 MaxBytesReader，避免把上限写死在 handler 中。
func (s *CompressService) GIFMaxUploadBytes() int64 {
	return s.maxGIFUploadBytes()
}

func (s *CompressService) gifMaxDimensionValue() int {
	if s.gifMaxDimension > 0 {
		return s.gifMaxDimension
	}
	return defaultGIFMaxDimension
}

func (s *CompressService) gifMaxFramesValue() int {
	if s.gifMaxFrames > 0 {
		return s.gifMaxFrames
	}
	return defaultGIFMaxFrames
}

func (s *CompressService) gifTimeoutValue() time.Duration {
	if s.gifTimeout > 0 {
		return s.gifTimeout
	}
	return defaultGIFTimeout
}

// bundledGifsiclePath 优先使用与主程序同目录的 gifsicle，未找到时回退到 PATH。
func bundledGifsiclePath() string {
	executable, err := os.Executable()
	if err != nil {
		return "gifsicle"
	}
	return gifsiclePathBeside(executable, runtime.GOOS)
}

func gifsiclePathBeside(executable, goos string) string {
	name := "gifsicle"
	if goos == "windows" {
		name = "gifsicle.exe"
	}
	candidate := filepath.Join(filepath.Dir(executable), name)
	info, err := os.Stat(candidate)
	if err == nil && !info.IsDir() {
		return candidate
	}
	return "gifsicle"
}

func (s *CompressService) gifToolStatus(ctx context.Context) GIFToolStatus {
	s.gifProbeMu.Lock()
	if s.gifProbeAt.After(time.Now().Add(-30 * time.Second)) {
		status := s.gifProbe
		s.gifProbeMu.Unlock()
		return status
	}
	s.gifProbeMu.Unlock()

	status := probeGifsicle(ctx, s.gifsicle())
	if ctx.Err() == nil {
		s.gifProbeMu.Lock()
		s.gifProbe = status
		s.gifProbeAt = time.Now()
		s.gifProbeMu.Unlock()
	}
	return status
}

func probeGifsicle(ctx context.Context, path string) GIFToolStatus {
	if strings.ContainsAny(path, `/\`) {
		info, err := os.Stat(path)
		// Windows 的 os.Stat 不会设置 Unix 的 0o111 执行位（普通文件是 0666），
		// 不能按执行位判断；是否真的能运行交给后面的 --version 探测。
		if err != nil || info.IsDir() || (runtime.GOOS != "windows" && info.Mode()&0o111 == 0) {
			return GIFToolStatus{Message: "服务器未找到 gifsicle"}
		}
	} else if _, err := exec.LookPath(path); err != nil {
		return GIFToolStatus{Message: "服务器未找到 gifsicle"}
	}

	probeCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	versionOutput, err := exec.CommandContext(probeCtx, path, "--version").CombinedOutput()
	if err != nil {
		slog.Warn("读取 gifsicle 版本失败", "err", err, "output", tail(string(versionOutput), 500))
		return GIFToolStatus{Message: "gifsicle 无法启动"}
	}
	helpOutput, err := exec.CommandContext(probeCtx, path, "--help").CombinedOutput()
	if err != nil {
		slog.Warn("读取 gifsicle 帮助信息失败", "err", err, "output", tail(string(helpOutput), 500))
		return GIFToolStatus{Message: "无法读取 gifsicle 帮助信息"}
	}
	return GIFToolStatus{
		Available:      true,
		Version:        firstLine(string(versionOutput)),
		LossySupported: strings.Contains(string(helpOutput), "--lossy"),
	}
}

func normalizeGIFOptions(options GIFCompressOptions, maxDimension int) (GIFCompressOptions, error) {
	if options.Colors < 2 || options.Colors > 256 {
		return options, fmt.Errorf("%w: 颜色数需要在 2–256 之间", ErrBadRequest)
	}
	if options.Lossy < 0 || options.Lossy > 200 {
		return options, fmt.Errorf("%w: 有损强度需要在 0–200 之间", ErrBadRequest)
	}
	if maxDimension <= 0 {
		maxDimension = defaultGIFMaxDimension
	}
	if options.Width < 0 || options.Width > maxDimension {
		return options, fmt.Errorf("%w: 最大宽度需要在 0–%d 之间", ErrBadRequest, maxDimension)
	}
	if options.Height < 0 || options.Height > maxDimension {
		return options, fmt.Errorf("%w: 最大高度需要在 0–%d 之间", ErrBadRequest, maxDimension)
	}
	return options, nil
}

func gifResizeFitSpec(width, height int) string {
	widthPart := ""
	if width > 0 {
		widthPart = strconv.Itoa(width)
	}
	heightPart := ""
	if height > 0 {
		heightPart = strconv.Itoa(height)
	}
	return widthPart + "x" + heightPart
}

func gifCompressArgs(inputPath, outputPath string, options GIFCompressOptions) []string {
	args := []string{"-O3"}
	if options.Lossy > 0 {
		args = append(args, fmt.Sprintf("--lossy=%d", options.Lossy))
	}
	args = append(args, fmt.Sprintf("--colors=%d", options.Colors))
	if options.Width > 0 || options.Height > 0 {
		// gifsicle --resize-fit 只缩小不放大，宽高都传 0 时不传缩放参数。
		args = append(args, "--resize-fit", gifResizeFitSpec(options.Width, options.Height))
	}
	return append(args, inputPath, "-o", outputPath)
}

func gifDownloadFilename(inputName string) string {
	name := strings.ReplaceAll(inputName, "\\", "/")
	base := strings.TrimSuffix(filepath.Base(name), filepath.Ext(name))
	if strings.TrimSpace(base) == "" || base == "." {
		base = "animation"
	}
	return base + ".gif"
}

// CompressGIF 把上传内容写入随机临时文件，校验为 GIF 后调用 gifsicle 压缩。
// 压缩结果反而更大时返回原文件并标记 Skipped。
func (s *CompressService) CompressGIF(ctx context.Context, src io.Reader, inputName string, options GIFCompressOptions) (*CompressedGIF, error) {
	if s.gifSlots != nil {
		select {
		case s.gifSlots <- struct{}{}:
			defer func() { <-s.gifSlots }()
		default:
			return nil, ErrGIFBusy
		}
	}

	maxDimension := s.gifMaxDimensionValue()
	options, err := normalizeGIFOptions(options, maxDimension)
	if err != nil {
		return nil, err
	}
	maxUploadBytes := s.maxGIFUploadBytes()
	maxFrames := s.gifMaxFramesValue()

	tempDir, err := os.MkdirTemp(s.tempDir, "isee-gif-*")
	if err != nil {
		return nil, fmt.Errorf("创建 GIF 临时目录: %w", err)
	}
	cleanupOnError := true
	defer func() {
		if cleanupOnError {
			_ = os.RemoveAll(tempDir)
		}
	}()

	inputPath := filepath.Join(tempDir, "input.gif")
	input, err := os.Create(inputPath)
	if err != nil {
		return nil, fmt.Errorf("创建 GIF 临时文件: %w", err)
	}
	originalSize, copyErr := io.Copy(input, io.LimitReader(src, maxUploadBytes+1))
	closeErr := input.Close()
	if copyErr != nil {
		return nil, fmt.Errorf("保存上传 GIF: %w", copyErr)
	}
	if closeErr != nil {
		return nil, fmt.Errorf("关闭上传 GIF: %w", closeErr)
	}
	if originalSize > maxUploadBytes {
		return nil, fmt.Errorf("%w: 超过 %d MB", ErrGIFTooLarge, maxUploadBytes>>20)
	}
	if originalSize == 0 {
		return nil, ErrGIFInvalid
	}

	meta, err := inspectGIFFile(inputPath, maxDimension, maxFrames)
	if err != nil {
		return nil, err
	}

	tool := s.gifToolStatus(ctx)
	if !tool.Available {
		return nil, ErrGIFUnavailable
	}

	effectiveLossy := options.Lossy
	if effectiveLossy > 0 && !tool.LossySupported {
		slog.Warn("当前 gifsicle 不支持 --lossy，已忽略有损压缩参数", "version", tool.Version, "lossy", options.Lossy)
		effectiveLossy = 0
	}

	outputPath := filepath.Join(tempDir, "output.gif")
	args := gifCompressArgs(inputPath, outputPath, GIFCompressOptions{
		Colors: options.Colors,
		Lossy:  effectiveLossy,
		Width:  options.Width,
		Height: options.Height,
	})

	timeout := s.gifTimeoutValue()
	runCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	cmd := exec.CommandContext(runCtx, s.gifsicle(), args...)
	cmd.WaitDelay = time.Second
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	started := time.Now()
	runErr := cmd.Run()
	elapsed := time.Since(started)
	if runErr != nil {
		if errors.Is(runCtx.Err(), context.DeadlineExceeded) || errors.Is(ctx.Err(), context.DeadlineExceeded) {
			slog.Warn("GIF 压缩超时",
				"timeout", timeout.String(),
				"duration", elapsed.Round(time.Millisecond).String(),
				"colors", options.Colors,
				"lossy", effectiveLossy,
				"width", options.Width,
				"height", options.Height,
			)
			return nil, ErrGIFTimeout
		}
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		slog.Warn("GIF 压缩失败",
			"err", runErr,
			"stderr", tail(stderr.String(), 2000),
			"originalSize", originalSize,
			"colors", options.Colors,
			"lossy", effectiveLossy,
			"width", options.Width,
			"height", options.Height,
		)
		return nil, fmt.Errorf("%w: GIF 压缩失败，请检查文件或参数", ErrBadRequest)
	}

	outputInfo, err := os.Stat(outputPath)
	if err != nil {
		return nil, fmt.Errorf("%w: GIF 压缩失败，未生成输出文件", ErrBadRequest)
	}
	compressedSize := outputInfo.Size()
	skipped := compressedSize >= originalSize
	resultPath := outputPath
	resultSize := compressedSize
	if skipped {
		resultPath = inputPath
		resultSize = originalSize
	} else {
		outputMeta, inspectErr := inspectGIFFile(outputPath, maxDimension, maxFrames)
		if inspectErr != nil {
			slog.Warn("GIF 压缩结果无效",
				"err", inspectErr,
				"originalSize", originalSize,
				"compressedSize", compressedSize,
				"colors", options.Colors,
				"lossy", effectiveLossy,
				"width", options.Width,
				"height", options.Height,
			)
			return nil, fmt.Errorf("%w: GIF 压缩结果无效", ErrBadRequest)
		}
		if meta.Frames > 1 && outputMeta.Frames <= 1 {
			slog.Warn("GIF 压缩后丢失动画帧",
				"inputFrames", meta.Frames,
				"outputFrames", outputMeta.Frames,
				"colors", options.Colors,
				"lossy", effectiveLossy,
				"width", options.Width,
				"height", options.Height,
			)
			return nil, fmt.Errorf("%w: GIF 压缩失败，未能保留动图", ErrBadRequest)
		}
	}

	savedPercent := 0.0
	if originalSize > 0 {
		savedPercent = (1 - float64(resultSize)/float64(originalSize)) * 100
		if savedPercent < 0 {
			savedPercent = 0
		}
	}
	slog.Info("GIF 压缩完成",
		"originalSize", originalSize,
		"compressedSize", resultSize,
		"savedPercent", savedPercent,
		"duration", elapsed.Round(time.Millisecond).String(),
		"colors", options.Colors,
		"lossy", effectiveLossy,
		"width", options.Width,
		"height", options.Height,
		"frames", meta.Frames,
		"skipped", skipped,
	)

	cleanupOnError = false
	return &CompressedGIF{
		Path:         resultPath,
		Filename:     gifDownloadFilename(inputName),
		ContentType:  "image/gif",
		OriginalSize: originalSize,
		Size:         resultSize,
		SavedPercent: savedPercent,
		Skipped:      skipped,
		tempDir:      tempDir,
	}, nil
}

func inspectGIFFile(path string, maxDimension, maxFrames int) (gifMetadata, error) {
	file, err := os.Open(path)
	if err != nil {
		return gifMetadata{}, fmt.Errorf("打开 GIF 临时文件: %w", err)
	}
	defer file.Close()

	header := make([]byte, 6)
	if _, err := io.ReadFull(file, header); err != nil ||
		(string(header) != "GIF87a" && string(header) != "GIF89a") {
		return gifMetadata{}, ErrGIFInvalid
	}
	if _, err := file.Seek(0, io.SeekStart); err != nil {
		return gifMetadata{}, ErrGIFInvalid
	}
	config, err := gif.DecodeConfig(file)
	if err != nil || config.Width <= 0 || config.Height <= 0 {
		return gifMetadata{}, ErrGIFInvalid
	}
	if config.Width > maxDimension || config.Height > maxDimension {
		return gifMetadata{}, fmt.Errorf("%w: 尺寸 %d×%d 超过上限 %d 像素", ErrGIFTooLarge, config.Width, config.Height, maxDimension)
	}
	if _, err := file.Seek(0, io.SeekStart); err != nil {
		return gifMetadata{}, ErrGIFInvalid
	}
	frames, err := countGIFFrames(file, maxFrames)
	if err != nil {
		if errors.Is(err, errGIFFrameLimit) {
			return gifMetadata{}, fmt.Errorf("%w: 帧数超过上限 %d", ErrGIFTooLarge, maxFrames)
		}
		return gifMetadata{}, ErrGIFInvalid
	}
	return gifMetadata{Width: config.Width, Height: config.Height, Frames: frames}, nil
}

// countGIFFrames 只扫描 GIF 块结构统计帧数，不展开像素，避免大图/多帧解码占满内存。
func countGIFFrames(r io.Reader, maxFrames int) (int, error) {
	reader := bufio.NewReader(r)
	header := make([]byte, 6)
	if _, err := io.ReadFull(reader, header); err != nil {
		return 0, err
	}
	screen := make([]byte, 7)
	if _, err := io.ReadFull(reader, screen); err != nil {
		return 0, err
	}
	if screen[4]&0x80 != 0 {
		tableSize := 3 * (1 << ((screen[4] & 0x07) + 1))
		if _, err := io.CopyN(io.Discard, reader, int64(tableSize)); err != nil {
			return 0, err
		}
	}

	frames := 0
	for {
		introducer, err := reader.ReadByte()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return 0, err
		}
		switch introducer {
		case 0x21:
			if _, err := reader.ReadByte(); err != nil {
				return 0, err
			}
			if err := skipGIFSubBlocks(reader); err != nil {
				return 0, err
			}
		case 0x2C:
			descriptor := make([]byte, 9)
			if _, err := io.ReadFull(reader, descriptor); err != nil {
				return 0, err
			}
			if descriptor[8]&0x80 != 0 {
				tableSize := 3 * (1 << ((descriptor[8] & 0x07) + 1))
				if _, err := io.CopyN(io.Discard, reader, int64(tableSize)); err != nil {
					return 0, err
				}
			}
			if _, err := reader.ReadByte(); err != nil {
				return 0, err
			}
			if err := skipGIFSubBlocks(reader); err != nil {
				return 0, err
			}
			frames++
			if frames > maxFrames {
				return frames, errGIFFrameLimit
			}
		case 0x3B:
			if frames == 0 {
				return 0, errors.New("gif has no frames")
			}
			return frames, nil
		default:
			return 0, fmt.Errorf("unexpected gif block 0x%02x", introducer)
		}
	}
	if frames == 0 {
		return 0, errors.New("gif has no frames")
	}
	return frames, nil
}

func skipGIFSubBlocks(r *bufio.Reader) error {
	for {
		size, err := r.ReadByte()
		if err != nil {
			return err
		}
		if size == 0 {
			return nil
		}
		if _, err := io.CopyN(io.Discard, r, int64(size)); err != nil {
			return err
		}
	}
}
