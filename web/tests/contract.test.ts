import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { bannerPresets, defaultAppearance, normalizeAppearance, presets } from '../src/lib/appearance.ts'

const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repoDir = path.resolve(webDir, '..')

function readRepoFile(relPath: string): string {
  return readFileSync(path.join(repoDir, relPath), 'utf8')
}

function listFiles(dir: string, ext: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...listFiles(full, ext))
    else if (entry.name.endsWith(ext)) out.push(full)
  }
  return out
}

function extractGoOneOf(goSrc: string, fieldName: string): string[] {
  const match = goSrc.match(new RegExp(`!oneOf\\(look\\.${fieldName},\\s*([^)]+)\\)`))
  assert.ok(match, `missing oneOf check for look.${fieldName} in internal/service/appearance.go`)
  return [...match[1].matchAll(/"([^"]*)"/g)].map((m) => m[1])
}

function extractGoStructJSONFields(goSrc: string, structName: string): string[] {
  const blockMatch = goSrc.match(new RegExp(`type\\s+${structName}\\s+struct\\s*\\{([\\s\\S]*?)\\n\\}`))
  assert.ok(blockMatch, `missing Go struct ${structName}`)
  const fields: string[] = []
  for (const line of blockMatch[1].split('\n')) {
    const tagMatch = line.match(/json:"([^"]+)"/)
    if (!tagMatch) continue
    const jsonName = tagMatch[1].split(',')[0]
    if (jsonName && jsonName !== '-') fields.push(jsonName)
  }
  return fields
}

function extractTSObjectFields(tsSrc: string, typeName: string): string[] {
  const match = tsSrc.match(new RegExp(`export\\s+type\\s+${typeName}\\s*=\\s*\\{([\\s\\S]*?)\\n\\}`))
  assert.ok(match, `missing TS type ${typeName} in web/src/lib/types.ts`)
  const fields: string[] = []
  let depth = 0
  for (const line of match[1].split('\n')) {
    const trimmed = line.trim()
    if (depth === 0) {
      const propMatch = trimmed.match(/^(\w+)\??:/)
      if (propMatch) fields.push(propMatch[1])
    }
    for (const ch of trimmed) {
      if (ch === '{') depth++
      else if (ch === '}') depth--
    }
  }
  return fields
}

