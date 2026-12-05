// Lets plain Node (24+, which strips TypeScript types itself) run the app's own TypeScript: resolves the "@/" alias
// to the app root and extensionless relative imports to .ts / .tsx / index.ts, the way Metro and vitest do.
// usage: node --import ./tools/seed/register.mjs tools/seed/seed.ts ...
import { existsSync, statSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const TRY = ['', '.ts', '.tsx', `${sep}index.ts`]

function file(base) {
  for (const ext of TRY) {
    const p = base + ext
    if (existsSync(p) && statSync(p).isFile()) return p
  }
  return null
}

registerHooks({
  resolve(specifier, context, next) {
    let base = null
    if (specifier.startsWith('@/')) base = join(ROOT, specifier.slice(2))
    else if (/^\.\.?\//.test(specifier) && context.parentURL?.startsWith('file:')) {
      const parent = fileURLToPath(context.parentURL)
      if (!parent.includes(`${sep}node_modules${sep}`)) base = resolve(dirname(parent), specifier)
    }
    const hit = base && file(base)
    if (hit) return { url: pathToFileURL(hit).href, shortCircuit: true }
    return next(specifier, context)
  },
})
