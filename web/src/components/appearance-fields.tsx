import { useId, useRef, useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";

import { useTheme } from "@/components/theme-provider";
import { ColorPicker } from "@/components/color-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  accentSwatches,
  accentForeground,
  bannerPresets,
  presets,
  type Appearance,
  type BackgroundKind,
  type BannerStyle,
  type CardStyle,
  type Density,
  type Radius,
  type ThemeMode,
} from "@/lib/appearance";
import { getToken } from "@/lib/api";
import { isHttpUrl } from "@/lib/format";
import { cn } from "@/lib/utils";

export function AppearanceFields({
  value,
  onChange,
  layout = "default",
}: {
  value?: Appearance;
  onChange?: (patch: Partial<Appearance>) => void;
  layout?: "default" | "modal";
}) {
  const theme = useTheme();
  const look = value ?? theme.appearance;
  const update = onChange ?? theme.setAppearance;
  const weatherSwitchId = useId();

  return (
    <div className="flex flex-col gap-5">
      <Block label="首页横幅">
        <Segment
          label="首页横幅"
          value={look.bannerStyle}
          options={[
            ["image", "图片"],
            ["tint", "渐变"],
            ["off", "关闭"],
          ]}
          onChange={(bannerStyle) =>
            update({ bannerStyle: bannerStyle as BannerStyle })
          }
        />
        {look.bannerStyle === "image" && (
          <>
            <fieldset className="mt-3">
              <legend className="mb-2 text-xs font-medium">内置壁纸</legend>
              <div
                className={cn(
                  "grid grid-cols-2 gap-2",
                  layout === "modal" && "sm:grid-cols-3 md:grid-cols-5",
                )}
              >
                {bannerPresets.map(({ image, preview, name }) => (
                  <label
                    key={name}
                    className="relative grid cursor-pointer gap-1.5 rounded-xl border bg-card p-1.5 text-xs has-checked:border-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
                  >
                    <input
                      type="radio"
                      name={`${weatherSwitchId}-wallpaper`}
                      className="peer sr-only"
                      checked={look.bannerImage === image}
                      onChange={() => update({ bannerImage: image })}
                    />
                    <img
                      src={preview}
                      alt=""
                      className="aspect-[2.65] w-full rounded-lg object-cover"
                      width={400}
                      height={133}
                    />
                    <span className="px-1 pb-0.5 font-medium">{name}</span>
                    <span className="absolute inset-e-2.5 top-2.5 hidden size-5 place-items-center rounded-full bg-primary text-primary-foreground peer-checked:grid">
                      <Check className="size-3.5" aria-hidden />
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <details
              className="mt-2 rounded-lg border px-3 py-2"
              open={
                !bannerPresets.some(
                  ({ image }) => image === look.bannerImage,
                ) || undefined
              }
            >
              <summary className="cursor-pointer text-sm font-medium">
                自定义图片
              </summary>
              <BannerImageFields
                key={look.bannerImage}
                value={
                  bannerPresets.some(({ image }) => image === look.bannerImage)
                    ? ""
                    : look.bannerImage
                }
                onChange={(bannerImage) => update({ bannerImage })}
              />
            </details>
          </>
        )}
        {look.bannerStyle !== "off" && (
          <div className="mt-3 flex items-center justify-between gap-3">
            <div>
              <label className="text-sm font-medium" htmlFor={weatherSwitchId}>
                横幅显示天气
              </label>
              <p
                className="text-xs text-muted-foreground"
                id={`${weatherSwitchId}-hint`}
              >
                {getToken()
                  ? "开启后，点击首页横幅里的天气选择城市。"
                  : "登录后可设置天气地点。"}
              </p>
            </div>
            <Switch
              id={weatherSwitchId}
              aria-describedby={`${weatherSwitchId}-hint`}
              checked={look.bannerWeather}
              onCheckedChange={(bannerWeather) => update({ bannerWeather })}
              disabled={!getToken() && !value}
            />
          </div>
        )}
      </Block>
      <div
        className={cn(
          "grid gap-5",
          layout === "modal" && "md:grid-cols-2 md:gap-6",
        )}
      >
        <div className="flex min-w-0 flex-col gap-5">
          <Block label="明暗">
            <Segment
              label="明暗"
              value={look.mode}
              options={[
                ["light", "浅色"],
                ["dark", "深色"],
                ["system", "跟随系统"],
              ]}
              onChange={(mode) => update({ mode: mode as ThemeMode })}
            />
          </Block>
          <Block label="皮肤">
            <div className="grid grid-cols-3 gap-2">
              {presets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => update({ preset: preset.id, accent: "" })}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-xs",
                    look.preset === preset.id && !look.accent
                      ? "border-primary bg-primary/10"
                      : "hover:bg-muted",
                  )}
                >
                  <span
                    className="size-3.5 rounded-full"
                    style={{ background: preset.swatch }}
                  />
                  {preset.label}
                </button>
              ))}
            </div>
          </Block>
          <Block label="强调色">
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => update({ accent: "" })}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs",
                  !look.accent
                    ? "border-primary bg-primary/10 text-primary"
                    : "hover:bg-muted",
                )}
              >
                {!look.accent && <Check className="size-3" aria-hidden />}
                皮肤自带
              </button>
              <div className="grid grid-cols-8 gap-2">
                {accentSwatches.map((color) => {
                  const selected = look.accent === color;
                  return (
                    <button
                      key={color}
                      type="button"
                      aria-label={`强调色 ${color}`}
                      aria-pressed={selected}
                      onClick={() => update({ accent: color })}
                      className={cn(
                        "grid size-7 place-items-center rounded-full border-2 border-background shadow-sm ring-offset-1 ring-offset-background",
                        selected && "ring-2 ring-foreground",
                      )}
                      style={{ background: color }}
                    >
                      {selected && (
                        <Check
                          className="size-3.5"
                          style={{ color: accentForeground(color) }}
                          aria-hidden
                        />
                      )}
                    </button>
                  );
                })}
              </div>
              <ColorPicker
                value={look.accent || "#2563eb"}
                onChange={(accent) => update({ accent })}
              />
            </div>
          </Block>
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <Block label="圆角">
            <Segment
              label="圆角"
              value={look.radius}
              options={[
                ["none", "无"],
                ["sm", "小"],
                ["md", "中"],
                ["lg", "大"],
              ]}
              onChange={(radius) => update({ radius: radius as Radius })}
            />
          </Block>
          <Block label="密度">
            <Segment
              label="密度"
              value={look.density}
              options={[
                ["compact", "紧凑"],
                ["comfortable", "舒适"],
              ]}
              onChange={(density) => update({ density: density as Density })}
            />
          </Block>
          <Block label="卡片">
            <Segment
              label="卡片"
              value={look.card}
              options={[
                ["plain", "无边框"],
                ["outline", "描边"],
                ["glass", "玻璃"],
              ]}
              onChange={(card) => update({ card: card as CardStyle })}
            />
          </Block>
          <Block label="背景">
            <Segment
              label="背景"
              value={look.background}
              options={[
                ["solid", "纯色"],
                ["gradient", "渐变"],
                ["image", "图片"],
              ]}
              onChange={(background) =>
                update({ background: background as BackgroundKind })
              }
            />
            {look.background === "solid" && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-pressed={!look.backgroundColor}
                  onClick={() => update({ backgroundColor: "" })}
                >
                  {!look.backgroundColor && (
                    <Check className="size-3.5" aria-hidden />
                  )}
                  皮肤默认
                </Button>
                <ColorPicker
                  label="自定义背景色"
                  value={
                    look.backgroundColor ||
                    (theme.resolvedTheme === "dark" ? "#151619" : "#f6f7f8")
                  }
                  onChange={(backgroundColor) => update({ backgroundColor })}
                />
              </div>
            )}
            {look.background === "image" && (
              <div className="mt-2 flex flex-col gap-2">
                <BackgroundImageFields
                  key={look.backgroundImage.startsWith("data:") ? "data" : look.backgroundImage}
                  value={look.backgroundImage}
                  onChange={(backgroundImage) => update({ backgroundImage })}
                />
                <div className="flex items-center gap-2">
                  <label className="inline-flex h-8 cursor-pointer items-center rounded-lg border px-3 text-xs hover:bg-muted">
                    上传本地图片
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (!file) return;
                        void wallpaperDataURL(file)
                          .then((backgroundImage) =>
                            update({ backgroundImage }),
                          )
                          .catch((error: Error) => toast.error(error.message));
                      }}
                    />
                  </label>
                  <span className="text-[12.5px] text-muted-foreground">
                    外链失效时，上传最稳。
                  </span>
                </div>
                <label className="grid gap-2 text-xs text-muted-foreground">
                  模糊 {look.backgroundBlur}
                  <Slider
                    min={0}
                    max={24}
                    value={[look.backgroundBlur]}
                    onValueChange={(next) =>
                      update({ backgroundBlur: next[0] ?? 0 })
                    }
                    aria-label="背景模糊"
                  />
                </label>
                <label className="grid gap-2 text-xs text-muted-foreground">
                  遮罩 {look.backgroundOverlay}
                  <Slider
                    min={0}
                    max={90}
                    value={[look.backgroundOverlay]}
                    onValueChange={(next) =>
                      update({ backgroundOverlay: next[0] ?? 0 })
                    }
                    aria-label="背景遮罩"
                  />
                </label>
              </div>
            )}
          </Block>
        </div>
      </div>
    </div>
  );
}

