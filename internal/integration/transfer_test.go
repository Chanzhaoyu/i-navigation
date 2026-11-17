package integration

import (
	"strings"
	"testing"

	"github.com/Chanzhaoyu/i-navigation/internal/model"
	"github.com/Chanzhaoyu/i-navigation/internal/service"
)

func TestTransferRoundTrip(t *testing.T) {
	_, sourceDB := openTestDB(t)
	categories := service.NewCategoryService(sourceDB)
	links := service.NewLinkService(sourceDB)
	tags := service.NewTagService(sourceDB)

	category, err := categories.Create(service.CategoryInput{
		Name: "开发", Icon: "lucide:code", Enabled: boolPtr(true),
	})
	if err != nil {
		t.Fatal(err)
	}
	label := "测试版"
	link, err := links.Create(service.LinkInput{
		CategoryID: category.ID,
		Name:       "Example & Docs",
		URL:        "https://example.com/{{version}}",
		Label:      &label,
		Envs: []service.EnvInput{
			{Name: "正式", URL: "https://example.com/{{version}}", IsDefault: true},
			{Name: "测试", URL: "https://test.example.com/{{version}}", Color: "#d97706"},
		},
		Params: []service.ParamInput{
			{Key: "version", Label: "版本", Default: "v1", Type: "text", Required: true},
		},
		Description: "文档",
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := tags.Create(service.TagInput{
		Name: "Example", URL: "https://example.com", Icon: "favicon", Enabled: boolPtr(true),
	}); err != nil {
		t.Fatal(err)
	}

	transfer := service.NewTransferService(sourceDB)
	jsonBackup, err := transfer.ExportJSON()
	if err != nil {
		t.Fatal(err)
	}
	htmlBackup, err := transfer.ExportHTML()
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(htmlBackup), "Example &amp; Docs") {
		t.Fatalf("HTML export did not escape the title: %s", htmlBackup)
	}

	_, targetDB := openTestDB(t)
	target := service.NewTransferService(targetDB)
	result, err := target.ImportJSON(jsonBackup)
	if err != nil {
		t.Fatal(err)
	}
	if result.CategoriesCreated != 1 || result.LinksCreated != 1 || result.TagsCreated != 1 {
		t.Fatalf("unexpected import result: %#v", result)
	}

	var importedLink model.Link
	if err := targetDB.Preload("Envs").Preload("Params").First(&importedLink).Error; err != nil {
		t.Fatal(err)
	}
	if importedLink.Name != link.Name || importedLink.URL != link.URL {
		t.Fatalf("imported link %#v", importedLink)
	}
	if importedLink.Label == nil || *importedLink.Label != label {
		t.Fatalf("label lost in transfer: %+v", importedLink)
	}
	if len(importedLink.Envs) != 2 || len(importedLink.Params) != 1 {
		t.Fatalf("shape lost in transfer: %#v", importedLink)
	}

	again, err := target.ImportJSON(jsonBackup)
	if err != nil {
		t.Fatal(err)
	}
	if again.LinksSkipped != 1 || again.TagsSkipped != 1 || again.CategoriesReused != 1 {
		t.Fatalf("second import should only skip duplicates: %#v", again)
	}

	var linkCount int64
	if err := targetDB.Model(&model.Link{}).Count(&linkCount).Error; err != nil {
		t.Fatal(err)
	}
	if linkCount != 1 {
		t.Fatalf("duplicate import created %d links", linkCount)
	}
}

func TestImportBrowserBookmarksHTML(t *testing.T) {
	_, db := openTestDB(t)
	html := `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<DL><p>
  <DT><H3>Bookmarks bar</H3>
  <DL><p>
    <DT><H3>开发</H3>
    <DL><p>
      <DT><A HREF="https://go.dev">Go &amp; Docs</A>
    </DL><p>
    <DT><A HREF="https://example.com">根书签</A>
  </DL><p>
</DL><p>`
	result, err := service.NewTransferService(db).ImportHTML([]byte(html))
	if err != nil {
		t.Fatal(err)
	}
	if result.CategoriesCreated != 2 || result.LinksCreated != 2 {
		t.Fatalf("unexpected HTML import: %#v", result)
	}
	var names []string
	if err := db.Model(&model.Category{}).Order("name").Pluck("name", &names).Error; err != nil {
		t.Fatal(err)
	}
	if len(names) != 2 || names[0] != "导入的书签" || names[1] != "开发" {
		t.Fatalf("unexpected categories: %#v", names)
	}
	var title string
	if err := db.Model(&model.Link{}).Where("url = ?", "https://go.dev").Pluck("name", &title).Error; err != nil {
		t.Fatal(err)
	}
	if title != "Go & Docs" {
		t.Fatalf("HTML entities were not decoded: %q", title)
	}
}

func boolPtr(value bool) *bool {
	return &value
}
