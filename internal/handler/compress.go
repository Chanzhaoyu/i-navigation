package handler

import (
	"mime"
	"net/http"
	"os"
	"strconv"

	"github.com/Chanzhaoyu/i-navigation/internal/response"
	"github.com/Chanzhaoyu/i-navigation/internal/service"
	"github.com/gin-gonic/gin"
)

const maxVideoUploadSize = 500 << 20

type CompressHandler struct {
	compress *service.CompressService
}

func NewCompressHandler(compress *service.CompressService) *CompressHandler {
	return &CompressHandler{compress: compress}
}

// Status 报告视频压缩依赖是否可用。
//
//	@Summary		压缩工具状态
//	@Tags			tools-compress
//	@Produce		json
//	@Security		BearerAuth
//	@Success		200	{object}	response.Envelope
//	@Router			/api/tools/compress/status [get]
func (h *CompressHandler) Status(c *gin.Context) {
	response.OK(c, gin.H{"video": h.compress.VideoAvailable()})
}

// Video 上传视频并返回压缩后的 MP4/WebM。临时文件在响应后删除。
//
//	@Summary		压缩视频
//	@Tags			tools-compress
//	@Accept			multipart/form-data
//	@Produce		octet-stream
//	@Security		BearerAuth
//	@Param			file	formData	file	true	"视频文件，最大 500MB"
//	@Param			quality	formData	int		true	"压缩质量 1–100"
//	@Param			width	formData	int		false	"最大宽度，0 表示不限制"
//	@Param			height	formData	int		false	"最大高度，0 表示不限制"
//	@Param			fps		formData	int		false	"输出帧率，0 表示保持原帧率"
//	@Param			format	formData	string	false	"mp4 或 webm"
//	@Param			audio	formData	string	false	"compressed、high 或 mute"
//	@Param			start	formData	number	false	"裁剪开始时间（秒）"
//	@Param			duration formData	number	false	"裁剪时长（秒）"
//	@Success		200		{file}		file
//	@Failure		400		{object}	response.Envelope
//	@Failure		401		{object}	response.Envelope
//	@Failure		503		{object}	response.Envelope
//	@Router			/api/tools/compress/video [post]
func (h *CompressHandler) Video(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxVideoUploadSize+1<<20)
	if err := c.Request.ParseMultipartForm(32 << 20); err != nil {
		response.Fail(c, http.StatusRequestEntityTooLarge, "视频不能超过 500 MB")
		return
	}
	if c.Request.MultipartForm != nil {
		defer c.Request.MultipartForm.RemoveAll()
	}
	file, header, err := c.Request.FormFile("file")
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "请选择视频文件")
		return
	}
	defer file.Close()
	if header.Size > maxVideoUploadSize {
		response.Fail(c, http.StatusRequestEntityTooLarge, "视频不能超过 500 MB")
		return
	}
	quality, err := strconv.Atoi(c.DefaultPostForm("quality", "70"))
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "压缩质量不合法")
		return
	}
	width, err := strconv.Atoi(c.DefaultPostForm("width", "0"))
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "宽度不合法")
		return
	}
	height, err := strconv.Atoi(c.DefaultPostForm("height", "0"))
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "高度不合法")
		return
	}
	fps, err := strconv.Atoi(c.DefaultPostForm("fps", "0"))
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "帧率不合法")
		return
	}
	start, err := strconv.ParseFloat(c.DefaultPostForm("start", "0"), 64)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "开始时间不合法")
		return
	}
	duration, err := strconv.ParseFloat(c.DefaultPostForm("duration", "0"), 64)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "裁剪时长不合法")
		return
	}
	result, err := h.compress.CompressVideo(c.Request.Context(), file, header.Filename, service.VideoCompressOptions{
		Quality:      quality,
		Width:        width,
		Height:       height,
		FPS:          fps,
		Format:       c.DefaultPostForm("format", "mp4"),
		Audio:        c.DefaultPostForm("audio", "compressed"),
		TrimStart:    start,
		TrimDuration: duration,
	})
	if err != nil {
		writeServiceError(c, err)
		return
	}
	defer result.Cleanup()

	output, err := os.Open(result.Path)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	defer output.Close()

	c.Header("Cache-Control", "no-store")
	c.Header("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": result.Filename}))
	c.Header("X-Original-Size", strconv.FormatInt(result.OriginalSize, 10))
	c.Header("X-Compressed-Size", strconv.FormatInt(result.Size, 10))
	c.DataFromReader(http.StatusOK, result.Size, result.ContentType, output, nil)
}