test('appearance defaults, enums, bounds, and index.html bootstrap stay synced with Go', () => {
  const goAppearance = readRepoFile('internal/service/appearance.go')

  assert.deepEqual(presets.map((p) => p.id), extractGoOneOf(goAppearance, 'Preset'))
  assert.deepEqual(bannerPresets.map((b) => b.image), extractGoOneOf(goAppearance, 'BannerImage'))

  const goDefaults = goAppearance.match(/func DefaultAppearance\(\) Appearance \{\s*return Appearance\{([\s\S]*?)\n\s*\}/)
  assert.ok(goDefaults, 'missing DefaultAppearance() in Go')
  const expectedDefaults: Record<string, string | number> = {}
  for (const line of goDefaults[1].split('\n')) {
    const m = line.match(/^\s*(\w+):\s*(.+?),?\s*$/)
    if (!m) continue
    const key = m[1][0].toLowerCase() + m[1].slice(1)
    const rawVal = m[2].trim()
    expectedDefaults[key] = rawVal.startsWith('"') ? rawVal.slice(1, -1) : Number(rawVal)
  }
  for (const [k, v] of Object.entries(expectedDefaults)) {
    assert.equal((defaultAppearance as Record<string, unknown>)[k], v, `defaultAppearance.${k} drifted from Go`)
  }

  // Blur/overlay bounds match Go normalizeAppearance (0..24 and 0..90)
  assert.match(goAppearance, /look\.BackgroundBlur < 0 \|\| look\.BackgroundBlur > 24/)
  assert.match(goAppearance, /look\.BackgroundOverlay < 0 \|\| look\.BackgroundOverlay > 90/)
  assert.equal(normalizeAppearance({ backgroundBlur: -5 }).backgroundBlur, 0)
  assert.equal(normalizeAppearance({ backgroundBlur: 99 }).backgroundBlur, 24)
  assert.equal(normalizeAppearance({ backgroundOverlay: -1 }).backgroundOverlay, 0)
  assert.equal(normalizeAppearance({ backgroundOverlay: 120 }).backgroundOverlay, 90)

  // index.html pre-hydration boot script reads the same localStorage keys & dataset attributes
  const indexHtml = readRepoFile('web/index.html')
  for (const key of ['nav.token', 'nav.guestAppearance', 'nav.appearance']) {
    assert.ok(indexHtml.includes(`'${key}'`), `web/index.html missing storage key ${key}`)
  }
  for (const attr of ['preset', 'radius', 'density', 'card', 'bg', 'accent', 'customBackground']) {
    assert.ok(indexHtml.includes(`dataset.${attr}`), `web/index.html missing dataset.${attr}`)
  }
})

test('frontend DTO types match Go struct json tags', () => {
  const dtoGo = readRepoFile('internal/model/dto.go')
  const modelGo = readRepoFile('internal/model/model.go')
  const extraGo = readRepoFile('internal/model/extra.go')
  const widgetGo = readRepoFile('internal/service/widget.go')
  const transferGo = readRepoFile('internal/service/transfer.go')
  const poetryGo = readRepoFile('internal/service/poetry.go')
  const typesTs = readRepoFile('web/src/lib/types.ts')

  const pairs: Array<{ goSrc: string; goName: string; tsName: string; allowGoOnly?: string[] }> = [
    { goSrc: dtoGo, goName: 'UserDTO', tsName: 'User' },
    { goSrc: dtoGo, goName: 'BrandingDTO', tsName: 'Branding' },
    { goSrc: dtoGo, goName: 'LoginResult', tsName: 'LoginResult' },
    { goSrc: dtoGo, goName: 'CategoryDTO', tsName: 'Category' },
    { goSrc: dtoGo, goName: 'ParamDTO', tsName: 'LinkParam' },
    { goSrc: dtoGo, goName: 'LinkDTO', tsName: 'LinkRecord', allowGoOnly: ['envs'] },
    { goSrc: dtoGo, goName: 'NavLink', tsName: 'PublicLink', allowGoOnly: ['envs'] },
    { goSrc: dtoGo, goName: 'NavCategory', tsName: 'PublicCategory' },
    { goSrc: extraGo, goName: 'Tag', tsName: 'Tag', allowGoOnly: ['createdAt', 'updatedAt'] },
    { goSrc: extraGo, goName: 'CalendarEvent', tsName: 'CalendarEvent', allowGoOnly: ['createdAt', 'updatedAt'] },
    { goSrc: extraGo, goName: 'FeedItem', tsName: 'FeedItem' },
    { goSrc: extraGo, goName: 'ChangelogEntry', tsName: 'ChangelogEntry' },
    { goSrc: extraGo, goName: 'CalendarFeed', tsName: 'CalendarFeed', allowGoOnly: ['lastFetchedAt', 'createdAt', 'updatedAt'] },
    { goSrc: transferGo, goName: 'ImportResult', tsName: 'TransferResult' },
    { goSrc: widgetGo, goName: 'WidgetSettings', tsName: 'WidgetSettings' },
    { goSrc: widgetGo, goName: 'WidgetPreference', tsName: 'WidgetPreference' },
    { goSrc: widgetGo, goName: 'WidgetPreferences', tsName: 'WidgetPreferences' },
    { goSrc: widgetGo, goName: 'WeatherWidget', tsName: 'WeatherWidget' },
    { goSrc: widgetGo, goName: 'RSSWidget', tsName: 'RSSWidget' },
    { goSrc: widgetGo, goName: 'WidgetLink', tsName: 'WidgetLink', allowGoOnly: ['envs'] },
    { goSrc: widgetGo, goName: 'WidgetData', tsName: 'WidgetData' },
    { goSrc: widgetGo, goName: 'VisitStat', tsName: 'VisitStat' },
    { goSrc: widgetGo, goName: 'WeatherPlace', tsName: 'WeatherPlace' },
    { goSrc: poetryGo, goName: 'Poetry', tsName: 'Poetry' },
    { goSrc: modelGo, goName: 'SessionDTO', tsName: 'LoginSession' },
  ]

  for (const { goSrc, goName, tsName, allowGoOnly = [] } of pairs) {
    const goFields = new Set(extractGoStructJSONFields(goSrc, goName))
    const tsFields = new Set(extractTSObjectFields(typesTs, tsName))
    for (const f of tsFields) {
      assert.ok(goFields.has(f), `TS ${tsName}.${f} is missing from Go ${goName}`)
    }
    for (const f of goFields) {
      if (!allowGoOnly.includes(f)) {
        assert.ok(tsFields.has(f), `Go ${goName}.${f} is missing from TS ${tsName}`)
      }
    }
  }
})

test('tool registry is valid and API fetch calls stay centralized in api.ts', () => {
  const registrySrc = readRepoFile('web/src/tools/registry.tsx')
  const catMatch = registrySrc.match(/export const toolCategories:\s*ToolCategory\[\]\s*=\s*\[([^\]]+)\]/)
  assert.ok(catMatch, 'missing toolCategories in registry.tsx')
  const categories = [...catMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1])

  const toolsMatch = registrySrc.match(/export const tools:\s*ToolDefinition\[\]\s*=\s*\[([\s\S]*?)\n\]/)
  assert.ok(toolsMatch, 'missing tools array in registry.tsx')
  const ids = [...toolsMatch[1].matchAll(/id:\s*'([^']+)'/g)].map((m) => m[1])
  const cats = [...toolsMatch[1].matchAll(/category:\s*'([^']+)'/g)].map((m) => m[1])
  assert.ok(ids.length > 0 && ids.length === cats.length, 'each tool must define id and category')

  const seenIds = new Set<string>()
  for (let i = 0; i < ids.length; i++) {
    assert.ok(ids[i].length > 0, 'tool id must be non-empty')
    assert.ok(!seenIds.has(ids[i]), `duplicate tool id: ${ids[i]}`)
    seenIds.add(ids[i])
    assert.ok(categories.includes(cats[i]), `invalid tool category ${cats[i]} on ${ids[i]}`)
  }

  const srcFiles = [...listFiles(path.join(webDir, 'src'), '.ts'), ...listFiles(path.join(webDir, 'src'), '.tsx')]
  for (const file of srcFiles) {
    const rel = path.relative(webDir, file)
    if (rel === 'src/lib/api.ts') continue
    const content = readFileSync(file, 'utf8')
    assert.ok(!/\bfetch\s*\(/.test(content), `${rel} calls fetch() directly instead of web/src/lib/api.ts`)
  }
})
