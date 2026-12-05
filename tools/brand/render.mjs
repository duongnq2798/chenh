#!/usr/bin/env node
/**
 * Renders every Chênh brand PNG from mark.svg / mark-mono.svg (this folder) and the fonts in assets/fonts.
 *
 * The renderer (@resvg/resvg-js) is NOT an app dependency. Install it in any scratch folder and point to it:
 *
 *   npm install --prefix <scratch> @resvg/resvg-js@2.6.2
 *   BRAND_DEPS=<scratch> node tools/brand/render.mjs
 *
 * Colours come from constants/theme.ts (parsed, not imported) so the icon, the splash and the theme cannot drift.
 * The script also checks app.json and prints any colour that differs from the theme. See README.md for sizes.
 */
import { Buffer } from 'node:buffer'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { deflateSync } from 'node:zlib'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..', '..')
const deps = process.env.BRAND_DEPS
if (!deps) {
  console.error('Set BRAND_DEPS to a folder where @resvg/resvg-js@2.6.2 is installed (see the header of this file).')
  process.exit(1)
}
const { Resvg } = createRequire(join(resolve(deps), 'package.json'))('@resvg/resvg-js')

// ---- theme tokens -------------------------------------------------------------------------------------------------
const themeSrc = readFileSync(join(root, 'constants', 'theme.ts'), 'utf8')
function token(theme, name) {
  const block = themeSrc.match(new RegExp(`const ${theme}: ColorTokens = \\{([\\s\\S]*?)\\n\\}`))
  const hit = block && block[1].match(new RegExp(`\\n\\s+${name}: '(#[0-9A-Fa-f]{6})'`))
  if (!hit) throw new Error(`token ${theme}.${name} not found in constants/theme.ts`)
  return hit[1].toUpperCase()
}
const T = {
  paper: token('light', 'bg'),
  night: token('dark', 'bg'),
  ink: token('light', 'ink'),
  inkMuted: token('light', 'inkMuted'),
  seal: token('light', 'seal'),
  gold: token('dark', 'gold'),
  line: token('light', 'line'),
}

// ---- mark sources -------------------------------------------------------------------------------------------------
const markSrc = readFileSync(join(here, 'mark.svg'), 'utf8')
const monoSrc = readFileSync(join(here, 'mark-mono.svg'), 'utf8')
for (const [label, hex] of [
  ['seal', T.seal],
  ['gold', T.gold],
]) {
  if (!markSrc.includes(hex)) console.warn(`warning: mark.svg does not use theme ${label} ${hex}`)
}
/** Inner content of an <svg> file (its children), for nesting inside a composed SVG. */
const inner = (src) => src.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')
const MARK = inner(markSrc)
const MONO = inner(monoSrc)

/**
 * A square SVG with the mark centred. `disc` is the seal's diameter as a fraction of the canvas.
 * The mark geometry has a 500 radius in a 1024 box, so scale = disc * size / 1000.
 */
