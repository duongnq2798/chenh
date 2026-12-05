# Brand sources

The Chênh mark and the script that renders every icon PNG from it. Nothing here ships in the app bundle.

## The mark

A red seal (con dấu, theme `seal` `#A8231A`) with a knocked-out inner ring, holding two gold bars (theme dark `gold`
`#E2C36A`) at different heights: the gap ("chênh") between a shop's board and world gold. It follows the lock-and-seal
metaphor in `docs/DESIGN.md` §2. No text, no digits, no prices, and no third-party names or logos.

- `mark.svg`: colour master. Centred on 0,0 in a 1024 box, disc radius 500. The ring is transparent, so the launcher's
  paper background shows through.
- `mark-mono.svg`: one-colour silhouette (ring and bars knocked out) for the Android themed icon.

Edit the geometry in both files together.

## Render

`@resvg/resvg-js` is not an app dependency. Install it in a scratch folder, then run the script from the repo root:

```sh
npm install --prefix /path/to/scratch @resvg/resvg-js@2.6.2
BRAND_DEPS=/path/to/scratch node tools/brand/render.mjs
```

Colours are read from `constants/theme.ts`. The script ends by comparing the `app.json` icon and splash colours with the
theme and prints any difference.

| Output                                      | Size        | Background              | Seal diameter                                                    |
| ------------------------------------------- | ----------- | ----------------------- | ---------------------------------------------------------------- |
| `assets/images/icon.png`                    | 1024 × 1024 | paper `#F1F4F2`, opaque | 80%                                                              |
| `assets/images/android-icon-foreground.png` | 512 × 512   | transparent             | 56% (safe zone 61%)                                              |
| `assets/images/android-icon-background.png` | 512 × 512   | paper, opaque           | none                                                             |
| `assets/images/android-icon-monochrome.png` | 432 × 432   | transparent, one colour | 56%                                                              |
| `assets/images/splash-icon.png`             | 1024 × 1024 | transparent             | 88% (fits the 192 dp circle Android 12+ keeps of a 200 dp image) |
| `assets/images/favicon.png`                 | 48 × 48     | transparent             | 96%                                                              |
| `dapp-store/icon-512.png`                   | 512 × 512   | paper, opaque           | 80%                                                              |
| `dapp-store/banner-1200x600.png`            | 1200 × 600  | paper, opaque           | 360 px, with name and tagline                                    |

Sizes match the Expo template files they replace. The banner uses Barlow Condensed SemiBold and Be Vietnam Pro from
`assets/fonts` (SIL OFL, licences in `assets/fonts/licenses`).
