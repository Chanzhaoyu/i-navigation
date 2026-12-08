# 拾贰 (isee-navigation)

Go (Gin + GORM + SQLite) + React (Vite + TypeScript) bookmark & personal portal.

## Commands
- `make dev` — Go API (`:8791`, `air` hot reload) + Vite (`:4317`, proxies `/api` & `/swagger`)
- `make check` — `go vet`, `go test ./...`, `oxlint`, `web test`, `tsc -b`, `vite build`, `go build`
- `make swagger` — regenerate `docs/` from handler annotations (`swag init`)
- `make build` / `make package` / `make package-windows` — embed `web/dist` into Go binary (`-tags embeddist`) and bundle FFmpeg

## Domain & Judgment Calls (Not Mechanically Enforced)
- **Thin concrete services**: Keep handlers depending on concrete `*service.Xxx` structs rather than speculative interfaces, and keep `web/src/lib/api.ts` hand-written next to Go DTOs (`docs/swagger.json` remains generated for verification).
- **Single-instance SQLite constraint**: SQLite write lock (`MaxOpenConns(1)`), in-process weather/RSS/quote caches, and the 6h feed ticker assume 1 process (`instances: 1`; never `pm2 scale`).
- **SSRF fake-IP exception**: `internal/service/safehttp.go` intentionally excludes `198.18.0.0/15` so macOS transparent proxies work; re-evaluate before multi-tenant public hosting.
- **Intentional product/security boundaries**:
  - `ADMIN_USERNAME` is promoted on boot; default `JWT_SECRET`/`ADMIN_PASSWORD` warn without aborting startup, and registration defaults to enabled.
  - `parseICS` handles simple `DTSTART` + `SUMMARY` events only (no `RRULE` expansion or multi-day spans); lunar birthdays match by absolute month (not distinguishing leap vs regular months); `YearGrid` renders sequential 1..N days without weekday offsets.
  - `transfer` exports/imports public navigation only (not full DB backup); disabled public items are hidden from navigation lists, while direct ID ownership checks do not add extra enabled-state blocks.
- **Compatibility paths not to drop casually**: `CalendarEvent.RemindBeforeMinutes` (legacy single reminder), `localStorage['theme']`, and `Link.Envs` JSON/import compatibility.
- **External reverse-proxy ops caveats**: Nginx/IIS must allow `520m`/`530000000` body size and `600s` proxy timeout for video transcoding; IIS ARR requires `Enable proxy` + `preserveHostHeader=True` (otherwise CORS 403 on `/assets/*`) and an empty site physical directory (never the app folder containing `.env`/`nav.db`).
