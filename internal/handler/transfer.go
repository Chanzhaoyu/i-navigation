package handler

import (
	"bytes"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/Chanzhaoyu/i-navigation/internal/response"
	"github.com/Chanzhaoyu/i-navigation/internal/service"
	"github.com/gin-gonic/gin"
)

const maxTransferSize = 8 << 20

type TransferHandler struct {
	transfer *service.TransferService
}

func NewTransferHandler(transfer *service.TransferService) *TransferHandler {
	return &TransferHandler{transfer: transfer}
}

// Export 下载公开导航备份。JSON 保留环境和模板参数，HTML 供浏览器书签直接导入。
//
//	@Summary		导出公开导航
//	@Tags			admin-transfer
//	@Produce		json
//	@Security		BearerAuth
//	@Param			format	query		string	false	"json 或 html"
//	@Success		200		{file}		file
//	@Failure		401		{object}	response.Envelope
//	@Router			/api/admin/transfer/export [get]
func (h *TransferHandler) Export(c *gin.Context) {
	format := strings.ToLower(strings.TrimSpace(c.DefaultQuery("format", "json")))
	var (
		body        []byte
		contentType string
		extension   string
		err         error
	)
	switch format {
	case "json":
		body, err = h.transfer.ExportJSON()
		contentType = "application/json; charset=utf-8"
		extension = "json"
	case "html":
		body, err = h.transfer.ExportHTML()
		contentType = "text/html; charset=utf-8"
		extension = "html"
	default:
		response.Fail(c, http.StatusBadRequest, "只支持 json 或 html")
		return
	}
	if err != nil {
		writeServiceError(c, err)
		return
	}
	filename := fmt.Sprintf("navigation-%s.%s", time.Now().Format("20060102"), extension)
	c.Header("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
	c.Data(http.StatusOK, contentType, body)
}

// Import 导入 JSON 备份或浏览器书签 HTML。只新增和跳过重复项，不覆盖现有数据。
//
//	@Summary		导入公开导航
//	@Tags			admin-transfer
//	@Accept			json
//	@Produce		json
//	@Security		BearerAuth
//	@Param			body	body		object	true	"format 和 content"
//	@Success		200		{object}	response.Envelope
//	@Failure		400		{object}	response.Envelope
//	@Failure		401		{object}	response.Envelope
//	@Router			/api/admin/transfer/import [post]
func (h *TransferHandler) Import(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxTransferSize)
	var req struct {
		Format  string `json:"format" binding:"required"`
		Content string `json:"content" binding:"required"`
	}
	if !bindJSON(c, &req) {
		return
	}
	data := bytes.TrimSpace([]byte(req.Content))
	if len(data) == 0 {
		response.Fail(c, http.StatusBadRequest, "文件为空")
		return
	}
	var (
		result service.ImportResult
		err    error
	)
	switch strings.ToLower(strings.TrimSpace(req.Format)) {
	case "json":
		result, err = h.transfer.ImportJSON(data)
	case "html":
		result, err = h.transfer.ImportHTML(data)
	default:
		response.Fail(c, http.StatusBadRequest, "只支持 json 或 html")
		return
	}
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, result)
}
