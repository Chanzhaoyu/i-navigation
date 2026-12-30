package handler

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/Chanzhaoyu/i-navigation/internal/middleware"
	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"github.com/Chanzhaoyu/i-navigation/internal/response"
	"github.com/Chanzhaoyu/i-navigation/internal/service"
	"github.com/gin-gonic/gin"
)

// Portal 把注册、标签、日程和「我的」接口放在一起。
// 公开写操作仍在 /api/admin；普通用户只能调 /api/me。
type Portal struct {
	auth       *service.AuthService
	settings   *service.SettingService
	categories *service.CategoryService
	links      *service.LinkService
	tags       *service.TagService
	hides      *service.HideService
	events     *service.CalendarService
	feeds      *service.FeedService
	poetry     *service.PoetryService
}

func NewPortal(
	auth *service.AuthService,
	settings *service.SettingService,
	categories *service.CategoryService,
	links *service.LinkService,
	tags *service.TagService,
	hides *service.HideService,
	events *service.CalendarService,
	feeds *service.FeedService,
	poetry *service.PoetryService,
) *Portal {
	return &Portal{
		auth: auth, settings: settings, categories: categories, links: links,
		tags: tags, hides: hides, events: events, feeds: feeds, poetry: poetry,
	}
}

func (h *Portal) Register(c *gin.Context) {
	var req struct {
		Username string `json:"username" binding:"required"`
		Password string `json:"password" binding:"required"`
	}
	if !bindJSON(c, &req) {
		return
	}
	result, err := h.auth.Register(req.Username, req.Password, sessionClient(c))
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, result)
}

func (h *Portal) Registration(c *gin.Context) {
	enabled, err := h.settings.RegistrationEnabled()
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"enabled": enabled})
}

func (h *Portal) Theme(c *gin.Context) {
	look, err := h.settings.Theme()
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, look)
}

func (h *Portal) Branding(c *gin.Context) {
	brand, err := h.settings.Branding()
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, brand)
}

func (h *Portal) Poetry(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	response.OK(c, h.poetry.Random(c.Request.Context()))
}

func (h *Portal) SetBranding(c *gin.Context) {
	var req model.BrandingDTO
	if !bindJSON(c, &req) {
		return
	}
	brand, err := h.settings.SetBranding(req)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, brand)
}

func (h *Portal) ResetBranding(c *gin.Context) {
	brand, err := h.settings.ResetBranding()
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, brand)
}

func (h *Portal) SetTheme(c *gin.Context) {
	raw, err := c.GetRawData()
	if err != nil || !jsonObject(raw) {
		response.Fail(c, http.StatusBadRequest, "请求参数不合法")
		return
	}
	look, err := h.settings.SetTheme(json.RawMessage(raw))
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, look)
}

func (h *Portal) Preferences(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	look, saved, err := h.auth.Preferences(user.ID)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"saved": saved, "appearance": look})
}

func (h *Portal) SavePreferences(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	raw, err := c.GetRawData()
	if err != nil || !jsonObject(raw) {
		response.Fail(c, http.StatusBadRequest, "请求参数不合法")
		return
	}
	look, err := h.auth.SavePreferences(user.ID, json.RawMessage(raw))
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, look)
}

func jsonObject(raw []byte) bool {
	trimmed := strings.TrimSpace(string(raw))
	return strings.HasPrefix(trimmed, "{")
}

func (h *Portal) SetRegistration(c *gin.Context) {
	var req struct {
		Enabled bool `json:"enabled"`
	}
	if !bindJSON(c, &req) {
		return
	}
	if err := h.settings.SetRegistration(req.Enabled); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"enabled": req.Enabled})
}

func (h *Portal) ListUsers(c *gin.Context) {
	users, err := h.auth.ListUsers()
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, users)
}

