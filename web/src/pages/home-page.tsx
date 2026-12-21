import { useMutation, useMutationState, useQuery } from "@tanstack/react-query";
import { CalendarDays, LayoutGrid, List, Trash2 } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { toast } from "sonner";

import { BannerWeather } from "@/components/banner-weather";
import { CommandPalette } from "@/components/command-palette";
import { ConfirmDelete } from "@/components/confirm-delete";
import { CountdownStrip } from "@/components/countdown-strip";
import { Field } from "@/components/field";
import { HeroPoetry } from "@/components/hero-poetry";
import { LinkCard } from "@/components/link-card";
import { AppIcon } from "@/components/site-icon";
import { SiteHeader } from "@/components/site-header";
import { TagStrip } from "@/components/tag-strip";
import { useTheme } from "@/components/theme-provider";
import { ToolsDialog } from "@/components/tools-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { WorkspaceFilterButton } from "@/components/workspace-filter";
import {
  WorkspaceMobileNavigation,
  WorkspaceSidebar,
  type WorkspaceView,
} from "@/components/workspace-sidebar";
import { api, getToken } from "@/lib/api";
import { linkAddressError } from "@/lib/format";
import {
  availableEnvironmentFilters,
  groupEnvironmentVariants,
  linkEnvironmentFilter,
} from "@/lib/link-environment";
import { lunarLabel } from "@/lib/lunar";
import { invalidateNavigation, queryClient, queryKeys } from "@/lib/query";
import { useCommandPalette } from "@/lib/use-command-palette";
import type { PublicLink, VisitStat } from "@/lib/types";

const ownershipOptions = [
  { id: "all", label: "全部来源" },
  { id: "public", label: "公共链接" },
  { id: "mine", label: "我的链接" },
] as const;
const sortOptions = [
  { id: "default", label: "默认顺序" },
  { id: "name", label: "按名称" },
  { id: "recent", label: "按最近访问" },
  { id: "frequent", label: "按访问频率" },
] as const;
const displayOptions = [
  { id: "card", label: "卡片视图", icon: LayoutGrid },
  { id: "list", label: "列表视图", icon: List },
] as const;
const favoriteMutationKey = ["workspace-favorite"] as const;

type Ownership = (typeof ownershipOptions)[number]["id"];
type SortMode = (typeof sortOptions)[number]["id"];
type DisplayMode = (typeof displayOptions)[number]["id"];
type CatalogLink = PublicLink & { categoryId: number };

