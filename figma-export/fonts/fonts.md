# Printy Fonts

The Printy design system loads **two** webfont families (see `app/assets/css/design/fonts.css`).

## Aglet Sans — primary
- **CSS family name:** `AgletSansVF` (also referenced as `"Aglet Sans VF"`, `"Aglet Sans"`)
- **Type:** custom superfamily shipped as per-weight TTFs (variable-style face)
- **Weights:** 200 Extra-Light · 300 Light · 400 Regular · 600 Semibold · 700 Bold · 800 Black · 900 Ultra — each with an **Italic** sibling
- **Source:** `app/assets/fonts/design/Aglet-Sans-*.ttf` → copied to `figma-export/fonts/`
- **License:** PROPRIETARY. Bundled in the repo; **confirm a commercial license with the brand owner before production use.** Not on Google Fonts.
- **Figma tip:** use the Figma desktop app "Upload font" (local font) with these TTFs, or convert to `woff2` (e.g. `fonttools`/`transfonter`) for the web/embed.

## Montserrat — fallback / secondary
- **CSS family name:** `Montserrat`
- **Type:** variable font, weight 100–900 (+ italic)
- **Source:** `app/assets/fonts/design/Montserrat-Variable*.woff2` → copied to `figma-export/fonts/`
- **License:** SIL Open Font License (OFL) — free for commercial use
- **Google Fonts:** https://fonts.google.com/specimen/Montserrat
  ```html
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@100..900&display=swap">
  ```

## Present in the repo but NOT part of the design system — do not ship
- **Qurova** (`public/qurova-*.otf/ttf`, weights Light/Medium/Regular/Semibold/Bold): License = **"Demo for Personal Use"** (iFonts). Not referenced by any component. Not for commercial production.
- **Bensoon** (`public/bensoon.otf/ttf`): license unknown; unused by the design system.

## Full font stack (from `main.css`)
```
"AgletSansVF", "Aglet Sans VF", "Aglet Sans", "Montserrat", "Space Grotesk",
ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif
```
`Space Grotesk` and `IBM Plex Mono` appear only as fallback names and are **not** bundled. Add them from Google Fonts if you want exact fallback rendering inside Figma.

## Files in this folder
| File | Family | Weight | Format |
|---|---|---|---|
| `Aglet-Sans-Extra-Light-*.ttf` | Aglet Sans | 200 | TTF |
| `Aglet-Sans-Light-*.ttf` | Aglet Sans | 300 | TTF |
| `Aglet-Sans-Regular-*.ttf` | Aglet Sans | 400 | TTF |
| `Aglet-Sans-Semibold-*.ttf` | Aglet Sans | 600 | TTF |
| `Aglet-Sans-Bold-*.ttf` | Aglet Sans | 700 | TTF |
| `Aglet-Sans-Black-*.ttf` | Aglet Sans | 800 | TTF |
| `Aglet-Sans-Ultra-*.ttf` | Aglet Sans | 900 | TTF |
| `Aglet-Sans-*-Italic-*.ttf` | Aglet Sans | 200–900 | TTF (italic) |
| `Montserrat-Variable.woff2` | Montserrat | 100–900 | woff2 |
| `Montserrat-Variable-Italic.woff2` | Montserrat | 100–900 | woff2 (italic) |
