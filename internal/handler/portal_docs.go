package handler

// 这个文件只放 Swagger 声明，不承载实际业务。swag 通过注释生成 docs/，
// 路由仍以 internal/router/router.go 为准；新增或改名路由时要同步这里。

// @Summary		健康检查
// @Tags			portal
// @Produce		json
// @Success		200	{object}	response.Envelope
// @Router			/api/health [get]
func swaggerHealthDoc() {}

// @Summary		注册
// @Tags			auth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"用户名和密码"
// @Success		200		{object}	response.Envelope
// @Failure		400		{object}	response.Envelope
// @Failure		403		{object}	response.Envelope
// @Router			/api/auth/register [post]
func swaggerRegisterDoc() {}

// @Summary		注册开关
// @Tags			settings
// @Produce		json
// @Success		200	{object}	response.Envelope
// @Router			/api/settings/registration [get]
func swaggerRegistrationDoc() {}

// @Summary		站点默认外观
// @Tags			settings
// @Produce		json
// @Success		200	{object}	response.Envelope
// @Router			/api/settings/theme [get]
func swaggerThemeDoc() {}

// @Summary		站点品牌
// @Tags			settings
// @Produce		json
// @Success		200	{object}	response.Envelope
// @Router			/api/settings/branding [get]
func swaggerBrandingDoc() {}

// @Summary		随机古诗词
// @Tags			portal
// @Produce		json
// @Success		200	{object}	response.Envelope
// @Router			/api/poetry/random [get]
func swaggerPoetryDoc() {}

// @Summary		可见快捷标签
// @Tags			portal
// @Produce		json
// @Success		200	{object}	response.Envelope
// @Router			/api/tags [get]
func swaggerTagsDoc() {}

// @Summary		年度日历
// @Tags			calendar
// @Produce		json
// @Param			year	query		int	false	"年份"
// @Success		200		{object}	response.Envelope
// @Router			/api/calendar [get]
func swaggerCalendarDoc() {}

// @Summary		首页倒计时
// @Tags			calendar
// @Produce		json
// @Success		200	{object}	response.Envelope
// @Router			/api/calendar/countdowns [get]
func swaggerCountdownsDoc() {}

// @Summary		我的分类
// @Tags			me
// @Security		BearerAuth
// @Produce		json
// @Success		200	{object}	response.Envelope
// @Router			/api/me/categories [get]
func swaggerMyCategoriesDoc() {}

// @Summary		新建私人分类
// @Tags			me
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"分类"
// @Success		200		{object}	response.Envelope
// @Router			/api/me/categories [post]
func swaggerCreateMyCategoryDoc() {}

// @Summary		更新私人分类
// @Tags			me
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			id		path		int		true	"分类 ID"
// @Param			body	body		object	true	"分类"
// @Success		200		{object}	response.Envelope
// @Router			/api/me/categories/{id} [put]
func swaggerUpdateMyCategoryDoc() {}

// @Summary		删除私人分类
// @Tags			me
// @Security		BearerAuth
// @Produce		json
// @Param			id	path		int	true	"分类 ID"
// @Success		200	{object}	response.Envelope
// @Router			/api/me/categories/{id} [delete]
func swaggerDeleteMyCategoryDoc() {}

// @Summary		我的链接
// @Tags			me
// @Security		BearerAuth
// @Produce		json
// @Success		200	{object}	response.Envelope
// @Router			/api/me/links [get]
func swaggerMyLinksDoc() {}

// @Summary		新建私人链接
// @Tags			me
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"链接"
// @Success		200		{object}	response.Envelope
// @Router			/api/me/links [post]
func swaggerCreateMyLinkDoc() {}

// @Summary		更新私人链接
// @Tags			me
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			id		path		int		true	"链接 ID"
// @Param			body	body		object	true	"链接"
// @Success		200		{object}	response.Envelope
// @Router			/api/me/links/{id} [put]
func swaggerUpdateMyLinkDoc() {}