function squareSvg(size, { disc, bg = null, mono = false }) {
  const scale = (disc * size) / 1000
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`,
    bg ? `<rect width="${size}" height="${size}" fill="${bg}"/>` : '',
    `<g transform="translate(${size / 2} ${size / 2}) scale(${scale})">${mono ? MONO : MARK}</g>`,
    '</svg>',
  ].join('')
}

const fontFiles = ['BarlowCondensed-SemiBold.ttf', 'BeVietnamPro-Regular.ttf', 'BeVietnamPro-Medium.ttf'].map((f) =>
  join(root, 'assets', 'fonts', f),
)
/** CRC-32 for PNG chunks. */
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  let c = 0xffffffff
  for (const b of body) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8)
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE((c ^ 0xffffffff) >>> 0, body.length + 4)
  return out
}
/** Re-encodes resvg's RGBA pixels as an RGB PNG (no alpha channel), after checking every pixel is opaque. */
function opaquePng({ pixels, width, height }) {
  const rows = Buffer.alloc((width * 3 + 1) * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (pixels[i + 3] !== 255) throw new Error(`pixel ${x},${y} is not opaque`)
      pixels.copy(rows, y * (width * 3 + 1) + 1 + x * 3, i, i + 3)
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr.set([8, 2, 0, 0, 0], 8) // 8-bit, colour type 2 (RGB)
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/** Renders an SVG string to a PNG under the repo root. `opaque` writes RGB with no alpha channel. */
function render(svg, file, { opaque = false } = {}) {
  const img = new Resvg(svg, {
    background: 'rgba(0,0,0,0)',
    font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Be Vietnam Pro' },
  }).render()
  const png = opaque ? opaquePng(img) : img.asPng()
  const out = join(root, file)
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, png)
  console.log(`wrote ${file} (${img.width}x${img.height}, ${opaque ? 'RGB' : 'RGBA'})`)
}

// ---- app icons (sizes kept from the Expo template) ----------------------------------------------------------------
// Adaptive icon layers are 108 dp; Android keeps a 66 dp circle (61%) safe under every mask. The seal is 56% wide (84% of the 72 dp a mask shows).
const ADAPTIVE_DISC = 0.56
render(squareSvg(1024, { disc: 0.8, bg: T.paper }), 'assets/images/icon.png', { opaque: true })
render(squareSvg(512, { disc: ADAPTIVE_DISC }), 'assets/images/android-icon-foreground.png')
render(
  `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="${T.paper}"/></svg>`,
  'assets/images/android-icon-background.png',
  { opaque: true },
)
render(squareSvg(432, { disc: ADAPTIVE_DISC, mono: true }), 'assets/images/android-icon-monochrome.png')
// Splash: expo-splash-screen draws the image 200 dp wide in a 288 dp canvas and Android 12+ masks a 192 dp circle,
// so the seal stays at 88% of the image (176 dp).
render(squareSvg(1024, { disc: 0.88 }), 'assets/images/splash-icon.png')
render(squareSvg(48, { disc: 0.96 }), 'assets/images/favicon.png')

// ---- dApp Store kit -----------------------------------------------------------------------------------------------
render(squareSvg(512, { disc: 0.8, bg: T.paper }), 'dapp-store/icon-512.png', { opaque: true })

function bannerSvg() {
  const W = 1200
  const H = 600
  const d = 360 // seal diameter
  const cx = 330
  const cy = H / 2
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`,
    `<rect width="${W}" height="${H}" fill="${T.paper}"/>`,
    // a ledger hairline, the board's row rule, under the words
    `<rect x="560" y="${cy + 64}" width="520" height="2" fill="${T.line}"/>`,
    `<g transform="translate(${cx} ${cy}) scale(${d / 1000})">${MARK}</g>`,
    `<text x="556" y="${cy + 30}" font-family="Barlow Condensed" font-weight="600" font-size="184" fill="${T.ink}">Chênh</text>`,
    `<text x="560" y="${cy + 120}" font-family="Be Vietnam Pro" font-weight="500" font-size="34" fill="${T.ink}">Gold shop board vs world gold.</text>`,
    `<text x="560" y="${cy + 170}" font-family="Be Vietnam Pro" font-weight="400" font-size="30" fill="${T.inkMuted}">Sign what you saw, on devnet.</text>`,
    '</svg>',
  ].join('')
}
render(bannerSvg(), 'dapp-store/banner-1200x600.png', { opaque: true })

// ---- app.json colours vs theme ------------------------------------------------------------------------------------
const app = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')).expo
const splash = app.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-splash-screen')?.[1] ?? {}
const want = [
  ['android.adaptiveIcon.backgroundColor', app.android?.adaptiveIcon?.backgroundColor, T.paper],
  ['expo-splash-screen backgroundColor', splash.backgroundColor, T.paper],
  ['expo-splash-screen dark.backgroundColor', splash.dark?.backgroundColor, T.night],
]
let drift = false
for (const [where, have, should] of want) {
  if ((have ?? '').toUpperCase() !== should) {
    drift = true
    console.warn(`app.json ${where} is ${have}, theme says ${should}`)
  }
}
if (!drift) console.log('app.json colours match constants/theme.ts')