func (h *Portal) CreateUser(c *gin.Context) {
	var req struct {
		Username string `json:"username" binding:"required"`
		Password string `json:"password" binding:"required"`
		Role     string `json:"role"`
	}
	if !bindJSON(c, &req) {
		return
	}
	user, err := h.auth.CreateUser(req.Username, req.Password, req.Role)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, user)
}

func (h *Portal) DeleteUser(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	actor, _ := middleware.CurrentUser(c)
	if err := h.auth.DeleteUser(actor.ID, id); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"id": id})
}

func (h *Portal) Tags(c *gin.Context) {
	tags, err := h.tags.ListVisible(viewerID(c))
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, tags)
}

func (h *Portal) Calendar(c *gin.Context) {
	year := time.Now().Year()
	if raw := strings.TrimSpace(c.Query("year")); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 1 || parsed > 9999 {
			response.Fail(c, http.StatusBadRequest, "请求参数不合法")
			return
		}
		year = parsed
	}
	events, err := h.events.List(viewerID(c))
	if err != nil {
		writeServiceError(c, err)
		return
	}
	items, err := h.feeds.Items(year)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"events": events, "items": items})
}

func (h *Portal) Countdowns(c *gin.Context) {
	viewer := viewerID(c)
	events, err := h.events.List(viewer)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	dismissed := map[uint]bool{}
	if viewer != nil {
		dismissed, err = h.events.DismissedIDs(*viewer)
		if err != nil {
			writeServiceError(c, err)
			return
		}
	}
	out := make([]model.CalendarEvent, 0)
	for _, event := range events {
		if event.Countdown && !dismissed[event.ID] {
			out = append(out, event)
		}
	}
	response.OK(c, out)
}

func (h *Portal) AdminTags(c *gin.Context) {
	tags, err := h.tags.ListManaged(nil)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, tags)
}

func (h *Portal) CreateAdminTag(c *gin.Context) {
	in, ok := bindTag(c)
	if !ok {
		return
	}
	tag, err := h.tags.Create(in)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, tag)
}

func (h *Portal) UpdateAdminTag(c *gin.Context) {
	h.updateTag(c, nil)
}

func (h *Portal) DeleteAdminTag(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	if err := h.tags.Delete(id, nil); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"id": id})
}

func (h *Portal) ReorderAdminTags(c *gin.Context) {
	var req ReorderRequest
	if !bindJSON(c, &req) {
		return
	}
	if err := h.tags.Reorder(req.IDs, nil); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"ids": req.IDs})
}

func (h *Portal) MyTags(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	tags, err := h.tags.ListManaged(&user.ID)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, tags)
}

func (h *Portal) CreateMyTag(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	in, ok := bindTag(c)
	if !ok {
		return
	}
	in.OwnerID = &user.ID
	tag, err := h.tags.Create(in)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, tag)
}

func (h *Portal) UpdateMyTag(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	h.updateTag(c, &user.ID)
}

func (h *Portal) ReorderMyTags(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	var req ReorderRequest
	if !bindJSON(c, &req) {
		return
	}
	if err := h.tags.Reorder(req.IDs, &user.ID); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"ids": req.IDs})
}

func (h *Portal) ReorderMyCategories(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	var req ReorderRequest
	if !bindJSON(c, &req) {
		return
	}
	if err := h.categories.ReorderOwned(user.ID, req.IDs); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"ids": req.IDs})
}

func (h *Portal) SavePrivateNote(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	id, ok := parseID(c)
	if !ok {
		return
	}
	var req struct {
		Body string `json:"body"`
	}
	if !bindJSON(c, &req) {
		return
	}
	if err := h.links.SavePrivateNote(user.ID, id, req.Body); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"id": id})
}

func (h *Portal) SaveParamMemory(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	id, ok := parseID(c)
	if !ok {
		return
	}
	var req struct {
		Values map[string]string `json:"values"`
	}
	if !bindJSON(c, &req) {
		return
	}
	if err := h.links.SaveParamMemory(user.ID, id, req.Values); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"id": id})
}

