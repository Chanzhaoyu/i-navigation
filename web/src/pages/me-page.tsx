import { DndContext, closestCenter } from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import {
  CalendarDays,
  EyeOff,
  FolderTree,
  GripVertical,
  KeyRound,
  LayoutDashboard,
  MonitorSmartphone,
  Palette,
  Pencil,
  Plus,
  Tags,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { AppearanceFields } from "@/components/appearance-fields";
import {
  ManagementLayout,
  ManagementMobileSelect,
} from "@/components/management-layout";
import { ProfileBrandingSection } from "@/components/branding-settings";
import { ConfirmDelete } from "@/components/confirm-delete";
import { EventEditorDialog } from "@/components/event-editor-dialog";
import { IconPicker, keepIconPickerOpen } from "@/components/icon-picker";
import { PasswordForm } from "@/components/password-form";
import { reorderById, useSortableSensors } from "@/components/sortable";
import { Field } from "@/components/field";
import { LinkLabel } from "@/components/link-label";
import { AppIcon } from "@/components/site-icon";
import { SortableTag } from "@/components/sortable-tag";
import { TagDialog } from "@/components/tag-dialog";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { COUNTDOWN_TYPE_LABEL, resolveCountdownType } from "@/lib/countdown";
import { linkAddressError } from "@/lib/format";
import { invalidateNavigation, queryClient, queryKeys } from "@/lib/query";
import type { CalendarEvent, Category, LinkRecord, Tag } from "@/lib/types";

export type MeSection =
  | "overview"
  | "library"
  | "tags"
  | "events"
  | "hidden"
  | "appearance"
  | "sessions"
  | "account";

const sections: {
  id: MeSection;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: "overview", label: "概览", icon: LayoutDashboard },
  { id: "library", label: "我的分类与链接", icon: FolderTree },
  { id: "tags", label: "我的标签", icon: Tags },
  { id: "events", label: "我的日程", icon: CalendarDays },
  { id: "hidden", label: "隐藏的公共内容", icon: EyeOff },
  { id: "appearance", label: "外观", icon: Palette },
  { id: "sessions", label: "登录设备", icon: MonitorSmartphone },
  { id: "account", label: "账号设置", icon: KeyRound },
];

async function refreshMine() {
  await queryClient.invalidateQueries({ queryKey: queryKeys.me });
  await invalidateNavigation();
  await queryClient.invalidateQueries({ queryKey: queryKeys.tagsAll });
  await queryClient.invalidateQueries({ queryKey: queryKeys.calendarAll });
  await queryClient.invalidateQueries({ queryKey: queryKeys.countdowns });
  await queryClient.invalidateQueries({ queryKey: queryKeys.favorites });
}

export function MePage() {
  const { section } = useSearch({ from: "/me" });
  const navigate = useNavigate({ from: "/me" });
  const me = useQuery({ queryKey: queryKeys.me, queryFn: api.me });
  const current = sections.find((item) => item.id === section) ?? sections[0];
  const selectSection = (next: MeSection) =>
    void navigate({ search: { section: next } });

  return (
    <ManagementLayout
      label="个人中心"
      title={current.label}
      mobileNavigation={
        <ManagementMobileSelect
          label="个人中心"
          value={current.id}
          options={sections.map((item) => ({
            value: item.id,
            label: item.label,
          }))}
          onChange={(value) =>
            void navigate({ search: { section: value as MeSection } })
          }
        />
      }
      navigation={sections.map((item) => (
        <Link
          key={item.id}
          to="/me"
          search={{ section: item.id }}
          activeOptions={{ exact: true, includeSearch: true }}
          inactiveProps={{
            "aria-current": current.id === item.id ? "page" : undefined,
          }}
          className="workspace-side-item"
        >
          <item.icon aria-hidden className="workspace-side-symbol" />
          <span>{item.label}</span>
        </Link>
      ))}
    >
      {me.isLoading ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : me.isError ? (
        <div className="interior-panel p-5" role="alert">
          <p>暂时无法读取账号信息。</p>
          <Button
            variant="outline"
            className="mt-3"
            onClick={() => void me.refetch()}
          >
            重试
          </Button>
        </div>
      ) : (
        <>
          {current.id === "overview" && (
            <Overview
              name={me.data?.displayName || me.data?.username || ""}
              onSelect={selectSection}
            />
          )}
          {current.id === "library" && <LibrarySection />}
          {current.id === "tags" && <TagsSection />}
          {current.id === "events" && <EventsSection />}
          {current.id === "hidden" && <HiddenSection />}
          {current.id === "appearance" && (
            <div className="interior-panel p-5 sm:p-6">
              <AppearanceFields />
            </div>
          )}
          {current.id === "sessions" && <SessionsSection />}
          {current.id === "account" && (
            <AccountSection username={me.data?.username ?? ""} />
          )}
        </>
      )}
    </ManagementLayout>
  );
}

