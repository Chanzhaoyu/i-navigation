package handler

import (
	"bytes"
	"encoding/json"
	"image"
	"image/color"
	"image/gif"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"strconv"
	"strings"
	"testing"

	"github.com/Chanzhaoyu/i-navigation/internal/config"
	"github.com/Chanzhaoyu/i-navigation/internal/response"
	"github.com/Chanzhaoyu/i-navigation/internal/service"
	"github.com/gin-gonic/gin"
)

func makeHandlerTestGIF(t *testing.T) []byte {
	t.Helper()
	palette := make(color.Palette, 256)
	for i := range palette {
		palette[i] = color.RGBA{R: uint8(i), G: uint8(255 - i), B: uint8(i * 13), A: 255}
	}
	animation := &gif.GIF{LoopCount: 0}
	seed := uint32(1)
	for frame := 0; frame < 4; frame++ {
		img := image.NewPaletted(image.Rect(0, 0, 120, 90), palette)
		for y := 0; y < 90; y++ {
			for x := 0; x < 120; x++ {
				seed = seed*1664525 + 1013904223
				img.SetColorIndex(x, y, uint8((x*3+y*5+frame*17+int((seed>>24)&0x3f))%256))
			}
		}
		animation.Image = append(animation.Image, img)
		animation.Delay = append(animation.Delay, 10)
	}
	var buffer bytes.Buffer
	if err := gif.EncodeAll(&buffer, animation); err != nil {
		t.Fatalf("encode test gif: %v", err)
	}
	return buffer.Bytes()
}

func gifRequest(t *testing.T, fields map[string]string, content []byte) *http.Request {
	t.Helper()
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	for key, value := range fields {
		if err := writer.WriteField(key, value); err != nil {
			t.Fatal(err)
		}
	}
	part, err := writer.CreateFormFile("file", "demo.gif")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := part.Write(content); err != nil {
		t.Fatal(err)
	}
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodPost, "/api/tools/compress/gif", &body)
	request.Header.Set("Content-Type", writer.FormDataContentType())
	return request
}

func TestGIFHandlerRejectsInvalidParametersAndContent(t *testing.T) {
	gin.SetMode(gin.TestMode)
	handler := NewCompressHandler(&service.CompressService{})
	cases := []struct {
		name    string
		fields  map[string]string
		content []byte
		status  int
		message string
	}{
		{name: "non-numeric colors", fields: map[string]string{"colors": "abc"}, status: http.StatusBadRequest, message: "颜色数不合法"},
		{name: "non-numeric lossy", fields: map[string]string{"lossy": "x"}, status: http.StatusBadRequest, message: "有损强度不合法"},
		{name: "non-numeric width", fields: map[string]string{"width": "1.5"}, status: http.StatusBadRequest, message: "最大宽度不合法"},
		{name: "non-numeric height", fields: map[string]string{"height": "1.5"}, status: http.StatusBadRequest, message: "最大高度不合法"},
		{name: "negative colors", fields: map[string]string{"colors": "-1"}, status: http.StatusBadRequest, message: "颜色数需要在 2–256 之间"},
		{name: "too many colors", fields: map[string]string{"colors": "257"}, status: http.StatusBadRequest, message: "颜色数需要在 2–256 之间"},
		{name: "negative lossy", fields: map[string]string{"lossy": "-1"}, status: http.StatusBadRequest, message: "有损强度需要在 0–200 之间"},
		{name: "lossy out of range", fields: map[string]string{"lossy": "201"}, status: http.StatusBadRequest, message: "有损强度需要在 0–200 之间"},
		{name: "negative width", fields: map[string]string{"width": "-1"}, status: http.StatusBadRequest, message: "最大宽度需要在 0–4096 之间"},
		{name: "width out of range", fields: map[string]string{"width": "5000"}, status: http.StatusBadRequest, message: "最大宽度需要在 0–4096 之间"},
		{name: "negative height", fields: map[string]string{"height": "-1"}, status: http.StatusBadRequest, message: "最大高度需要在 0–4096 之间"},
		{name: "height out of range", fields: map[string]string{"height": "5000"}, status: http.StatusBadRequest, message: "最大高度需要在 0–4096 之间"},
		{name: "not a gif", fields: map[string]string{}, content: []byte("not a gif"), status: http.StatusBadRequest, message: "文件不是有效的 GIF"},
	}
	for _, tt := range cases {
		t.Run(tt.name, func(t *testing.T) {
			engine := gin.New()
			engine.POST("/api/tools/compress/gif", handler.GIF)
			recorder := httptest.NewRecorder()
			engine.ServeHTTP(recorder, gifRequest(t, tt.fields, tt.content))
			if recorder.Code != tt.status {
				t.Fatalf("status = %d, want %d, body = %s", recorder.Code, tt.status, recorder.Body.String())
			}
			var envelope response.Envelope
			if err := json.Unmarshal(recorder.Body.Bytes(), &envelope); err != nil {
				t.Fatalf("decode body: %v", err)
			}
			if !strings.Contains(envelope.Message, tt.message) {
				t.Fatalf("message = %q, want contains %q", envelope.Message, tt.message)
			}
		})
	}
}

