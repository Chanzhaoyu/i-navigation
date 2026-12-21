package service

import (
	"context"
	"encoding/json"
	"math/rand/v2"
	"net/http"
	"strings"
	"time"
)

const poetryEndpoint = "https://v1.jinrishici.com/all.json"

// Poetry 是首页展示的古诗词。字段沿用 jinrishici 的响应，前端直接拼来源和搜索链接。
type Poetry struct {
	Content  string `json:"content"`
	Origin   string `json:"origin"`
	Author   string `json:"author"`
	Category string `json:"category"`
}

// 上游不可用时用这些句子兜底，保证首页顶部不会空白。
var fallbackPoems = []Poetry{
	{Content: "青箬笠，绿蓑衣，斜风细雨不须归。", Origin: "渔歌子", Author: "张志和", Category: "古诗文"},
	{Content: "纸上得来终觉浅，绝知此事要躬行。", Origin: "冬夜读书示子聿", Author: "陆游", Category: "古诗文"},
	{Content: "海内存知己，天涯若比邻。", Origin: "送杜少府之任蜀州", Author: "王勃", Category: "古诗文"},
	{Content: "会当凌绝顶，一览众山小。", Origin: "望岳", Author: "杜甫", Category: "古诗文"},
	{Content: "采菊东篱下，悠然见南山。", Origin: "饮酒·其五", Author: "陶渊明", Category: "古诗文"},
	{Content: "长风破浪会有时，直挂云帆济沧海。", Origin: "行路难·其一", Author: "李白", Category: "古诗文"},
	{Content: "山重水复疑无路，柳暗花明又一村。", Origin: "游山西村", Author: "陆游", Category: "古诗文"},
	{Content: "欲穷千里目，更上一层楼。", Origin: "登鹳雀楼", Author: "王之涣", Category: "古诗文"},
	{Content: "明月松间照，清泉石上流。", Origin: "山居秋暝", Author: "王维", Category: "古诗文"},
	{Content: "落霞与孤鹜齐飞，秋水共长天一色。", Origin: "滕王阁序", Author: "王勃", Category: "古诗文"},
	{Content: "不畏浮云遮望眼，自缘身在最高层。", Origin: "登飞来峰", Author: "王安石", Category: "古诗文"},
	{Content: "春眠不觉晓，处处闻啼鸟。", Origin: "春晓", Author: "孟浩然", Category: "古诗文"},
}

// PoetryService 每次调用都取一首新诗，不做按日缓存；上游异常时随机返回内置诗句。
type PoetryService struct {
	client   *http.Client
	endpoint string
	pick     func(int) int
}

func NewPoetryService() *PoetryService {
	return &PoetryService{
		client:   newSafeHTTPClient(3 * time.Second),
		endpoint: poetryEndpoint,
		pick:     rand.IntN,
	}
}

func (s *PoetryService) Random(ctx context.Context) Poetry {
	if poem, ok := s.fetch(ctx); ok {
		return poem
	}
	return fallbackPoems[s.pick(len(fallbackPoems))]
}

func (s *PoetryService) fetch(ctx context.Context) (Poetry, bool) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, s.endpoint, nil)
	if err != nil {
		return Poetry{}, false
	}
	req.Header.Set("Accept", "application/json")
	res, err := s.client.Do(req)
	if err != nil {
		return Poetry{}, false
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return Poetry{}, false
	}
	body, err := readExternalBody(res.Body)
	if err != nil {
		return Poetry{}, false
	}
	var poem Poetry
	if err := json.Unmarshal(body, &poem); err != nil {
		return Poetry{}, false
	}
	poem.Content = strings.TrimSpace(poem.Content)
	poem.Origin = strings.TrimSpace(poem.Origin)
	poem.Author = strings.TrimSpace(poem.Author)
	poem.Category = strings.TrimSpace(poem.Category)
	if poem.Content == "" || poem.Origin == "" || poem.Author == "" {
		return Poetry{}, false
	}
	return poem, true
}