function Overview({
  name,
  onSelect,
}: {
  name: string;
  onSelect: (section: MeSection) => void;
}) {
  const categories = useQuery({
    queryKey: queryKeys.meCategories,
    queryFn: api.myCategories,
  });
  const links = useQuery({ queryKey: queryKeys.meLinks, queryFn: api.myLinks });
  const tags = useQuery({ queryKey: queryKeys.meTags, queryFn: api.myTags });
  const events = useQuery({
    queryKey: queryKeys.meEvents,
    queryFn: api.myEvents,
  });
  const cards = [
    ["分类", categories.data?.length, "library", FolderTree],
    ["链接", links.data?.length, "library", LayoutDashboard],
    ["标签", tags.data?.length, "tags", Tags],
    ["日程", events.data?.length, "events", CalendarDays],
  ] as const;
  const recentLinks = useMemo(
    () =>
      [...(links.data ?? [])]
        .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
        .slice(0, 5),
    [links.data],
  );
  return (
    <div className="flex flex-col gap-5">
      <h2 className="text-xl font-semibold">
        {name ? `${name} 的导航` : "我的导航"}
      </h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(([label, count, target, Icon]) => (
          <button
            type="button"
            key={label}
            className="interior-panel grid gap-3 p-4 text-start hover:border-primary/40"
            onClick={() => onSelect(target)}
          >
            <span className="interior-icon">
              <Icon aria-hidden />
            </span>
            <span className="text-sm text-muted-foreground">{label}</span>
            <strong className="text-2xl leading-none tabular-nums">
              {count ?? "—"}
            </strong>
          </button>
        ))}
      </div>
      <div className="rounded-2xl border bg-card p-4">
        <h3 className="font-medium">最近的链接</h3>
        {links.isLoading ? (
          <Skeleton className="mt-3 h-12" />
        ) : links.isError ? (
          <Button
            variant="outline"
            className="mt-3"
            onClick={() => void links.refetch()}
          >
            重试加载链接
          </Button>
        ) : (links.data ?? []).length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            还没有自己的链接。去「我的分类与链接」加一条。
          </p>
        ) : (
          <ul className="mt-3 divide-y text-sm">
            {recentLinks.map((link) => (
              <li key={link.id} className="flex items-center gap-2 py-2">
                <AppIcon
                  name={link.name}
                  icon={link.icon}
                  url={link.url}
                  className="size-7 rounded-lg text-sm"
                />
                <span className="truncate">{link.name}</span>
                <span className="ml-auto truncate text-xs text-muted-foreground">
                  {link.categoryName}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function LibrarySection() {
  const sensors = useSortableSensors();
  const categories = useQuery({
    queryKey: queryKeys.meCategories,
    queryFn: api.myCategories,
  });
  const links = useQuery({ queryKey: queryKeys.meLinks, queryFn: api.myLinks });
  const catalog = useQuery({
    queryKey: queryKeys.meCatalog,
    queryFn: api.catalog,
  });
  const [order, setOrder] = useState<number[] | null>(null);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<LinkRecord | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    kind: "category" | "link";
    id: number;
    name: string;
  } | null>(null);
  const [selectedLinks, setSelectedLinks] = useState<Set<number>>(
    () => new Set(),
  );
  const [bulkCategory, setBulkCategory] = useState("");
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const rows = useMemo(() => {
    const source = categories.data ?? [];
    if (!order) return source;
    const byID = new Map(source.map((category) => [category.id, category]));
    return [
      ...order
        .map((id) => byID.get(id))
        .filter((category): category is Category => category != null),
      ...source.filter((category) => !order.includes(category.id)),
    ];
  }, [categories.data, order]);

  const choices = useMemo(() => {
    const map = new Map<number, { id: number; name: string }>();
    for (const item of catalog.data?.categories ?? []) map.set(item.id, item);
    for (const item of categories.data ?? []) map.set(item.id, item);
    return [...map.values()];
  }, [catalog.data, categories.data]);

  const activeSelectedLinks = useMemo(() => {
    const ids = new Set((links.data ?? []).map((link) => link.id));
    return new Set([...selectedLinks].filter((id) => ids.has(id)));
  }, [links.data, selectedLinks]);

  const saveOrder = useMutation({
    mutationFn: api.reorderMyCategories,
    onSuccess: async () => {
      await refreshMine();
      setOrder(null);
    },
    onError: (error: Error) => {
      setOrder(null);
      toast.error(error.message);
    },
  });

  const bulkLinks = useMutation({
    mutationFn: ({
      action,
      categoryId,
    }: {
      action: "enable" | "disable" | "move" | "delete";
      categoryId?: number;
    }) => api.bulkMyLinks([...activeSelectedLinks], action, categoryId),
    onSuccess: async (result, variables) => {
      toast.success(
        variables.action === "delete"
          ? `已删除 ${result.deleted} 条链接`
          : `已更新 ${result.updated} 条链接`,
      );
      setSelectedLinks(new Set());
      setBulkCategory("");
      setBulkDeleteOpen(false);
      await refreshMine();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">分类</h2>
          <Button
            size="sm"
            onClick={() => {
              setEditingCategory(null);
              setCategoryOpen(true);
            }}
          >
            <Plus />
            新建分类
          </Button>
        </div>
        {categories.isLoading ? (
          <Skeleton className="h-24 rounded-2xl" />
        ) : categories.isError ? (
          <div
            className="interior-panel flex items-center justify-between gap-3 p-4"
            role="alert"
          >
            <span className="text-sm text-muted-foreground">
              暂时无法读取分类。
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void categories.refetch()}
            >
              重试
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <Empty text="还没有自己的分类。建一个，再把链接放进去。" />
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={(event) => {
              const next = reorderById(rows, event);
              if (!next) return;
              setOrder(next.map((item) => item.id));
              saveOrder.mutate(next.map((item) => item.id));
            }}
          >
            <SortableContext
              items={rows.map((item) => item.id)}
              strategy={verticalListSortingStrategy}
            >
              <ul className="divide-y rounded-2xl border bg-card">
                {rows.map((category) => (
                  <SortableCategory
                    key={category.id}
                    category={category}
                    onEdit={() => {
                      setEditingCategory(category);
                      setCategoryOpen(true);
                    }}
                    onDelete={() =>
                      setPendingDelete({
                        kind: "category",
                        id: category.id,
                        name: category.name,
                      })
                    }
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">链接</h2>
          <Button
            size="sm"
            onClick={() => {
              setEditingLink(null);
              setLinkOpen(true);
            }}
          >
            <Plus />
            新建链接
          </Button>
        </div>
        {activeSelectedLinks.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-muted/25 p-2">
            <span className="text-sm font-medium">
              已选 {activeSelectedLinks.size} 条
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={bulkLinks.isPending}
              onClick={() => bulkLinks.mutate({ action: "enable" })}
            >
              启用
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={bulkLinks.isPending}
              onClick={() => bulkLinks.mutate({ action: "disable" })}
            >
              停用
            </Button>
            <Select value={bulkCategory} onValueChange={setBulkCategory}>
              <SelectTrigger className="h-8 w-36" aria-label="移动到分类">
                <SelectValue placeholder="移动到…" />
              </SelectTrigger>
              <SelectContent>
                {choices.map((category) => (
                  <SelectItem key={category.id} value={String(category.id)}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="sm"
              variant="outline"
              disabled={bulkLinks.isPending || !bulkCategory}
              onClick={() =>
                bulkLinks.mutate({
                  action: "move",
                  categoryId: Number(bulkCategory),
                })
              }
            >
              移动
            </Button>
            <Button
              size="sm"
              variant="destructive"
              className="ml-auto"
              disabled={bulkLinks.isPending}
              onClick={() => setBulkDeleteOpen(true)}
            >
              删除
            </Button>
          </div>
        )}
        {links.isLoading ? (
          <Skeleton className="h-24 rounded-2xl" />
        ) : links.isError ? (
          <div
            className="interior-panel flex items-center justify-between gap-3 p-4"
            role="alert"
          >
            <span className="text-sm text-muted-foreground">
              暂时无法读取链接。
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void links.refetch()}
            >
              重试
            </Button>
          </div>
        ) : (links.data ?? []).length === 0 ? (
          <Empty text="链接可以放进自己的分类，也可以挂在一个公开分类下面。只有你能看见。" />
        ) : (
          <ul className="divide-y rounded-2xl border bg-card">
            {(links.data ?? []).map((link) => (
              <li key={link.id} className="flex items-center gap-3 px-3 py-2">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-primary"
                  checked={activeSelectedLinks.has(link.id)}
                  onChange={(event) => {
                    setSelectedLinks((current) => {
                      const next = new Set(current);
                      if (event.target.checked) next.add(link.id);
                      else next.delete(link.id);
                      return next;
                    });
                  }}
                  aria-label={`选择 ${link.name}`}
                />
                <AppIcon
                  name={link.name}
                  icon={link.icon}
                  url={link.url}
                  className="size-8 rounded-lg text-sm"
                />
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <p className="truncate text-sm font-medium">{link.name}</p>
                    <LinkLabel label={link.label} color={link.labelColor} />
                    {!link.enabled && <Badge variant="outline">已停用</Badge>}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {link.categoryName}
                  </p>
                </div>
                <div className="ml-auto flex">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="编辑"
                    onClick={() => {
                      setEditingLink(link);
                      setLinkOpen(true);
                    }}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="删除"
                    onClick={() =>
                      setPendingDelete({
                        kind: "link",
                        id: link.id,
                        name: link.name,
                      })
                    }
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {categoryOpen && (
        <CategoryDialog
          key={editingCategory?.id ?? "new"}
          open
          category={editingCategory}
          onOpenChange={setCategoryOpen}
        />
      )}
      {linkOpen && (
        <LinkDialog
          key={editingLink?.id ?? "new"}
          open
          link={editingLink}
          categories={choices}
          onOpenChange={setLinkOpen}
        />
      )}
      <ConfirmDelete
        open={pendingDelete != null}
        title={`删除「${pendingDelete?.name ?? ""}」？`}
        description={
          pendingDelete?.kind === "category"
            ? "这个私人分类里的链接也会一起删除，不能恢复。"
            : "这条私人链接会从你的导航中移除，不能恢复。"
        }
        onOpenChange={(open) => !open && setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return;
          const action =
            pendingDelete.kind === "category"
              ? api.deleteMyCategory(pendingDelete.id)
              : api.deleteMyLink(pendingDelete.id);
          void action
            .then(async () => {
              setPendingDelete(null);
              toast.success("已删除");
              await refreshMine();
            })
            .catch((error: Error) => toast.error(error.message));
        }}
      />
      <ConfirmDelete
        open={bulkDeleteOpen}
        title={`删除选中的 ${activeSelectedLinks.size} 条链接？`}
        description="链接对应的环境、模板参数、收藏和私人备注会一起清理，不能恢复。"
        onOpenChange={setBulkDeleteOpen}
        onConfirm={() => bulkLinks.mutate({ action: "delete" })}
      />
    </div>
  );
}

function SortableCategory({
  category,
  onEdit,
  onDelete,
}: {
  category: Category;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } =
    useSortable({ id: category.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className="flex items-center gap-2 px-3 py-2"
    >
      <button
        type="button"
        className="cursor-grab text-muted-foreground"
        aria-label={`拖动 ${category.name}`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-4" />
      </button>
      <AppIcon
        name={category.name}
        icon={category.icon}
        className="size-8 rounded-lg text-sm"
      />
      <span className="truncate text-sm">{category.name}</span>
      <Badge variant="secondary">我的</Badge>
      <span className="ml-auto text-xs text-muted-foreground">
        {category.linkCount}
      </span>
      <Button variant="ghost" size="icon-sm" aria-label="编辑" onClick={onEdit}>
        <Pencil />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="删除"
        onClick={onDelete}
      >
        <Trash2 />
      </Button>
    </li>
  );
}

function CategoryDialog({
  open,
  category,
  onOpenChange,
}: {
  open: boolean;
  category: Category | null;
  onOpenChange: (open: boolean) => void;
}) {
  const [name, setName] = useState(category?.name ?? "");
  const [icon, setIcon] = useState(category?.icon || "lucide:folder");
  const save = useMutation({
    mutationFn: () =>
      category
        ? api.updateMyCategory(category.id, { name, icon, enabled: category.enabled })
        : api.createMyCategory({ name, icon, enabled: true }),
    onSuccess: async () => {
      toast.success(category ? "已保存分类" : "已新建分类");
      onOpenChange(false);
      await refreshMine();
    },
    onError: (error: Error) => toast.error(error.message),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-md"
        onInteractOutside={keepIconPickerOpen}
        onPointerDownOutside={keepIconPickerOpen}
        onFocusOutside={keepIconPickerOpen}
      >
        <DialogHeader>
          <DialogTitle>{category ? "编辑分类" : "新建分类"}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim()) {
              toast.error("请填写名称");
              return;
            }
            save.mutate();
          }}
        >
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="分类名"
            aria-label="分类名"
          />
          <IconPicker value={icon} onChange={setIcon} />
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

function LinkDialog({
  open,
  link,
  categories,
  onOpenChange,
}: {
  open: boolean;
  link: LinkRecord | null;
  categories: { id: number; name: string }[];
  onOpenChange: (open: boolean) => void;
}) {
  const [name, setName] = useState(link?.name ?? "");
  const [url, setUrl] = useState(link?.url ?? "");
  const [label, setLabel] = useState(link?.label ?? "");
  const [description, setDescription] = useState(link?.description ?? "");
  const [icon, setIcon] = useState(link?.icon || "favicon");
  const [categoryId, setCategoryId] = useState(
    String(link?.categoryId ?? categories[0]?.id ?? ""),
  );
  const save = useMutation({
    mutationFn: () => {
      if (!name.trim()) throw new Error("请填写名称");
      const error = linkAddressError(url);
      if (error) throw new Error(error);
      const id = Number(categoryId);
      if (!id) throw new Error("请选择分类");
      const input = {
        categoryId: id,
        name,
        url,
        label,
        description,
        icon,
        enabled: link?.enabled ?? true,
      };
      return link ? api.updateMyLink(link.id, input) : api.createMyLink(input);
    },
    onSuccess: async () => {
      toast.success(link ? "已保存链接" : "已新建链接");
      onOpenChange(false);
      await refreshMine();
    },
    onError: (error: Error) => toast.error(error.message),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-lg"
        onInteractOutside={keepIconPickerOpen}
        onPointerDownOutside={keepIconPickerOpen}
        onFocusOutside={keepIconPickerOpen}
      >
        <DialogHeader>
          <DialogTitle>{link ? "编辑链接" : "新建链接"}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-3"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <Field label="分类" htmlFor="my-link-category">
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger
                id="my-link-category"
                className="w-full"
                aria-required="true"
              >
                <SelectValue placeholder="选择分类" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((category) => (
                  <SelectItem key={category.id} value={String(category.id)}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="名称" htmlFor="my-link-name">
            <Input
              id="my-link-name"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field label="链接" htmlFor="my-link-url">
            <Input
              id="my-link-url"
              required
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://"
            />
          </Field>
          <Field label="标识（选填）" htmlFor="my-link-label">
            <Input
              id="my-link-label"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="如：测试版"
            />
          </Field>
          <details className="border-t pt-2">
            <summary className="cursor-pointer text-sm text-muted-foreground">
              更多选项
            </summary>
            <div className="grid gap-3 pt-3">
              <Field label="描述" htmlFor="my-link-description">
                <Textarea
                  id="my-link-description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  rows={2}
                />
              </Field>
              <Field label="图标" htmlFor="my-link-icon">
                <IconPicker
                  id="my-link-icon"
                  value={icon}
                  onChange={setIcon}
                  url={url}
                  allowFavicon
                />
              </Field>
            </div>
          </details>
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

function TagsSection() {
  const sensors = useSortableSensors();
  const tags = useQuery({ queryKey: queryKeys.meTags, queryFn: api.myTags });
  const [order, setOrder] = useState<number[] | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Tag | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Tag | null>(null);
  const rows = useMemo(() => {
    const source = tags.data ?? [];
    if (!order) return source;
    const byID = new Map(source.map((tag) => [tag.id, tag]));
    return [
      ...order
        .map((id) => byID.get(id))
        .filter((tag): tag is Tag => tag != null),
      ...source.filter((tag) => !order.includes(tag.id)),
    ];
  }, [tags.data, order]);
  const saveOrder = useMutation({
    mutationFn: api.reorderMyTags,
    onSuccess: async () => {
      await refreshMine();
      setOrder(null);
    },
    onError: (error: Error) => {
      setOrder(null);
      toast.error(error.message);
    },
  });
  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <Button
          size="sm"
          onClick={() => {
            setEditing(null);
            setOpen(true);
          }}
        >
          <Plus />
          新建标签
        </Button>
      </div>
      {tags.isLoading ? (
        <Skeleton className="h-24 rounded-2xl" />
      ) : tags.isError ? (
        <div
          className="interior-panel flex items-center justify-between gap-3 p-4"
          role="alert"
        >
          <span className="text-sm text-muted-foreground">
            暂时无法读取标签。
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void tags.refetch()}
          >
            重试
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <Empty text="标签会出现在首页顶栏。默认用网站图标。" />
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={(event) => {
            const next = reorderById(rows, event);
            if (!next) return;
            setOrder(next.map((item) => item.id));
            saveOrder.mutate(next.map((item) => item.id));
          }}
        >
          <SortableContext
            items={rows.map((item) => item.id)}
            strategy={verticalListSortingStrategy}
          >
            <ul className="divide-y rounded-2xl border bg-card">
              {rows.map((tag) => (
                <SortableTag
                  key={tag.id}
                  tag={tag}
                  onEdit={() => {
                    setEditing(tag);
                    setOpen(true);
                  }}
                  onDelete={() => setPendingDelete(tag)}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
      {open && (
        <TagDialog
          key={editing?.id ?? "new"}
          open
          tag={editing}
          onOpenChange={setOpen}
          mine
        />
      )}
      <ConfirmDelete
        open={pendingDelete != null}
        title={`删除标签「${pendingDelete?.name ?? ""}」？`}
        description="这个标签会从你的首页顶栏移除，不能恢复。"
        onOpenChange={(open) => !open && setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return;
          void api
            .deleteMyTag(pendingDelete.id)
            .then(async () => {
              setPendingDelete(null);
              toast.success("标签已删除");
              await refreshMine();
            })
            .catch((error: Error) => toast.error(error.message));
        }}
      />
    </div>
  );
}

function EventsSection() {
  const events = useQuery({
    queryKey: queryKeys.meEvents,
    queryFn: api.myEvents,
  });
  const [editor, setEditor] = useState<{ event: CalendarEvent | null } | null>(
    null,
  );
  const [pendingDelete, setPendingDelete] = useState<CalendarEvent | null>(
    null,
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setEditor({ event: null })}>
          <Plus />
          新建日程
        </Button>
      </div>
      {events.isLoading ? (
        <Skeleton className="h-24 rounded-2xl" />
      ) : events.isError ? (
        <div
          className="interior-panel flex items-center justify-between gap-3 p-4"
          role="alert"
        >
          <span className="text-sm text-muted-foreground">
            暂时无法读取日程。
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void events.refetch()}
          >
            重试
          </Button>
        </div>
      ) : (events.data ?? []).length === 0 ? (
        <Empty text="生日、待办和当天的事都会出现在日历和首页问候里。" />
      ) : (
        <ul className="divide-y rounded-2xl border bg-card text-sm">
          {(events.data ?? []).map((event) => (
            <li key={event.id} className="flex items-center gap-2 px-3 py-2">
              <span className="font-medium">{event.title}</span>
              <span className="text-xs text-muted-foreground">
                {event.kind === "birthday"
                  ? "生日"
                  : event.kind === "todo"
                    ? "待办"
                    : "日程"}
                {" · "}
                {event.eventDate ||
                  `${event.calendar === "lunar" ? "农历" : ""}${event.month}/${event.day}`}
                {event.countdown
                  ? ` · 首页${COUNTDOWN_TYPE_LABEL[resolveCountdownType(event)]}`
                  : ""}
              </span>
              <div className="ml-auto">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="编辑"
                  onClick={() => setEditor({ event })}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="删除"
                  onClick={() => setPendingDelete(event)}
                >
                  <Trash2 />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editor && (
        <EventEditorDialog
          key={editor.event?.id ?? "new"}
          open
          event={editor.event}
          isAdmin={false}
          onOpenChange={(open) => !open && setEditor(null)}
        />
      )}
      <ConfirmDelete
        open={pendingDelete != null}
        title={`删除日程「${pendingDelete?.title ?? ""}」？`}
        description="日程、首页倒计时和提醒会一起消失，不能恢复。"
        onOpenChange={(open) => !open && setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return;
          void api
            .deleteMyEvent(pendingDelete.id)
            .then(async () => {
              setPendingDelete(null);
              toast.success("日程已删除");
              await refreshMine();
            })
            .catch((error: Error) => toast.error(error.message));
        }}
      />
    </div>
  );
}

function HiddenSection() {
  const catalog = useQuery({
    queryKey: queryKeys.meCatalog,
    queryFn: api.catalog,
  });
  const hidden = useQuery({
    queryKey: queryKeys.meHidden,
    queryFn: api.hidden,
  });
  const visibility = useMutation({
    mutationFn: ({
      kind,
      target,
      hide,
    }: {
      kind: "category" | "tag";
      target: number | "all";
      hide: boolean;
    }) => api.setHidden(kind, target, hide),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.meHidden }),
        queryClient.invalidateQueries({ queryKey: queryKeys.tagsAll }),
        invalidateNavigation(),
      ]);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (catalog.isError || hidden.isError) {
    return (
      <div className="interior-panel p-5" role="alert">
        <p>暂时无法读取首页可见性设置。</p>
        <Button
          className="mt-3"
          variant="outline"
          onClick={() =>
            void Promise.all([catalog.refetch(), hidden.refetch()])
          }
        >
          重试
        </Button>
      </div>
    );
  }
  if (!catalog.data || !hidden.data)
    return <Skeleton className="h-44 rounded-2xl" />;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        设置哪些公共分类和快捷标签显示在你的首页。
      </p>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <VisibilityGroup
          title="公共分类"
          rows={catalog.data.categories}
          hiddenIds={hidden.data.categories}
          pending={visibility.isPending}
          onChange={(target, hide) =>
            visibility.mutate({ kind: "category", target, hide })
          }
        />
        <VisibilityGroup
          title="公共标签"
          rows={catalog.data.tags}
          hiddenIds={hidden.data.tags}
          pending={visibility.isPending}
          onChange={(target, hide) =>
            visibility.mutate({ kind: "tag", target, hide })
          }
        />
      </div>
    </div>
  );
}

function VisibilityGroup({
  title,
  rows,
  hiddenIds,
  pending,
  onChange,
}: {
  title: string;
  rows: { id: number; name: string; icon: string; url?: string }[];
  hiddenIds: number[];
  pending: boolean;
  onChange: (target: number | "all", hide: boolean) => void;
}) {
  const hidden = new Set(hiddenIds);
  const hiddenCount = rows.filter((row) => hidden.has(row.id)).length;

  return (
    <section className="interior-panel">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3.5">
        <div>
          <h2 className="font-semibold">{title}</h2>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            已隐藏 {hiddenCount} / {rows.length}
          </p>
        </div>
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label={`${title}批量操作`}
        >
          <Button
            variant="outline"
            size="sm"
            disabled={pending || hiddenCount === rows.length}
            onClick={() => onChange("all", true)}
          >
            全选隐藏
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={pending || hiddenCount === 0}
            onClick={() => onChange("all", false)}
          >
            全部显示
          </Button>
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="px-4 py-5 text-sm text-muted-foreground">暂无{title}。</p>
      ) : (
        <ul className="visibility-list" aria-busy={pending}>
          {rows.map((row) => (
            <li
              key={row.id}
              className="flex min-w-0 items-center gap-2.5 px-3 py-2"
            >
              <AppIcon
                name={row.name}
                icon={row.icon}
                url={row.url}
                className="size-7 rounded-md text-sm"
              />
              <label
                htmlFor={`visibility-${title}-${row.id}`}
                className="min-w-0 flex-1 cursor-pointer wrap-break-word text-sm"
              >
                {row.name}
              </label>
              <Switch
                id={`visibility-${title}-${row.id}`}
                aria-label={`在首页显示 ${row.name}`}
                checked={!hidden.has(row.id)}
                disabled={pending}
                onCheckedChange={(visible) => onChange(row.id, !visible)}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SessionsSection() {
  const sessions = useQuery({
    queryKey: queryKeys.sessions,
    queryFn: api.sessions,
  });
  const [pendingRevoke, setPendingRevoke] = useState<
    { kind: "one"; id: number; device: string } | { kind: "others" } | null
  >(null);
  const revoke = useMutation({
    mutationFn: api.revokeSession,
    onSuccess: async () => {
      toast.success("设备已下线");
      await queryClient.invalidateQueries({ queryKey: queryKeys.sessions });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const revokeOthers = useMutation({
    mutationFn: api.revokeOtherSessions,
    onSuccess: async (result) => {
      toast.success(
        result.revoked > 0
          ? `已下线 ${result.revoked} 台设备`
          : "没有其他在线设备",
      );
      await queryClient.invalidateQueries({ queryKey: queryKeys.sessions });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const others = (sessions.data ?? []).filter((session) => !session.current);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-medium">登录设备</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            修改密码会撤销全部会话；在这里可以单独下线某台设备，或退出除当前设备外的所有会话。
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={others.length === 0 || revokeOthers.isPending}
          onClick={() => setPendingRevoke({ kind: "others" })}
        >
          退出其他设备
        </Button>
      </div>
      {sessions.isLoading && <Skeleton className="h-32 rounded-2xl" />}
      {sessions.isError && (
        <div className="rounded-2xl border bg-card p-4 text-sm">
          <p>{(sessions.error as Error).message}</p>
          <Button
            className="mt-3"
            size="sm"
            variant="outline"
            onClick={() => sessions.refetch()}
          >
            重试
          </Button>
        </div>
      )}
      <ul className="divide-y rounded-2xl border bg-card">
        {(sessions.data ?? []).map((session) => (
          <li
            key={session.id}
            className="flex flex-wrap items-center gap-3 px-4 py-3"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted">
              <MonitorSmartphone className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-medium">
                  {sessionDevice(session.userAgent)}
                </p>
                {session.current && (
                  <Badge className="h-4 px-1.5 text-[12.5px]">当前设备</Badge>
                )}
              </div>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {session.ip ? `${session.ip} · ` : ""}最近活动{" "}
                {formatSessionTime(session.lastSeenAt)}
              </p>
              <p className="truncate text-[12.5px] text-muted-foreground">
                登录于 {formatSessionTime(session.createdAt)} · 有效至{" "}
                {formatSessionTime(session.expiresAt)}
              </p>
            </div>
            {!session.current && (
              <Button
                variant="ghost"
                size="sm"
                disabled={revoke.isPending}
                onClick={() =>
                  setPendingRevoke({
                    kind: "one",
                    id: session.id,
                    device: sessionDevice(session.userAgent),
                  })
                }
              >
                退出
              </Button>
            )}
          </li>
        ))}
      </ul>
      <ConfirmDelete
        open={pendingRevoke != null}
        title={
          pendingRevoke?.kind === "one"
            ? `退出「${pendingRevoke.device}」？`
            : "退出其他设备？"
        }
        description={
          pendingRevoke?.kind === "one"
            ? "这台设备会立即退出登录，需要重新登录。"
            : "除当前设备外的所有会话都会立即失效，需要重新登录。"
        }
        confirmLabel="退出"
        onOpenChange={(open) => !open && setPendingRevoke(null)}
        onConfirm={() => {
          const pending = pendingRevoke;
          setPendingRevoke(null);
          if (!pending) return;
          if (pending.kind === "others") revokeOthers.mutate();
          else revoke.mutate(pending.id);
        }}
      />
    </div>
  );
}

function sessionDevice(userAgent: string) {
  const browser = /Edg\//.test(userAgent)
    ? "Edge"
    : /Chrome\//.test(userAgent)
      ? "Chrome"
      : /Firefox\//.test(userAgent)
        ? "Firefox"
        : /Safari\//.test(userAgent)
          ? "Safari"
          : "浏览器";
  const system = /iPhone|iPad/.test(userAgent)
    ? "iOS/iPadOS"
    : /Android/.test(userAgent)
      ? "Android"
      : /Macintosh/.test(userAgent)
        ? "macOS"
        : /Windows/.test(userAgent)
          ? "Windows"
          : /Linux/.test(userAgent)
            ? "Linux"
            : "未知系统";
  return `${browser} · ${system}`;
}

function formatSessionTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("zh-CN", { hour12: false });
}

function AccountSection({ username }: { username: string }) {
  return (
    <div className="grid gap-6">
      <ProfileBrandingSection />
      <section className="rounded-2xl border bg-card p-4">
        <h2 className="mb-3 font-medium">修改密码</h2>
        <PasswordForm username={username} compact />
      </section>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="rounded-2xl border border-dashed bg-card/70 p-6 text-sm text-muted-foreground">
      {text}
    </div>
  );
}
