import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { SiteHeader } from "@/components/site-header";
import { ConfirmDelete } from "@/components/confirm-delete";
import { EventEditorDialog } from "@/components/event-editor-dialog";
import { FeedsDialog } from "@/components/feeds-manager";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { api, getToken } from "@/lib/api";
import { isLunarMonthDay, lunarDayName } from "@/lib/lunar";
import { queryClient, queryKeys } from "@/lib/query";
import type { CalendarEvent, FeedItem } from "@/lib/types";
import { cn } from "@/lib/utils";

function iso(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function occurs(
  event: CalendarEvent,
  year: number,
  month: number,
  day: number,
) {
  if (event.repeatYearly || event.kind === "birthday") {
    if (event.calendar === "lunar") {
      return isLunarMonthDay(year, month, day, event.month, event.day);
    }
    return event.month === month && event.day === day;
  }
  return event.eventDate === iso(year, month, day);
}

export function CalendarPage() {
  const [today] = useState(() => new Date());
  const [cursor, setCursor] = useState({
    year: today.getFullYear(),
    month: today.getMonth() + 1,
  });
  const [view, setView] = useState<"month" | "year">("month");
  const loggedIn = !!getToken();
  const me = useQuery({
    queryKey: queryKeys.me,
    queryFn: api.me,
    enabled: loggedIn,
  });
  const data = useQuery({
    queryKey: queryKeys.calendar(cursor.year, loggedIn),
    queryFn: () => api.calendar(cursor.year),
  });
  const [editor, setEditor] = useState<{
    event: CalendarEvent | null;
    date?: string;
  } | null>(null);
  const [feedsOpen, setFeedsOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<CalendarEvent | null>(
    null,
  );
  const isAdmin = me.data?.role === "admin";

  const agenda = useMemo(() => {
    const { year, month } = cursor;
    const days = new Date(year, month, 0).getDate();
    return Array.from({ length: days }, (_, index) => {
      const day = index + 1;
      const date = iso(year, month, day);
      return {
        day,
        events: (data.data?.events ?? []).filter((event) =>
          occurs(event, year, month, day),
        ),
        holidays: (data.data?.items ?? []).filter((item) => item.date === date),
      };
    }).filter(({ events, holidays }) => events.length || holidays.length);
  }, [data.data, cursor]);

  function canEdit(event: CalendarEvent) {
    if (!me.data) return false;
    if (event.ownerId == null) return isAdmin;
    return event.ownerId === me.data.id;
  }

  function openCreate(year: number, month: number, day: number) {
    if (!loggedIn) return;
    setEditor({ event: null, date: iso(year, month, day) });
  }

  function openEdit(event: CalendarEvent) {
    setEditor({ event });
  }

  const remove = useMutation({
    mutationFn: (event: CalendarEvent) =>
      event.ownerId == null
        ? api.deleteAdminEvent(event.id)
        : api.deleteMyEvent(event.id),
    onSuccess: async () => {
      toast.success("已删除");
      setPendingDelete(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.calendarAll });
      await queryClient.invalidateQueries({ queryKey: queryKeys.meEvents });
      await queryClient.invalidateQueries({ queryKey: queryKeys.adminEvents });
      await queryClient.invalidateQueries({ queryKey: queryKeys.countdowns });
      await queryClient.invalidateQueries({ queryKey: queryKeys.widgetData });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  function shift(delta: number) {
    if (view === "year") {
      setCursor((current) => ({ ...current, year: current.year + delta }));
      return;
    }
    const next = new Date(cursor.year, cursor.month - 1 + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() + 1 });
  }

  return (
    <div className="interior min-h-svh">
      <SiteHeader />
      <main className="workspace-frame interior-main mx-auto">
        <header className="interior-heading">
          <div className="flex min-w-0 items-center gap-3">
            <span className="interior-icon">
              <CalendarDays aria-hidden />
            </span>
            <div>
              <h1>日历</h1>
              <p>日程、节假日订阅与倒计时。</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {isAdmin && (
              <Button variant="outline" onClick={() => setFeedsOpen(true)}>
                节假日订阅
              </Button>
            )}
            {loggedIn && (
              <Button
                onClick={() =>
                  openCreate(
                    cursor.year,
                    cursor.month,
                    cursor.year === today.getFullYear() &&
                      cursor.month === today.getMonth() + 1
                      ? today.getDate()
                      : 1,
                  )
                }
              >
                <Plus aria-hidden />
                新建日程
              </Button>
            )}
          </div>
        </header>
        {data.isError && (
          <div
            className="interior-panel mb-4 flex flex-wrap items-center gap-3 p-4"
            role="alert"
          >
            <p>日历数据暂时无法加载。</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void data.refetch()}
            >
              重试
            </Button>
          </div>
        )}
        <div
          className={cn(
            "calendar-layout",
            view === "year" && "calendar-layout-year",
          )}
        >
          <section
            className="interior-panel calendar-panel min-w-0 p-3 sm:p-5"
            aria-labelledby="calendar-period"
          >
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <h2
                id="calendar-period"
                className="calendar-period me-1 text-lg font-semibold tracking-tight"
              >
                {view === "year"
                  ? `${cursor.year} 年`
                  : `${cursor.year} 年 ${cursor.month} 月`}
              </h2>
              <Button
                variant="outline"
                size="icon-sm"
                aria-label={view === "month" ? "上个月" : "上一年"}
                onClick={() => shift(-1)}
              >
                <ChevronLeft />
              </Button>
              <Button
                variant="outline"
                size="icon-sm"
                aria-label={view === "month" ? "下个月" : "下一年"}
                onClick={() => shift(1)}
              >
                <ChevronRight />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setView("month");
                  setCursor({
                    year: today.getFullYear(),
                    month: today.getMonth() + 1,
                  });
                }}
              >
                今天
              </Button>
              <JumpPicker
                year={cursor.year}
                month={cursor.month}
                monthVisible={view === "month"}
                onJump={(year, month) => setCursor({ year, month })}
              />
              <div
                className="ms-auto flex rounded-full bg-muted p-0.5"
                role="group"
                aria-label="日历视图"
              >
                <Button
                  variant={view === "month" ? "secondary" : "ghost"}
                  size="sm"
                  className="rounded-full aria-pressed:bg-card aria-pressed:shadow-sm"
                  aria-pressed={view === "month"}
                  onClick={() => setView("month")}
                >
                  月
                </Button>
                <Button
                  variant={view === "year" ? "secondary" : "ghost"}
                  size="sm"
                  className="rounded-full aria-pressed:bg-card aria-pressed:shadow-sm"
                  aria-pressed={view === "year"}
                  onClick={() => setView("year")}
                >
                  年
                </Button>
              </div>
            </div>
            {view === "month" ? (
              <MonthGrid
                year={cursor.year}
                month={cursor.month}
                events={data.data?.events ?? []}
                items={data.data?.items ?? []}
                today={today}
                canCreate={loggedIn}
                canEdit={canEdit}
                onCreate={openCreate}
                onEdit={openEdit}
                onDelete={setPendingDelete}
              />
            ) : (
              <YearGrid
                year={cursor.year}
                events={data.data?.events ?? []}
                items={data.data?.items ?? []}
                onOpen={(month) => {
                  setCursor({ year: cursor.year, month });
                  setView("month");
                }}
              />
            )}
          </section>
          {view === "month" && (
            <aside
              className="interior-panel self-start p-4"
              aria-labelledby="agenda-heading"
            >
              <h2 id="agenda-heading" className="font-semibold">
                {cursor.month} 月日程
              </h2>
              {data.isLoading ? (
                <Skeleton className="mt-3 h-20" />
              ) : data.isError ? null : agenda.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">
                  本月没有日程。
                </p>
              ) : (
                <ul className="mt-2 divide-y">
                  {agenda.map(({ day, events, holidays }) => (
                    <li
                      key={day}
                      className="grid grid-cols-[3rem_minmax(0,1fr)] gap-2 py-3 text-sm"
                    >
                      <span className="font-semibold tabular-nums">
                        {day} 日
                      </span>
                      <ul className="grid gap-1.5">
                        {holidays.map((item) => (
                          <li
                            key={item.id}
                            className="wrap-break-word text-primary"
                          >
                            {item.title}
                          </li>
                        ))}
                        {events.map((event) => (
                          <li key={event.id} className="wrap-break-word">
                            {canEdit(event) ? (
                              <button
                                type="button"
                                className="text-start hover:text-primary hover:underline"
                                onClick={() => openEdit(event)}
                              >
                                {event.title}
                              </button>
                            ) : (
                              event.title
                            )}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}
              {!loggedIn && (
                <Button className="mt-3" variant="outline" size="sm" asChild>
                  <Link to="/admin/login" search={{ redirect: "/calendar" }}>
                    登录后添加日程
                  </Link>
                </Button>
              )}
            </aside>
          )}
        </div>
      </main>
      {editor && (
        <EventEditorDialog
          key={`${editor.event?.id ?? "new"}-${editor.date ?? ""}`}
          open
          event={editor.event}
          initialDate={editor.date}
          isAdmin={isAdmin}
          onOpenChange={(open) => !open && setEditor(null)}
        />
      )}
      <FeedsDialog open={feedsOpen} onOpenChange={setFeedsOpen} />
      <ConfirmDelete
        open={pendingDelete != null}
        title={`删除日程「${pendingDelete?.title ?? ""}」？`}
        description="日程和首页倒计时会一起消失，不能恢复。"
        onOpenChange={(open) => !open && setPendingDelete(null)}
        onConfirm={() => pendingDelete && remove.mutate(pendingDelete)}
      />
    </div>
  );
}
function MonthGrid({
  year,
  month,
  events,
  items,
  today,
  canCreate,
  canEdit,
  onCreate,
  onEdit,
  onDelete,
}: {
  year: number;
  month: number;
  events: CalendarEvent[];
  items: FeedItem[];
  today: Date;
  canCreate: boolean;
  canEdit: (event: CalendarEvent) => boolean;
  onCreate: (year: number, month: number, day: number) => void;
  onEdit: (event: CalendarEvent) => void;
  onDelete: (event: CalendarEvent) => void;
}) {
  const first = new Date(year, month - 1, 1);
  const days = new Date(year, month, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const cellCount = Math.ceil((lead + days) / 7) * 7;
  const cells = Array.from({ length: cellCount }, (_, index) => {
    const day = index - lead + 1;
    return day > 0 && day <= days ? day : null;
  });
  return (
    <div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
        {["一", "二", "三", "四", "五", "六", "日"].map((label) => (
          <div key={label}>{label}</div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((day, index) => (
          <DayCell
            key={index}
            day={day}
            year={year}
            month={month}
            events={events}
            items={items}
            today={today}
            canCreate={canCreate}
            canEdit={canEdit}
            onCreate={onCreate}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))}
      </div>
    </div>
  );
}

function DayCell({
  day,
  year,
  month,
  events,
  items,
  today,
  canCreate,
  canEdit,
  onCreate,
  onEdit,
  onDelete,
}: {
  day: number | null;
  year: number;
  month: number;
  events: CalendarEvent[];
  items: FeedItem[];
  today: Date;
  canCreate: boolean;
  canEdit: (event: CalendarEvent) => boolean;
  onCreate: (year: number, month: number, day: number) => void;
  onEdit: (event: CalendarEvent) => void;
  onDelete: (event: CalendarEvent) => void;
}) {
  if (!day) return <div className="calendar-day calendar-empty" />;
  const lunarDay = lunarDayName(year, month, day);
  const date = iso(year, month, day);
  const isToday =
    today.getFullYear() === year &&
    today.getMonth() + 1 === month &&
    today.getDate() === day;
  const marks = items.filter((item) => item.date === date);
  const off = marks.some((item) => item.isOff === true);
  const work = marks.some((item) => item.isOff === false);
  const mine = events.filter((event) => occurs(event, year, month, day));
  return (
    <div
      className={cn(
        "calendar-day min-w-0",
        isToday && "calendar-today",
        canCreate && "cursor-pointer hover:border-primary/40",
      )}
      onClick={(click) => {
        if (!canCreate) return;
        if (!click.currentTarget.contains(click.target as Node)) return;
        onCreate(year, month, day);
      }}
    >
      <button
        type="button"
        className="block w-full text-left disabled:cursor-default"
        disabled={!canCreate}
        aria-label={`在 ${date} 新建日程`}
        onClick={(event) => {
          event.stopPropagation();
          onCreate(year, month, day);
        }}
      >
        <span className="flex items-start justify-between gap-1">
          <span
            className="calendar-date-number text-sm font-medium"
            aria-current={isToday ? "date" : undefined}
          >
            {day}
          </span>
          {off && (
            <span className="rounded bg-primary px-1 text-[12.5px] text-primary-foreground">
              休
            </span>
          )}
          {work && !off && (
            <span className="rounded bg-destructive px-1 text-[12.5px] text-white">
              班
            </span>
          )}
        </span>
        <span className="block truncate text-[12.5px] text-muted-foreground">
          {lunarDay}
        </span>
      </button>
      <div className="mt-1 flex flex-col gap-0.5">
        {marks.slice(0, 1).map((item) => (
          <p
            key={item.id}
            className="truncate rounded bg-primary/10 px-1 text-[12.5px] text-primary"
            onClick={(click) => click.stopPropagation()}
          >
            {item.title}
          </p>
        ))}
        {mine.slice(0, 2).map((event) => {
          const editable = canEdit(event);
          const label = `${event.kind === "birthday" ? "生日 · " : event.kind === "todo" ? "待办 · " : ""}${event.title}`;
          if (!editable) {
            return (
              <span
                key={event.id}
                className="block max-w-full truncate rounded bg-muted px-1 text-[12.5px]"
                onClick={(click) => click.stopPropagation()}
              >
                {label}
              </span>
            );
          }
          return (
            <ContextMenu key={event.id}>
              <ContextMenuTrigger asChild>
                <button
                  type="button"
                  className="block max-w-full truncate rounded bg-muted px-1 text-left text-[12.5px]"
                  onClick={(click) => {
                    click.stopPropagation();
                    onEdit(event);
                  }}
                >
                  {label}
                </button>
              </ContextMenuTrigger>
              <ContextMenuContent
                onClick={(click) => click.stopPropagation()}
              >
                <ContextMenuItem onSelect={() => onEdit(event)}>
                  编辑
                </ContextMenuItem>
                <ContextMenuItem onSelect={() => onDelete(event)}>
                  删除
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          );
        })}
      </div>
    </div>
  );
}

function YearGrid({
  year,
  events,
  items,
  onOpen,
}: {
  year: number;
  events: CalendarEvent[];
  items: FeedItem[];
  onOpen: (month: number) => void;
}) {
  return (
    <div className="calendar-year-grid grid gap-2.5 sm:gap-3">
      {Array.from({ length: 12 }, (_, index) => {
        const month = index + 1;
        const days = new Date(year, month, 0).getDate();
        const lead = (new Date(year, month - 1, 1).getDay() + 6) % 7;
        const count =
          events.filter((event) => {
            for (let day = 1; day <= days; day++)
              if (occurs(event, year, month, day)) return true;
            return false;
          }).length +
          items.filter((item) =>
            item.date.startsWith(`${year}-${String(month).padStart(2, "0")}`),
          ).length;
        return (
          <button
            key={month}
            type="button"
            onClick={() => onOpen(month)}
            className="min-w-0 rounded-xl border bg-card p-2.5 text-start hover:border-primary/40 sm:p-3"
          >
            <div className="flex items-center justify-between">
              <span className="font-medium">{month} 月</span>
              <span className="text-xs text-muted-foreground">{count} 项</span>
            </div>
            <div className="mt-2 grid grid-cols-7 gap-0.5 text-center text-[12.5px] tabular-nums text-muted-foreground">
              {Array.from({ length: lead }, (_, index) => (
                <span key={`blank-${index}`} aria-hidden />
              ))}
              {Array.from({ length: days }, (_, day) => (
                <span
                  key={day}
                  className={
                    count > 0 && occursAny(events, items, year, month, day + 1)
                      ? "text-primary"
                      : ""
                  }
                >
                  {day + 1}
                </span>
              ))}
            </div>
          </button>
        );
      })}
    </div>
  );
}

function occursAny(
  events: CalendarEvent[],
  items: FeedItem[],
  year: number,
  month: number,
  day: number,
) {
  const date = iso(year, month, day);
  return (
    events.some((event) => occurs(event, year, month, day)) ||
    items.some((item) => item.date === date)
  );
}

function JumpPicker({
  year,
  month,
  onJump,
  monthVisible = true,
}: {
  year: number;
  month: number;
  onJump: (year: number, month: number) => void;
  monthVisible?: boolean;
}) {
  const years = Array.from({ length: 7 }, (_, index) => year - 3 + index);
  return (
    <div className="flex gap-1">
      <Select
        value={String(year)}
        onValueChange={(value) => onJump(Number(value), month)}
      >
        <SelectTrigger className="h-8 w-24" aria-label="年份">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {years.map((item) => (
            <SelectItem key={item} value={String(item)}>
              {item}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {monthVisible && (
        <Select
          value={String(month)}
          onValueChange={(value) => onJump(year, Number(value))}
        >
          <SelectTrigger className="h-8 w-20" aria-label="月份">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Array.from({ length: 12 }, (_, index) => (
              <SelectItem key={index + 1} value={String(index + 1)}>
                {index + 1} 月
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}