func TestGIFHandlerRejectsTooLargeUpload(t *testing.T) {
	gin.SetMode(gin.TestMode)
	compress := service.NewCompressService(&config.Config{GIFMaxUploadBytes: 1 << 20})
	handler := NewCompressHandler(compress)
	engine := gin.New()
	engine.POST("/api/tools/compress/gif", handler.GIF)
	recorder := httptest.NewRecorder()
	engine.ServeHTTP(recorder, gifRequest(t, map[string]string{}, make([]byte, (1<<20)+10)))
	if recorder.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status = %d, want 413, body = %s", recorder.Code, recorder.Body.String())
	}
	var envelope response.Envelope
	if err := json.Unmarshal(recorder.Body.Bytes(), &envelope); err != nil {
		t.Fatalf("decode body: %v", err)
	}
	if !strings.Contains(envelope.Message, "GIF 文件不能超过 1 MB") {
		t.Fatalf("message = %q", envelope.Message)
	}
}

func TestGIFHandlerCompressesAnimation(t *testing.T) {
	if _, err := exec.LookPath("gifsicle"); err != nil {
		t.Skip("gifsicle not installed")
	}
	gin.SetMode(gin.TestMode)
	tmpDir := t.TempDir()
	compress := service.NewCompressService(&config.Config{
		CompressTmpDir:    tmpDir,
		GIFMaxUploadBytes: 30 << 20,
		GIFMaxDimension:   4096,
		GIFMaxFrames:      2000,
		GIFMaxConcurrency: 1,
	})
	handler := NewCompressHandler(compress)
	engine := gin.New()
	engine.POST("/api/tools/compress/gif", handler.GIF)

	input := makeHandlerTestGIF(t)
	recorder := httptest.NewRecorder()
	engine.ServeHTTP(recorder, gifRequest(t, map[string]string{
		"colors": "128",
		"lossy":  "80",
		"width":  "0",
		"height": "0",
	}, input))
	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, body = %s", recorder.Code, recorder.Body.String())
	}
	if got := recorder.Header().Get("Content-Type"); !strings.HasPrefix(got, "image/gif") {
		t.Fatalf("content type = %q", got)
	}
	if got := recorder.Header().Get("X-Original-Size"); got != strconv.Itoa(len(input)) {
		t.Fatalf("original size header = %q, want %d", got, len(input))
	}
	for _, header := range []string{"X-Original-Size", "X-Compressed-Size", "X-Compression-Ratio", "X-Compression-Skipped", "Content-Disposition"} {
		if recorder.Header().Get(header) == "" {
			t.Fatalf("missing header %s", header)
		}
	}
	if disposition := recorder.Header().Get("Content-Disposition"); !strings.Contains(disposition, "demo.gif") {
		t.Fatalf("disposition = %q", disposition)
	}
	decoded, err := gif.DecodeAll(bytes.NewReader(recorder.Body.Bytes()))
	if err != nil {
		t.Fatalf("decode response gif: %v", err)
	}
	if len(decoded.Image) <= 1 {
		t.Fatalf("response gif has %d frames, want animation", len(decoded.Image))
	}
	entries, err := os.ReadDir(tmpDir)
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != 0 {
		t.Fatalf("compress temp dir not cleaned: %v", entries)
	}
}