func (h *Portal) Favorites(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	ids, err := h.links.ListFavoriteIDs(user.ID)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"ids": ids})
}

func (h *Portal) AddFavorite(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	var req struct {
		LinkID uint `json:"linkId" binding:"required"`
	}
	if !bindJSON(c, &req) {
		return
	}
	if err := h.links.AddFavorite(user.ID, req.LinkID); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"linkId": req.LinkID})
}

func (h *Portal) RemoveFavorite(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	var req struct {
		LinkID uint `json:"linkId" binding:"required"`
	}
	if !bindJSON(c, &req) {
		return
	}
	if err := h.links.RemoveFavorite(user.ID, req.LinkID); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"linkId": req.LinkID})
}

func (h *Portal) ChangePassword(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	var req struct {
		Current string `json:"current" binding:"required"`
		Next    string `json:"next" binding:"required"`
	}
	if !bindJSON(c, &req) {
		return
	}
	result, err := h.auth.ChangePassword(user.ID, req.Current, req.Next, sessionClient(c))
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, result)
}

func (h *Portal) UpdateProfile(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	var req struct {
		DisplayName string `json:"displayName"`
		Icon        string `json:"icon"`
	}
	if !bindJSON(c, &req) {
		return
	}
	updated, err := h.auth.UpdateProfile(user.ID, req.DisplayName, req.Icon)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, updated)
}

func (h *Portal) ResetUserPassword(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	actor, _ := middleware.CurrentUser(c)
	if actor.ID == id {
		response.Fail(c, http.StatusBadRequest, "修改自己的密码需要验证当前密码")
		return
	}
	var req struct {
		Password string `json:"password" binding:"required"`
	}
	if !bindJSON(c, &req) {
		return
	}
	if err := h.auth.ResetPassword(id, req.Password); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"ok": true})
}

func (h *Portal) DeleteMyTag(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	id, ok := parseID(c)
	if !ok {
		return
	}
	if err := h.tags.Delete(id, &user.ID); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"id": id})
}

func (h *Portal) MyCategories(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	items, err := h.categories.ListOwned(user.ID)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, items)
}

func (h *Portal) CreateMyCategory(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	var req CategoryCreateRequest
	if !bindJSON(c, &req) {
		return
	}
	item, err := h.categories.CreateOwned(user.ID, service.CategoryInput{Name: req.Name, Icon: req.Icon, Enabled: req.Enabled})
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, item)
}

func (h *Portal) UpdateMyCategory(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	id, ok := parseID(c)
	if !ok {
		return
	}
	var req CategoryUpdateRequest
	if !bindJSON(c, &req) {
		return
	}
	item, err := h.categories.UpdateOwned(user.ID, id, service.CategoryPatch{Name: req.Name, Icon: req.Icon, Enabled: req.Enabled})
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, item)
}

func (h *Portal) DeleteMyCategory(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	id, ok := parseID(c)
	if !ok {
		return
	}
	if err := h.categories.DeleteOwned(user.ID, id); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"id": id})
}

func (h *Portal) MyLinks(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	items, err := h.links.ListOwned(user.ID)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, items)
}

func (h *Portal) CreateMyLink(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	var req LinkCreateRequest
	if !bindJSON(c, &req) {
		return
	}
	item, err := h.links.CreateOwned(user.ID, service.LinkInput{
		CategoryID: req.CategoryID, Name: req.Name, URL: req.URL, Label: req.Label,
		Description: req.Description, PublicNote: req.PublicNote, Icon: req.Icon, Enabled: req.Enabled,
		Envs: toEnvInputs(req.Envs), Params: toParamInputs(req.Params),
	})
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, item)
}