function BackgroundImageFields({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const committed = value.startsWith("data:") ? "" : value;
  const [draft, setDraft] = useState<string | null>(null);
  const url = draft ?? committed;
  const urlId = useId();
  const canApply = url.trim() !== committed;

  function applyUrl() {
    const address = url.trim();
    if (!address) {
      setDraft(null);
      onChange("");
      return;
    }
    if (!isHttpUrl(address)) {
      toast.error("请输入完整的 http:// 或 https:// 图片地址");
      return;
    }
    setDraft(null);
    onChange(new URL(address).href);
  }

  return (
    <div className="grid gap-2">
      <label htmlFor={urlId} className="sr-only">
        背景图片地址
      </label>
      <div className="flex gap-2">
        <Input
          id={urlId}
          type="url"
          maxLength={2048}
          value={url}
          placeholder="https:// 或粘贴图片地址"
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => {
            const address = url.trim();
            if (address !== committed && (!address || isHttpUrl(address))) applyUrl();
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              applyUrl();
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={!canApply}
          onClick={applyUrl}
        >
          应用
        </Button>
      </div>
    </div>
  );
}

function BannerImageFields({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [url, setUrl] = useState(value.startsWith("data:") ? "" : value);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const urlId = useId();
  const canApply = !!url.trim() && url.trim() !== value;

  function applyUrl() {
    const address = url.trim();
    if (!isHttpUrl(address)) {
      toast.error("请输入完整的 http:// 或 https:// 图片地址");
      return;
    }
    onChange(new URL(address).href);
  }

  return (
    <div className="mt-2 grid gap-2">
      <label htmlFor={urlId} className="sr-only">
        横幅图片地址
      </label>
      <div className="flex gap-2">
        <Input
          id={urlId}
          type="url"
          maxLength={2048}
          value={url}
          placeholder="https:// 图片地址"
          onChange={(event) => setUrl(event.target.value)}
        />
        <Button
          type="button"
          variant="outline"
          disabled={!canApply || uploading}
          onClick={applyUrl}
        >
          应用
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={uploading}
          onClick={() => fileInput.current?.click()}
        >
          {uploading ? "正在处理…" : "上传横幅图片"}
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          hidden
          aria-label="选择横幅图片"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            setUploading(true);
            try {
              onChange(await wallpaperDataURL(file, 1600, 640, 440_000));
            } catch (error) {
              toast.error(
                error instanceof Error ? error.message : "无法读取图片",
              );
            } finally {
              setUploading(false);
            }
          }}
        />
        {value && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={uploading}
            onClick={() => onChange("")}
          >
            恢复默认图片
          </Button>
        )}
      </div>
    </div>
  );
}

async function wallpaperDataURL(
  file: File,
  maxWidth = 2200,
  maxHeight = 2200,
  maxLength = 3_400_000,
) {
  if (!file.type.startsWith("image/")) throw new Error("请选择图片文件");
  if (file.size > 8 * 1024 * 1024) throw new Error("图片需小于 8 MB");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width, maxHeight / bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("当前浏览器无法处理这张图片");
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.84, 0.72, 0.58]) {
    const data = canvas.toDataURL("image/jpeg", quality);
    if (data.length <= maxLength) return data;
  }
  throw new Error("压缩后仍然太大，请换一张尺寸更小的图片");
}

function Block({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section>
      <p className="mb-1.5 text-xs font-medium text-muted-foreground">
        {label}
      </p>
      {children}
    </section>
  );
}

function Segment({
  label,
  value,
  options,
  onChange,
}: {
  label?: string;
  value: string;
  options: [string, string][];
  onChange: (value: string) => void;
}) {
  return (
    <div
      className="flex rounded-lg bg-muted p-0.5"
      role={label ? "group" : undefined}
      aria-label={label}
    >
      {options.map(([id, label]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={cn(
            "flex-1 rounded-md px-2 py-1 text-xs",
            value === id
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