// @Summary		删除私人链接
// @Tags			me
// @Security		BearerAuth
// @Produce		json
// @Param			id	path		int	true	"链接 ID"
// @Success		200	{object}	response.Envelope
// @Router			/api/me/links/{id} [delete]
func swaggerDeleteMyLinkDoc() {}

// @Summary		我的标签
// @Tags			me
// @Security		BearerAuth
// @Produce		json
// @Success		200	{object}	response.Envelope
// @Router			/api/me/tags [get]
func swaggerMyTagsDoc() {}

// @Summary		新建私人标签
// @Tags			me
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"标签"
// @Success		200		{object}	response.Envelope
// @Router			/api/me/tags [post]
func swaggerCreateMyTagDoc() {}

// @Summary		更新私人标签
// @Tags			me
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			id		path		int		true	"标签 ID"
// @Param			body	body		object	true	"标签"
// @Success		200		{object}	response.Envelope
// @Router			/api/me/tags/{id} [put]
func swaggerUpdateMyTagDoc() {}

// @Summary		删除私人标签
// @Tags			me
// @Security		BearerAuth
// @Produce		json
// @Param			id	path		int	true	"标签 ID"
// @Success		200	{object}	response.Envelope
// @Router			/api/me/tags/{id} [delete]
func swaggerDeleteMyTagDoc() {}

// @Summary		我的日程
// @Tags			me
// @Security		BearerAuth
// @Produce		json
// @Success		200	{object}	response.Envelope
// @Router			/api/me/events [get]
func swaggerMyEventsDoc() {}

// @Summary		新建私人日程
// @Tags			me
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"日程"
// @Success		200		{object}	response.Envelope
// @Router			/api/me/events [post]
func swaggerCreateMyEventDoc() {}

// @Summary		更新私人日程
// @Tags			me
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			id		path		int		true	"日程 ID"
// @Param			body	body		object	true	"日程"
// @Success		200		{object}	response.Envelope
// @Router			/api/me/events/{id} [put]
func swaggerUpdateMyEventDoc() {}

// @Summary		删除私人日程
// @Tags			me
// @Security		BearerAuth
// @Produce		json
// @Param			id	path		int	true	"日程 ID"
// @Success		200	{object}	response.Envelope
// @Router			/api/me/events/{id} [delete]
func swaggerDeleteMyEventDoc() {}

// @Summary		关闭首页倒计时
// @Description	只对当前用户隐藏该日程，不影响其他用户。
// @Tags			me
// @Security		BearerAuth
// @Produce		json
// @Param			id	path		int	true	"日程 ID"
// @Success		200	{object}	response.Envelope
// @Router			/api/me/events/{id}/dismiss [post]
func swaggerDismissEventDoc() {}

// @Summary		恢复首页倒计时
// @Description	取消当前用户对该日程的隐藏。
// @Tags			me
// @Security		BearerAuth
// @Produce		json
// @Param			id	path		int	true	"日程 ID"
// @Success		200	{object}	response.Envelope
// @Router			/api/me/events/{id}/dismiss [delete]
func swaggerUndismissEventDoc() {}

// @Summary		保存私人备注
// @Tags			me
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			id		path		int		true	"链接 ID"
// @Param			body	body		object	true	"备注"
// @Success		200		{object}	response.Envelope
// @Router			/api/me/links/{id}/note [put]
func swaggerSaveNoteDoc() {}

// @Summary		保存参数记忆
// @Tags			me
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			id		path		int		true	"链接 ID"
// @Param			body	body		object	true	"参数值"
// @Success		200		{object}	response.Envelope
// @Router			/api/me/links/{id}/params [put]
func swaggerSaveParamsDoc() {}

// @Summary		收藏 ID
// @Tags			me
// @Security		BearerAuth
// @Produce		json
// @Success		200	{object}	response.Envelope
// @Router			/api/me/favorites [get]
func swaggerFavoritesDoc() {}

// @Summary		添加收藏
// @Tags			me
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"链接 ID"
// @Success		200		{object}	response.Envelope
// @Router			/api/me/favorites [post]
func swaggerAddFavoriteDoc() {}