func (h *Portal) UpdateMyLink(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	id, ok := parseID(c)
	if !ok {
		return
	}
	var req LinkUpdateRequest
	if !bindJSON(c, &req) {
		return
	}
	item, err := h.links.UpdateOwned(user.ID, id, service.LinkPatch{
		CategoryID: req.CategoryID, Name: req.Name, URL: req.URL, Label: req.Label,
		Description: req.Description, PublicNote: req.PublicNote, Icon: req.Icon, Enabled: req.Enabled,
		Envs: toEnvInputsPtr(req.Envs), Params: toParamInputsPtr(req.Params),
	})
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, item)
}

func (h *Portal) DeleteMyLink(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	id, ok := parseID(c)
	if !ok {
		return
	}
	if err := h.links.DeleteOwned(user.ID, id); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"id": id})
}

func (h *Portal) Hide(c *gin.Context) {
	h.setHidden(c, true)
}

func (h *Portal) Unhide(c *gin.Context) {
	h.setHidden(c, false)
}

func (h *Portal) setHidden(c *gin.Context, hide bool) {
	user, _ := middleware.CurrentUser(c)
	var req struct {
		Kind   string `json:"kind" binding:"required,oneof=category tag"`
		ItemID uint   `json:"itemId"`
		All    bool   `json:"all"`
	}
	if !bindJSON(c, &req) {
		return
	}
	if req.All == (req.ItemID != 0) {
		writeServiceError(c, service.ErrBadRequest)
		return
	}
	var err error
	switch {
	case req.All:
		err = h.hides.SetAll(user.ID, req.Kind, hide)
	case hide:
		err = h.hides.Hide(user.ID, req.Kind, req.ItemID)
	default:
		err = h.hides.Unhide(user.ID, req.Kind, req.ItemID)
	}
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"ok": true})
}

// Catalog 给「我的」页用：所有公开分类和标签，包括已经被自己藏起来的。
// 首页接口会把藏起来的滤掉，所以不能靠它来做「恢复显示」。
func (h *Portal) Catalog(c *gin.Context) {
	categories, err := h.categories.List()
	if err != nil {
		writeServiceError(c, err)
		return
	}
	tags, err := h.tags.ListManaged(nil)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"categories": categories, "tags": tags})
}

func (h *Portal) Hidden(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	categories, tags, err := h.hides.List(user.ID)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"categories": categories, "tags": tags})
}

func (h *Portal) MyEvents(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	rows, err := h.events.ListManaged(&user.ID)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, rows)
}

func (h *Portal) CreateMyEvent(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	in, ok := bindEvent(c)
	if !ok {
		return
	}
	in.OwnerID = &user.ID
	row, err := h.events.Create(in)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, row)
}

func (h *Portal) UpdateMyEvent(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	id, ok := parseID(c)
	if !ok {
		return
	}
	in, ok := bindEvent(c)
	if !ok {
		return
	}
	row, err := h.events.Update(id, &user.ID, in)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, row)
}

func (h *Portal) DeleteMyEvent(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	id, ok := parseID(c)
	if !ok {
		return
	}
	if err := h.events.Delete(id, &user.ID); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"id": id})
}

func (h *Portal) DismissEvent(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	id, ok := parseID(c)
	if !ok {
		return
	}
	if err := h.events.Dismiss(user.ID, id); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"id": id})
}

func (h *Portal) UndismissEvent(c *gin.Context) {
	user, _ := middleware.CurrentUser(c)
	id, ok := parseID(c)
	if !ok {
		return
	}
	if err := h.events.Undismiss(user.ID, id); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"id": id})
}

func (h *Portal) AdminEvents(c *gin.Context) {
	rows, err := h.events.ListManaged(nil)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, rows)
}

func (h *Portal) CreateAdminEvent(c *gin.Context) {
	in, ok := bindEvent(c)
	if !ok {
		return
	}
	row, err := h.events.Create(in)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, row)
}

func (h *Portal) UpdateAdminEvent(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	in, ok := bindEvent(c)
	if !ok {
		return
	}
	row, err := h.events.Update(id, nil, in)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, row)
}

