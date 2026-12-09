import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowRight, Eye, EyeOff, Sparkles } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { SiteHeader } from "@/components/site-header";
import { BrandLogo } from "@/components/branding-provider";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { ApiError, api, setToken } from "@/lib/api";
import { queryClient, queryKeys } from "@/lib/query";
import { passwordError } from "@/lib/password";

const loginSchema = z.object({
  username: z.string().trim().min(1, "请填写用户名").max(64, "用户名太长"),
  password: z.string().min(1, "请填写密码").max(128, "密码太长"),
});

const registrationSchema = z.object({
  username: z.string().trim().min(2, "用户名至少 2 个字").max(32, "用户名太长"),
  password: z
    .string()
    .refine((value) => !passwordError(value), {
      message: "密码长度需为 6–72 字节（中文通常占 3 字节）",
    }),
});

type FormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const search = useSearch({ from: "/admin/login" });
  const [mode, setMode] = useState<"login" | "register">("login");
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState("");
  const registration = useQuery({
    queryKey: queryKeys.registration,
    queryFn: api.registration,
  });
  const form = useForm<FormValues>({
    resolver: zodResolver(
      mode === "register" ? registrationSchema : loginSchema,
    ),
    defaultValues: { username: "", password: "" },
  });

  async function onSubmit(values: FormValues) {
    setFormError("");
    try {
      const result =
        mode === "register"
          ? await api.register(values.username, values.password)
          : await api.login(values.username, values.password);
      setToken(result.token);
      await queryClient.invalidateQueries();
      if (search.redirect) {
        window.location.assign(search.redirect);
        return;
      }
      await navigate({
        to: result.user.role === "admin" ? "/admin/links" : "/",
      });
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : "登录失败");
    }
  }

  const errors = form.formState.errors;

  return (
    <div className="interior min-h-svh">
      <SiteHeader />
      <main className="workspace-frame mx-auto">
        <div className="login-layout interior-panel">
          <div
            className="login-image relative hidden lg:block"
            aria-hidden="true"
          >
            <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-black/70 via-black/15 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-8 text-white">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.02em] text-white/85">
                <Sparkles className="size-3.5" /> 个人工作台
              </span>
              <p className="max-w-88 text-[15px] leading-snug text-white">
                链接、日程、应用与更新日志，都在同一个入口。
              </p>
            </div>
          </div>
          <form
            className="w-full max-w-sm justify-self-center p-6 sm:p-10"
            onSubmit={form.handleSubmit(onSubmit)}
            noValidate
          >
            <BrandLogo
              compassFallback
              className="mb-7 flex items-center gap-2.5"
              textClassName="text-sm font-semibold"
            />
            <h1 className="workspace-title">
              {mode === "login" ? "欢迎回来" : "创建账号"}
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {mode === "login"
                ? "登录后可以收藏、编辑自己的链接。"
                : "注册后即可保存自己的分类与书签。"}
            </p>

            <FieldGroup className="mt-7 gap-4">
              <Field data-invalid={!!errors.username}>
                <FieldLabel htmlFor="username">用户名</FieldLabel>
                <Input
                  id="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-invalid={!!errors.username}
                  aria-describedby={
                    errors.username ? "username-error" : undefined
                  }
                  {...form.register("username")}
                />
                {errors.username && (
                  <FieldDescription
                    id="username-error"
                    role="alert"
                    className="text-destructive"
                  >
                    {errors.username.message}
                  </FieldDescription>
                )}
              </Field>
              <Field data-invalid={!!errors.password}>
                <FieldLabel htmlFor="password">密码</FieldLabel>
                <InputGroup>
                  <InputGroupInput
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                    aria-invalid={!!errors.password}
                    aria-describedby={
                      errors.password ? "password-error" : undefined
                    }
                    {...form.register("password")}
                  />
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      size="icon-xs"
                      aria-label={showPassword ? "隐藏密码" : "显示密码"}
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((value) => !value)}
                    >
                      {showPassword ? <EyeOff /> : <Eye />}
                    </InputGroupButton>
                  </InputGroupAddon>
                </InputGroup>
                {errors.password && (
                  <FieldDescription
                    id="password-error"
                    role="alert"
                    className="text-destructive"
                  >
                    {errors.password.message}
                  </FieldDescription>
                )}
              </Field>
            </FieldGroup>

            {formError && (
              <Alert variant="destructive" className="mt-4" role="alert">
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}

            <Button
              type="submit"
              size="lg"
              className="mt-6 h-11 w-full"
              disabled={form.formState.isSubmitting}
            >
              {form.formState.isSubmitting
                ? "请稍候…"
                : mode === "register"
                  ? "注册并进入"
                  : "进入导航"}
              {!form.formState.isSubmitting && (
                <ArrowRight data-icon="inline-end" />
              )}
            </Button>

            {registration.data?.enabled && (
              <button
                type="button"
                className="mx-auto mt-5 block text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                onClick={() => {
                  setMode(mode === "login" ? "register" : "login");
                  form.clearErrors();
                  setFormError("");
                }}
              >
                {mode === "login" ? "没有账号？注册" : "已有账号？登录"}
              </button>
            )}
          </form>
        </div>
      </main>
    </div>
  );
}