// @Summary		取消收藏
// @Tags			me
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"链接 ID"
// @Success		200		{object}	response.Envelope
// @Router			/api/me/favorites [delete]
func swaggerRemoveFavoriteDoc() {}

// @Summary		个人外观
// @Tags			me
// @Security		BearerAuth
// @Produce		json
// @Success		200	{object}	response.Envelope
// @Router			/api/me/preferences [get]
func swaggerPreferencesDoc() {}

// @Summary		保存个人外观
// @Tags			me
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"外观"
// @Success		200		{object}	response.Envelope
// @Router			/api/me/preferences [put]
func swaggerSavePreferencesDoc() {}

// @Summary		保存个人品牌
// @Tags			me
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"名称和图标"
// @Success		200		{object}	response.Envelope
// @Router			/api/me/profile [put]
func swaggerProfileDoc() {}

// @Summary		修改本人密码
// @Tags			me
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"当前密码和新密码"
// @Success		200		{object}	response.Envelope
// @Router			/api/me/password [put]
func swaggerPasswordDoc() {}

// @Summary		私人分类排序
// @Tags			me
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"新顺序"
// @Success		200		{object}	response.Envelope
// @Router			/api/me/reorder/categories [put]
func swaggerReorderMyCategoriesDoc() {}

// @Summary		私人标签排序
// @Tags			me
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"新顺序"
// @Success		200		{object}	response.Envelope
// @Router			/api/me/reorder/tags [put]
func swaggerReorderMyTagsDoc() {}

// @Summary		隐藏项
// @Tags			me
// @Security		BearerAuth
// @Produce		json
// @Success		200	{object}	response.Envelope
// @Router			/api/me/hidden [get]
func swaggerHiddenDoc() {}

// @Summary		可隐藏目录
// @Tags			me
// @Security		BearerAuth
// @Produce		json
// @Success		200	{object}	response.Envelope
// @Router			/api/me/catalog [get]
func swaggerCatalogDoc() {}

// @Summary		隐藏公开项
// @Tags			me
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"类型和单项 ID，或 all=true 操作整个分组"
// @Success		200		{object}	response.Envelope
// @Router			/api/me/hidden [post]
func swaggerHideDoc() {}

// @Summary		恢复隐藏项
// @Tags			me
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"类型和单项 ID，或 all=true 操作整个分组"
// @Success		200		{object}	response.Envelope
// @Router			/api/me/hidden [delete]
func swaggerUnhideDoc() {}

// @Summary		公开标签
// @Tags			admin-tags
// @Security		BearerAuth
// @Produce		json
// @Success		200	{object}	response.Envelope
// @Router			/api/admin/tags [get]
func swaggerAdminTagsDoc() {}

// @Summary		新建公开标签
// @Tags			admin-tags
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"标签"
// @Success		200		{object}	response.Envelope
// @Router			/api/admin/tags [post]
func swaggerCreateAdminTagDoc() {}

// @Summary		更新公开标签
// @Tags			admin-tags
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			id		path		int		true	"标签 ID"
// @Param			body	body		object	true	"标签"
// @Success		200		{object}	response.Envelope
// @Router			/api/admin/tags/{id} [put]
func swaggerUpdateAdminTagDoc() {}

// @Summary		删除公开标签
// @Tags			admin-tags
// @Security		BearerAuth
// @Produce		json
// @Param			id	path		int	true	"标签 ID"
// @Success		200	{object}	response.Envelope
// @Router			/api/admin/tags/{id} [delete]
func swaggerDeleteAdminTagDoc() {}

// @Summary		公开标签排序
// @Tags			admin-tags
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"新顺序"
// @Success		200		{object}	response.Envelope
// @Router			/api/admin/reorder/tags [put]
func swaggerReorderAdminTagsDoc() {}

// @Summary		用户列表
// @Tags			admin-users
// @Security		BearerAuth
// @Produce		json
// @Success		200	{object}	response.Envelope
// @Router			/api/admin/users [get]
func swaggerUsersDoc() {}