func (h *Portal) DeleteAdminEvent(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	if err := h.events.Delete(id, nil); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"id": id})
}

func (h *Portal) Feeds(c *gin.Context) {
	rows, err := h.feeds.List()
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, rows)
}

func (h *Portal) CreateFeed(c *gin.Context) {
	var req struct {
		Name string `json:"name" binding:"required"`
		URL  string `json:"url" binding:"required"`
		Kind string `json:"kind" binding:"required"`
	}
	if !bindJSON(c, &req) {
		return
	}
	row, err := h.feeds.Create(req.Name, req.URL, req.Kind)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	// 同步失败会写进 lastError，订阅本身仍然保留，避免网络暂时不可用时丢失配置。
	_ = h.feeds.Sync(c.Request.Context(), row.ID)
	row, err = h.feeds.Get(row.ID)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, row)
}

func (h *Portal) DeleteFeed(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	if err := h.feeds.Delete(id); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"id": id})
}

func (h *Portal) SyncFeed(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	if err := h.feeds.Sync(c.Request.Context(), id); err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, gin.H{"id": id})
}

func (h *Portal) updateTag(c *gin.Context, ownerID *uint) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var req struct {
		Name    *string `json:"name"`
		URL     *string `json:"url"`
		Icon    *string `json:"icon"`
		Enabled *bool   `json:"enabled"`
	}
	if !bindJSON(c, &req) {
		return
	}
	tag, err := h.tags.Update(id, ownerID, req.Name, req.URL, req.Icon, req.Enabled)
	if err != nil {
		writeServiceError(c, err)
		return
	}
	response.OK(c, tag)
}

func bindTag(c *gin.Context) (service.TagInput, bool) {
	var req struct {
		Name    string `json:"name" binding:"required"`
		URL     string `json:"url" binding:"required"`
		Icon    string `json:"icon"`
		Enabled *bool  `json:"enabled"`
	}
	if !bindJSON(c, &req) {
		return service.TagInput{}, false
	}
	return service.TagInput{Name: req.Name, URL: req.URL, Icon: req.Icon, Enabled: req.Enabled}, true
}

func bindEvent(c *gin.Context) (service.EventInput, bool) {
	var req struct {
		Title               string `json:"title" binding:"required"`
		Notes               string `json:"notes"`
		Kind                string `json:"kind" binding:"required"`
		AllDay              *bool  `json:"allDay"`
		EventDate           string `json:"eventDate"`
		StartTime           string `json:"startTime"`
		EndTime             string `json:"endTime"`
		RepeatYearly        *bool  `json:"repeatYearly"`
		Countdown           bool   `json:"countdown"`
		CountdownType       string `json:"countdownType"`
		CountdownTone       string `json:"countdownTone"`
		RemindBeforeMinutes int    `json:"remindBeforeMinutes"`
		ReminderMinutes     []int  `json:"reminderMinutes"`
		Calendar            string `json:"calendar"`
		Month               int    `json:"month"`
		Day                 int    `json:"day"`
	}
	if !bindJSON(c, &req) {
		return service.EventInput{}, false
	}
	return service.EventInput{
		Title: req.Title, Notes: req.Notes, Kind: req.Kind, AllDay: req.AllDay,
		EventDate: req.EventDate, StartTime: req.StartTime, EndTime: req.EndTime,
		RepeatYearly: req.RepeatYearly, Countdown: req.Countdown,
		CountdownType:       req.CountdownType,
		CountdownTone:       req.CountdownTone,
		RemindBeforeMinutes: req.RemindBeforeMinutes,
		ReminderMinutes:     req.ReminderMinutes,
		Calendar:            req.Calendar, Month: req.Month, Day: req.Day,
	}, true
}

func viewerID(c *gin.Context) *uint {
	user, ok := middleware.CurrentUser(c)
	if !ok {
		return nil
	}
	return &user.ID
}