function readPreference(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function readChoice<T extends string>(
  key: string,
  choices: readonly T[],
  initial: T,
): T {
  const stored = readPreference(key);
  return choices.find((choice) => choice === stored) ?? initial;
}

function storeChoice(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

function sortLinks<T extends PublicLink>(
  links: T[],
  sort: SortMode,
  visits: Map<number, VisitStat>,
) {
  if (sort === "default")
    return groupEnvironmentVariants([...links].sort((a, b) => a.sort - b.sort));
  const timestamp = (id: number) =>
    Date.parse(visits.get(id)?.lastVisitedAt ?? "") || 0;
  const count = (id: number) => visits.get(id)?.count ?? 0;
  return [...links].sort((a, b) => {
    if (sort === "name")
      return a.name.localeCompare(b.name, "zh") || a.id - b.id;
    if (sort === "frequent")
      return (
        count(b.id) - count(a.id) ||
        timestamp(b.id) - timestamp(a.id) ||
        a.sort - b.sort
      );
    return timestamp(b.id) - timestamp(a.id) || a.sort - b.sort;
  });
}

const visitTimeFormat = new Intl.RelativeTimeFormat("zh-CN", {
  numeric: "auto",
});

function visitTime(value: string) {
  const age = Math.max(0, Date.now() - Date.parse(value));
  if (age < 60_000) return "刚刚";
  if (age < 3_600_000)
    return visitTimeFormat.format(-Math.floor(age / 60_000), "minute");
  if (age < 86_400_000)
    return visitTimeFormat.format(-Math.floor(age / 3_600_000), "hour");
  if (age < 604_800_000)
    return visitTimeFormat.format(-Math.floor(age / 86_400_000), "day");
  return new Date(value).toLocaleDateString("zh-CN");
}

function greeting(name?: string) {
  const hour = new Date().getHours();
  const hello =
    hour < 5
      ? "夜深了"
      : hour < 11
        ? "早上好"
        : hour < 14
          ? "中午好"
          : hour < 18
            ? "下午好"
            : "晚上好";
  return name ? `${hello}，${name}` : hello;
}

function todayLabel() {
  const now = new Date();
  const week = ["日", "一", "二", "三", "四", "五", "六"][now.getDay()];
  return `${now.getMonth() + 1}月${now.getDate()}日 星期${week}`;
}

export function HomePage() {
  const palette = useCommandPalette();
  const {
    appearance: { bannerStyle, bannerImage, bannerWeather },
  } = useTheme();
  const [toolsOpen, setToolsOpen] = useState(false);
  const loggedIn = !!getToken();
  const tags = useQuery({
    queryKey: queryKeys.tags(loggedIn),
    queryFn: api.tags,
  });
  const me = useQuery({
    queryKey: queryKeys.me,
    queryFn: api.me,
    enabled: loggedIn,
  });
  const navigation = useQuery({
    queryKey: queryKeys.navigation,
    queryFn: api.navigation,
  });
  const favorites = useQuery({
    queryKey: queryKeys.favorites,
    queryFn: api.favorites,
    enabled: loggedIn,
  });
  const activity = useQuery({
    queryKey: queryKeys.widgetData,
    queryFn: api.widgetData,
    enabled: loggedIn,
  });
  const [today] = useState(todayLabel);
  const [todayLunar] = useState(() => {
    const now = new Date();
    return lunarLabel(now.getFullYear(), now.getMonth() + 1, now.getDate());
  });
  const [view, setView] = useState<WorkspaceView>("all");
  const [ownership, setOwnership] = useState<Ownership>(() =>
    readChoice(
      "nav.workspaceOwnership",
      ownershipOptions.map(({ id }) => id),
      "all",
    ),
  );
  const [environmentPreference, setEnvironmentPreference] = useState(
    () => readPreference("nav.workspaceEnvironment") ?? "all",
  );
  const [display, setDisplay] = useState<DisplayMode>(() =>
    readChoice("nav.workspaceDisplay", ["card", "list"], "card"),
  );
  const [collapsed, setCollapsed] = useState(
    () =>
      readChoice(
        "nav.workspaceSidebar",
        ["expanded", "collapsed"],
        "expanded",
      ) === "collapsed",
  );
  const [sort, setSort] = useState<SortMode>(() =>
    readChoice(
      "nav.workspaceSort",
      sortOptions.map(({ id }) => id),
      "default",
    ),
  );
  const [editing, setEditing] = useState<CatalogLink | null>(null);
  const [clearingVisits, setClearingVisits] = useState(false);

  const categories = useMemo(() => navigation.data ?? [], [navigation.data]);
  const environments = useMemo(
    () => availableEnvironmentFilters(categories.flatMap(({ links }) => links)),
    [categories],
  );
  const selectedEnvironment =
    environments.find(({ id }) => id === environmentPreference) ??
    environments[0];
  const environment = selectedEnvironment.id;
  const sortChoices = sortOptions.filter(
    ({ id }) => loggedIn || id === "name" || id === "default",
  );
  const sortMode = sortChoices.some(({ id }) => id === sort) ? sort : "default";
  const ownershipMode = loggedIn ? ownership : "all";
  const favoriteIds = useMemo(
    () => new Set(favorites.data?.ids ?? []),
    [favorites.data],
  );
  const visits = useMemo(
    () =>
      new Map(
        (activity.data?.visits ?? []).map((visit) => [visit.linkId, visit]),
      ),
    [activity.data],
  );
  const recentIds =
    activity.data?.visits?.map(({ linkId }) => linkId) ??
    activity.data?.recent.map(({ id }) => id) ??
    [];
  const groups = [
    {
      label: "公共项目",
      categories: categories.filter(({ ownerId }) => ownerId == null),
    },
    {
      label: "个人项目",
      categories: categories.filter(({ ownerId }) => ownerId != null),
    },
  ];
  const counts = {
    all: categories.reduce((sum, category) => sum + category.links.length, 0),
    saved: favoriteIds.size,
    recent: recentIds.length,
  };
  const filtered = useMemo(
    () =>
      categories.map((category) => ({
        ...category,
        links:
          environment === "all"
            ? category.links
            : category.links.filter(
                (link) => linkEnvironmentFilter(link.label) === environment,
              ),
      })),
    [categories, environment],
  );
  const indexed = useMemo(
    () =>
      new Map(
        filtered.flatMap((category) =>
          category.links.map(
            (link) => [link.id, { ...link, categoryId: category.id }] as const,
          ),
        ),
      ),
    [filtered],
  );
  const recentLinks = recentIds.flatMap((id) => indexed.get(id) ?? []);
  const project =
    typeof view === "number"
      ? categories.find(({ id }) => id === view)
      : undefined;
  const activeView =
    (typeof view === "number" && !project) ||
    (!loggedIn && (view === "saved" || view === "recent"))
      ? "all"
      : view;
  const isOverview = activeView === "all";
  const activeFilterCount =
    (environment !== "all" ? 1 : 0) +
    (isOverview && ownershipMode !== "all" ? 1 : 0) +
    (sortMode !== "default" ? 1 : 0);
  const sections =
    activeView === "recent"
      ? []
      : filtered.flatMap((category) => {
          if (typeof activeView === "number" && category.id !== activeView)
            return [];
          if (
            isOverview &&
            ownershipMode === "public" &&
            category.ownerId != null
          )
            return [];
          const links = category.links.filter((link) => {
            if (activeView === "saved") return favoriteIds.has(link.id);
            if (isOverview && ownershipMode === "mine")
              return link.ownerId != null;
            if (isOverview && ownershipMode === "public")
              return link.ownerId == null;
            return true;
          });
          const hideEmpty =
            environment !== "all" ||
            activeView === "saved" ||
            (isOverview &&
              ownershipMode === "mine" &&
              category.ownerId == null);
          return links.length || !hideEmpty ? [{ ...category, links }] : [];
        });
  const sectionCount = sections.length;
  const linkCount =
    activeView === "recent"
      ? recentLinks.length
      : sections.reduce((sum, category) => sum + category.links.length, 0);
  const title =
    project?.name ??
    (activeView === "saved"
      ? "我的收藏"
      : activeView === "recent"
        ? "最近访问"
        : "链接目录");
  const viewQuery =
    activeView === "recent"
      ? activity
      : activeView === "saved"
        ? favorites
        : navigation;
  const loading = navigation.isLoading || viewQuery.isLoading;
  const failed = navigation.isError
    ? navigation
    : viewQuery.isError
      ? viewQuery
      : null;

  function selectView(next: WorkspaceView) {
    setView(next);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function selectEnvironment(next: string) {
    setEnvironmentPreference(next);
    storeChoice("nav.workspaceEnvironment", next);
  }

  function selectOwnership(next: Ownership) {
    setOwnership(next);
    storeChoice("nav.workspaceOwnership", next);
  }

  function selectSort(next: SortMode) {
    setSort(next);
    storeChoice("nav.workspaceSort", next);
  }

  const toggleFavorite = useMutation({
    mutationKey: favoriteMutationKey,
    mutationFn: (id: number) =>
      favoriteIds.has(id) ? api.removeFavorite(id) : api.addFavorite(id),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.favorites }),
        queryClient.invalidateQueries({ queryKey: queryKeys.widgetData }),
      ]),
    onError: (error: Error) => toast.error(error.message),
  });
  const clearVisits = useMutation({
    mutationFn: api.clearVisits,
    onSuccess: ({ deleted }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.widgetData });
      toast.success(
        deleted > 0 ? `已清除 ${deleted} 条最近访问记录` : "最近访问记录已清空",
      );
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const forgetVisit = useMutation({
    mutationFn: api.deleteVisit,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.widgetData });
      toast.success("已从最近访问中移除");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const pendingFavorites = useMutationState({
    filters: { mutationKey: favoriteMutationKey, status: "pending" },
    select: (mutation) => mutation.state.variables,
  });
  const shortcuts = tags.data ?? [];

  const pendingFavoriteIds = useMemo(
    () => new Set(pendingFavorites as number[]),
    [pendingFavorites],
  );
  const latest = useRef({
    toggleFavorite,
    forgetVisit,
    favoriteIds,
    editLink: setEditing,
    categoryOfLink: new Map<number, number>(),
  });
  const categoryOfLink = useMemo(() => {
    const map = new Map<number, number>();
    for (const category of categories)
      for (const link of category.links) map.set(link.id, category.id);
    return map;
  }, [categories]);
  useEffect(() => {
    latest.current = {
      toggleFavorite,
      forgetVisit,
      favoriteIds,
      editLink: setEditing,
      categoryOfLink,
    };
  }, [toggleFavorite, forgetVisit, favoriteIds, categoryOfLink]);
  const ownedIds = useMemo(() => {
    const ids = new Set<number>();
    if (me.data) {
      for (const category of categories) {
        for (const link of category.links)
          if (link.ownerId === me.data.id) ids.add(link.id);
      }
    }
    return ids;
  }, [categories, me.data]);

  const onToggleFavorite = useCallback((id: number) => {
    void latest.current.toggleFavorite.mutateAsync(id).catch(() => {});
  }, []);
  const onForgetVisit = useCallback((id: number) => {
    void latest.current.forgetVisit.mutateAsync(id).catch(() => {});
  }, []);
  const onEditLink = useCallback((link: PublicLink) => {
    latest.current.editLink({
      ...link,
      categoryId: latest.current.categoryOfLink.get(link.id) ?? 0,
    });
  }, []);

  function renderLink(
    link: PublicLink,
    _categoryId: number,
    { showVisit = false } = {},
  ) {
    const visitedAt = showVisit
      ? visits.get(link.id)?.lastVisitedAt
      : undefined;
    return (
      <LinkCard
        key={link.id}
        link={link}
        favorited={favoriteIds.has(link.id)}
        owned={ownedIds.has(link.id)}
        favoritePending={pendingFavoriteIds.has(link.id)}
        onToggleFavorite={onToggleFavorite}
        onEdit={onEditLink}
        onForgetVisit={activeView === "recent" ? onForgetVisit : undefined}
        visit={
          visitedAt
            ? { dateTime: visitedAt, label: visitTime(visitedAt) }
            : undefined
        }
      />
    );
  }

  return (
    <div
      className="workspace relative min-h-svh"
      data-sidebar={collapsed ? "collapsed" : "expanded"}
    >
      <div className="workspace-header-stack sticky top-0 z-40">
        <SiteHeader
          onHome={() => selectView("all")}
          onSearch={() => palette.setOpen(true)}
          onTools={() => setToolsOpen(true)}
        />
        <WorkspaceMobileNavigation
          groups={groups}
          loggedIn={loggedIn}
          view={activeView}
          onSelect={selectView}
        />
      </div>
      <div className="workspace-frame workspace-layout mx-auto">
        <WorkspaceSidebar
          groups={groups}
          loggedIn={loggedIn}
          view={activeView}
          onSelect={selectView}
          counts={counts}
          collapsed={collapsed}
          onToggle={() => {
            setCollapsed(!collapsed);
            storeChoice(
              "nav.workspaceSidebar",
              collapsed ? "expanded" : "collapsed",
            );
          }}
        />
        <main className="workspace-main min-w-0 pb-12">
          {isOverview && <CountdownStrip />}
          {isOverview && bannerStyle !== "off" && (
            <section
              className="hero"
              data-style={bannerStyle}
              aria-label="今日概览"
              style={
                bannerStyle === "image" && bannerImage
                  ? ({
                      "--banner-image": `url(${JSON.stringify(bannerImage)})`,
                    } as CSSProperties)
                  : undefined
              }
            >
              <div className="hero-body min-w-0">
                <p className="hero-eyebrow">今日工作台</p>
                <p className="hero-title">
                  {greeting(me.data?.displayName || me.data?.username)}
                </p>
                <div className="hero-meta">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays aria-hidden className="size-3.5 shrink-0" />
                    {today}
                  </span>
                  {todayLunar && (
                    <span className="workspace-lunar">{todayLunar}</span>
                  )}
                  {loggedIn && bannerWeather && <BannerWeather />}
                </div>
              </div>
              <div className="hero-side min-w-0">
                <HeroPoetry />
                <div className="hero-stats" role="list" aria-label="目录统计">
                  <div className="hero-stat" role="listitem">
                    <span className="hero-stat-value">{counts.all}</span>
                    <span className="hero-stat-label">个链接</span>
                  </div>
                  <div className="hero-stat" role="listitem">
                    <span className="hero-stat-value">{sectionCount}</span>
                    <span className="hero-stat-label">个分类</span>
                  </div>
                  {loggedIn && (
                    <div className="hero-stat" role="listitem">
                      <span className="hero-stat-value">{counts.saved}</span>
                      <span className="hero-stat-label">个收藏</span>
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}
          <section
            className="workspace-directory"
            aria-labelledby="directory-heading"
          >
            <div
              className="workspace-directory-heading"
              data-compact={isOverview ? "" : undefined}
            >
              <div
                className={
                  isOverview ? "workspace-directory-controls" : "min-w-0"
                }
                role={isOverview ? "group" : undefined}
                aria-label={isOverview ? "常用入口" : undefined}
              >
                <h1
                  id="directory-heading"
                  className={isOverview ? "sr-only" : "workspace-title"}
                >
                  {title}
                </h1>
                {isOverview ? (
                  shortcuts.length > 0 && <TagStrip tags={shortcuts} />
                ) : (
                  <div className="workspace-directory-summary">
                    <p className="workspace-directory-count" aria-live="polite">
                      {linkCount} 个链接
                    </p>
                  </div>
                )}
              </div>
              <div
                className="workspace-directory-controls"
                role="group"
                aria-label="链接目录设置"
              >
                <WorkspaceFilterButton
                  activeCount={activeFilterCount}
                  onReset={() => {
                    selectEnvironment("all");
                    selectOwnership("all");
                    selectSort("default");
                  }}
                  groups={[
                    {
                      id: "environment",
                      label: "环境",
                      value: environment,
                      options: environments,
                      onChange: selectEnvironment,
                    },
                    ...(loggedIn && isOverview
                      ? [
                          {
                            id: "ownership",
                            label: "来源",
                            value: ownershipMode,
                            options: ownershipOptions,
                            onChange: (id: string) =>
                              selectOwnership(id as Ownership),
                          },
                        ]
                      : []),
                    {
                      id: "sort",
                      label: "排序",
                      value: sortMode,
                      options: sortChoices.map((option) =>
                        option.id === "default" && activeView === "recent"
                          ? { ...option, label: "默认（最近访问）" }
                          : option,
                      ),
                      onChange: (id: string) => selectSort(id as SortMode),
                    },
                  ]}
                />
                {activeView === "recent" && recentLinks.length > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={clearVisits.isPending}
                    onClick={() => setClearingVisits(true)}
                  >
                    <Trash2 aria-hidden />
                    清除记录
                  </Button>
                )}
                <div
                  className="workspace-display"
                  role="group"
                  aria-label="显示方式"
                >
                  {displayOptions.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={display === id}
                      aria-label={label}
                      title={label}
                      onClick={() => {
                        setDisplay(id);
                        storeChoice("nav.workspaceDisplay", id);
                      }}
                    >
                      <Icon aria-hidden className="size-4" />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {loading ? (
              <div className="nav-grid" data-view={display} aria-busy="true">
                {Array.from({ length: 8 }, (_, index) => (
                  <Skeleton key={index} className="h-20 rounded-lg" />
                ))}
              </div>
            ) : failed ? (
              <div className="workspace-empty">
                <p role="alert">
                  {failed.error?.message || "链接没有加载出来"}
                </p>
                <Button
                  className="mt-3"
                  variant="outline"
                  onClick={() => void failed.refetch()}
                >
                  重试
                </Button>
              </div>
            ) : linkCount === 0 && sections.length === 0 ? (
              <div className="workspace-empty">
                <p>
                  {environment === "all"
                    ? "这里还没有链接。"
                    : "所选环境下没有链接。"}
                </p>
                {environment !== "all" && (
                  <Button
                    className="mt-3"
                    variant="outline"
                    size="sm"
                    onClick={() => selectEnvironment("all")}
                  >
                    查看全部环境
                  </Button>
                )}
              </div>
            ) : activeView === "recent" ? (
              <div className="nav-grid" data-view={display}>
                {(sortMode === "default"
                  ? recentLinks
                  : sortLinks(recentLinks, sortMode, visits)
                ).map((link) =>
                  renderLink(link, link.categoryId, { showVisit: true }),
                )}
              </div>
            ) : (
              <div className="workspace-groups">
                {sections.map((category) => (
                  <section
                    key={category.id}
                    aria-labelledby={
                      typeof activeView === "number"
                        ? "directory-heading"
                        : `cat-title-${category.id}`
                    }
                  >
                    {typeof activeView !== "number" && (
                      <h2
                        id={`cat-title-${category.id}`}
                        className="workspace-group-title"
                      >
                        {category.icon && (
                          <AppIcon
                            name={category.name}
                            icon={category.icon}
                            className="size-6 rounded-md"
                          />
                        )}
                        <span className="workspace-group-name">
                          {category.name}
                        </span>
                        {category.ownerId != null && (
                          <Badge
                            variant="secondary"
                            className="h-4 px-1.5 text-[12.5px]"
                          >
                            我的
                          </Badge>
                        )}
                        <span className="workspace-group-count">
                          {category.links.length}
                        </span>
                      </h2>
                    )}
                    {category.links.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        这个分类还没有启用的链接。
                      </p>
                    ) : (
                      <div className="nav-grid" data-view={display}>
                        {sortLinks(category.links, sortMode, visits).map(
                          (link) => renderLink(link, category.id),
                        )}
                      </div>
                    )}
                  </section>
                ))}
              </div>
            )}
          </section>
        </main>
      </div>
      {editing && (
        <OwnedLinkDialog
          key={editing.id}
          link={editing}
          onOpenChange={(open) => !open && setEditing(null)}
        />
      )}
      <CommandPalette
        open={palette.open}
        onOpenChange={palette.setOpen}
        onHome={() => selectView("all")}
        categories={filtered}
        recentLinks={recentLinks}
        tags={shortcuts}
        environmentLabel={
          environment === "all" ? undefined : selectedEnvironment.label
        }
      />
      <ToolsDialog open={toolsOpen} onOpenChange={setToolsOpen} />
      <ConfirmDelete
        open={clearingVisits}
        title="清除最近访问记录？"
        description="会清空全部访问时间和次数，但不会删除链接或收藏。此操作无法撤销。"
        confirmLabel="清除"
        onOpenChange={setClearingVisits}
        onConfirm={() => {
          setClearingVisits(false);
          clearVisits.mutate();
        }}
      />
    </div>
  );
}

function OwnedLinkDialog({
  link,
  onOpenChange,
}: {
  link: PublicLink & { categoryId: number };
  onOpenChange: (open: boolean) => void;
}) {
  const [name, setName] = useState(link.name);
  const [url, setUrl] = useState(link.url);
  const [label, setLabel] = useState(link.label ?? "");
  const [description, setDescription] = useState(link.description);
  const save = useMutation({
    mutationFn: () => {
      if (!name.trim()) throw new Error("请填写名称");
      const error = linkAddressError(url);
      if (error) throw new Error(error);
      return api.updateMyLink(link.id, {
        categoryId: link.categoryId,
        name,
        url,
        label,
        description,
        icon: link.icon,
        enabled: true,
      });
    },
    onSuccess: async () => {
      toast.success("链接已保存");
      onOpenChange(false);
      await Promise.all([
        invalidateNavigation(),
        queryClient.invalidateQueries({ queryKey: queryKeys.me }),
      ]);
    },
    onError: (error: Error) => toast.error(error.message),
  });
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>编辑链接</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-3"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <Input
            value={name}
            required
            onChange={(event) => setName(event.target.value)}
            aria-label="名称"
          />
          <Input
            value={url}
            required
            inputMode="url"
            onChange={(event) => setUrl(event.target.value)}
            aria-label="链接"
          />
          <Field label="标识（选填）" htmlFor="owned-link-label">
            <Input
              id="owned-link-label"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="如：测试版"
            />
          </Field>
          <Textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            aria-label="描述"
            rows={2}
          />
          <DialogFooter>
            <Button type="submit" disabled={save.isPending}>
              保存
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