// @Summary		创建用户
// @Tags			admin-users
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"账号"
// @Success		200		{object}	response.Envelope
// @Router			/api/admin/users [post]
func swaggerCreateUserDoc() {}

// @Summary		删除用户
// @Tags			admin-users
// @Security		BearerAuth
// @Produce		json
// @Param			id	path		int	true	"用户 ID"
// @Success		200	{object}	response.Envelope
// @Router			/api/admin/users/{id} [delete]
func swaggerDeleteUserDoc() {}

// @Summary		重置用户密码
// @Tags			admin-users
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			id		path		int		true	"用户 ID"
// @Param			body	body		object	true	"新密码"
// @Success		200		{object}	response.Envelope
// @Router			/api/admin/users/{id}/password [put]
func swaggerResetPasswordDoc() {}

// @Summary		设置注册开关
// @Tags			admin-settings
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"enabled"
// @Success		200		{object}	response.Envelope
// @Router			/api/admin/settings/registration [put]
func swaggerSetRegistrationDoc() {}

// @Summary		设置站点外观
// @Tags			admin-settings
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"外观"
// @Success		200		{object}	response.Envelope
// @Router			/api/admin/settings/theme [put]
func swaggerSetThemeDoc() {}

// @Summary		设置站点品牌
// @Tags			admin-settings
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"品牌"
// @Success		200		{object}	response.Envelope
// @Router			/api/admin/settings/branding [put]
func swaggerSetBrandingDoc() {}

// @Summary		恢复默认品牌
// @Tags			admin-settings
// @Security		BearerAuth
// @Produce		json
// @Success		200	{object}	response.Envelope
// @Router			/api/admin/settings/branding [delete]
func swaggerResetBrandingDoc() {}

// @Summary		公开日程
// @Tags			admin-events
// @Security		BearerAuth
// @Produce		json
// @Success		200	{object}	response.Envelope
// @Router			/api/admin/events [get]
func swaggerAdminEventsDoc() {}

// @Summary		新建公开日程
// @Tags			admin-events
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"日程"
// @Success		200		{object}	response.Envelope
// @Router			/api/admin/events [post]
func swaggerCreateAdminEventDoc() {}

// @Summary		更新公开日程
// @Tags			admin-events
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			id		path		int		true	"日程 ID"
// @Param			body	body		object	true	"日程"
// @Success		200		{object}	response.Envelope
// @Router			/api/admin/events/{id} [put]
func swaggerUpdateAdminEventDoc() {}

// @Summary		删除公开日程
// @Tags			admin-events
// @Security		BearerAuth
// @Produce		json
// @Param			id	path		int	true	"日程 ID"
// @Success		200	{object}	response.Envelope
// @Router			/api/admin/events/{id} [delete]
func swaggerDeleteAdminEventDoc() {}

// @Summary		订阅列表
// @Tags			admin-feeds
// @Security		BearerAuth
// @Produce		json
// @Success		200	{object}	response.Envelope
// @Router			/api/admin/feeds [get]
func swaggerFeedsDoc() {}

// @Summary		新建订阅
// @Tags			admin-feeds
// @Security		BearerAuth
// @Accept			json
// @Produce		json
// @Param			body	body		object	true	"订阅"
// @Success		200		{object}	response.Envelope
// @Router			/api/admin/feeds [post]
func swaggerCreateFeedDoc() {}

// @Summary		删除订阅
// @Tags			admin-feeds
// @Security		BearerAuth
// @Produce		json
// @Param			id	path		int	true	"订阅 ID"
// @Success		200	{object}	response.Envelope
// @Router			/api/admin/feeds/{id} [delete]
func swaggerDeleteFeedDoc() {}

// @Summary		同步订阅
// @Tags			admin-feeds
// @Security		BearerAuth
// @Produce		json
// @Param			id	path		int	true	"订阅 ID"
// @Success		200	{object}	response.Envelope
// @Router			/api/admin/feeds/{id}/sync [post]
func swaggerSyncFeedDoc() {}
