#!/usr/bin/env python3
"""Build Printy design tokens (DTCG JSON + Markdown) from the audited source.

Source of truth (audited):
  - app/assets/css/main.css        (@theme + :root --p-* vars)
  - app/assets/css/design/tokens.css
  - app/assets/css/design/base.css (design-root surface overrides)
  - app/shared/brand.ts           (BRAND_COLOURS)

Tokens are named by ROLE (printy-<role>), never by raw hex.
Outputs:
  figma-export/tokens/tokens.json  (DTCG, importable as Figma variables)
  figma-export/tokens/tokens.md    (human-readable reference)
"""
import json
import os

TOKEN_PREFIX = "printy"

# ---------------------------------------------------------------- colors
color = {
    # --- neutral surface / ink scale (light theme) ---
    "bg":                {"$type": "color", "$value": "#F4F1EA", "$description": "Paper background — app base canvas"},
    "bg-soft":           {"$type": "color", "$value": "#EFEAE0", "$description": "Soft background — sunken panels / disabled fills"},
    "bg-deep":           {"$type": "color", "$value": "#F2EEE5", "$description": "Deep paper — alternate section band"},
    "surface":           {"$type": "color", "$value": "#FCFAF4", "$description": "Panel / card surface"},
    "surface-2":         {"$type": "color", "$value": "#EFEAE0", "$description": "Secondary surface"},
    "surface-dark":      {"$type": "color", "$description": "Dark surface (dash chips, on-dark panels)", "$value": "#090D13"},
    "ink":               {"$type": "color", "$value": "#1B1710", "$description": "Primary text / headings"},
    "ink-light":         {"$type": "color", "$value": "#39342B", "$description": "Secondary heading ink"},
    "ink-muted":         {"$type": "color", "$value": "#514D43", "$description": "Muted body text"},
    "ink-subtle":        {"$type": "color", "$value": "#5F5A4F", "$description": "Subtle / meta text"},
    "border":            {"$type": "color", "$value": "#DED8CB", "$description": "Default border"},
    "border-light":      {"$type": "color", "$value": "#E1DBCB", "$description": "Hairline / inner border"},
    "border-strong":     {"$type": "color", "$value": "#C4BBAA", "$description": "Stronger border on hover/active"},

    # --- brand (primary green) scale + roles ---
    "primary":           {"$type": "color", "$value": "#0B7A52", "$description": "Primary brand green (CTAs, links, focus)"},
    "primary-hover":     {"$type": "color", "$value": "#096645", "$description": "Primary hover"},
    "primary-soft":      {"$type": "color", "$value": "#EAF6F0", "$description": "Primary tinted surface"},
    "primary-border":    {"$type": "color", "$value": "#A8DBC4", "$description": "Primary tinted border"},
    "primary-50":        {"$type": "color", "$value": "#eaf6f0"},
    "primary-100":       {"$type": "color", "$value": "#d3ede1"},
    "primary-200":       {"$type": "color", "$value": "#a8dbc4"},
    "primary-300":       {"$type": "color", "$value": "#75c2a3"},
    "primary-400":       {"$type": "color", "$value": "#3fa67e"},
    "primary-500":       {"$type": "color", "$value": "#0B7A52"},
    "primary-600":       {"$type": "color", "$value": "#096648"},
    "primary-700":       {"$type": "color", "$value": "#08513b"},
    "primary-800":       {"$type": "color", "$value": "#073f2f"},
    "primary-900":       {"$type": "color", "$value": "#052d22"},
    "primary-950":       {"$type": "color", "$value": "#031b14"},

    # --- secondary (mirage blue) scale ---
    "secondary":         {"$type": "color", "$value": "#4173B6", "$description": "Secondary / link blue"},
    "secondary-hover":   {"$type": "color", "$value": "#305999", "$description": "Secondary hover"},
    "secondary-soft":    {"$type": "color", "$value": "#E7EDF7", "$description": "Secondary tinted surface"},
    "secondary-dark":    {"$type": "color", "$value": "#090D13", "$description": "Secondary dark (text on blue)"},
    "secondary-50":      {"$type": "color", "$value": "#f3f6fc"},
    "secondary-100":     {"$type": "color", "$value": "#e7edf7"},
    "secondary-200":     {"$type": "color", "$value": "#cad8ed"},
    "secondary-300":     {"$type": "color", "$value": "#9bb7de"},
    "secondary-400":     {"$type": "color", "$value": "#6591cb"},
    "secondary-500":     {"$type": "color", "$value": "#4173b6"},
    "secondary-600":     {"$type": "color", "$value": "#305999"},
    "secondary-700":     {"$type": "color", "$value": "#28487c"},
    "secondary-800":     {"$type": "color", "$value": "#243e68"},
    "secondary-900":     {"$type": "color", "$value": "#233657"},
    "secondary-950":     {"$type": "color", "$value": "#101828"},

    # --- brand orange (logo / accent) ---
    "brand-orange":      {"$type": "color", "$value": "#E54725", "$description": "Brand orange — logo mark, favicon mask"},
    "selection":         {"$type": "color", "$value": "#FF7A29", "$description": "Text-selection / highlight accent"},

    # --- semantic status ---
    "success":           {"$type": "color", "$value": "#2FBF71", "$description": "Success / live / ok"},
    "success-soft":      {"$type": "color", "$value": "#E9F9F0", "$description": "Success tinted surface"},
    "warning":           {"$type": "color", "$value": "#F5A623", "$description": "Warning / pending"},
    "warning-soft":      {"$type": "color", "$value": "#FDF3E2", "$description": "Warning tinted surface"},
    "danger":            {"$type": "color", "$value": "#FB4D6D", "$description": "Danger / error / destructive"},
    "danger-soft":       {"$type": "color", "$value": "#FEE7EB", "$description": "Danger tinted surface"},
    "info":              {"$type": "color", "$value": "#49A8FF", "$description": "Informational"},
    "info-soft":         {"$type": "color", "$value": "#E8F3FF", "$description": "Info tinted surface"},
    "overdue":           {"$type": "color", "$value": "#FF6B4A", "$description": "Overdue / escalated"},
    "done":              {"$type": "color", "$value": "#9BA3B4", "$description": "Done / neutral-grey status"},

    # --- on-dark text ---
    "text-on-dark":         {"$type": "color", "$value": "#f8fafc"},
    "text-on-dark-muted":   {"$type": "color", "$value": "#cbd5e1"},
    "text-on-dark-soft":    {"$type": "color", "$value": "#94a3b8"},

    # --- calculator surface (distinct calculator context) ---
    "calculator-bg":        {"$type": "color", "$value": "#F2EEE5"},
    "calculator-surface":   {"$type": "color", "$value": "#FCFAF4"},
    "calculator-text":      {"$type": "color", "$value": "#1B1710"},
    "calculator-muted":     {"$type": "color", "$value": "#57544B"},
    "calculator-border":    {"$type": "color", "$value": "#D9D2C2"},

    # --- misc utility ---
    "whatsapp":          {"$type": "color", "$value": "#25D366", "$description": "WhatsApp action"},
    "whatsapp-hover":    {"$type": "color", "$value": "#1ebe5c"},
    "print-ink":         {"$type": "color", "$value": "#0B0C10", "$description": "True black for print/preview"},
    "inkcraft":          {"$type": "color", "$value": "#1B1710"},

    # --- design-root surface overrides (design layouts only) ---
    "paper-design":      {"$type": "color", "$value": "#f6f2e7", "$description": "design-root paper override (design layouts)"},
    "ink-design":        {"$type": "color", "$value": "#1a1712", "$description": "design-root ink override (design layouts)"},

    # --- line tints (translucent, used for grids/hairlines) ---
    "line":              {"$type": "color", "$value": "rgb(26 23 18 / 0.14)", "$description": "Hairline line tint"},
    "line-strong":       {"$type": "color", "$value": "rgb(26 23 18 / 0.32)", "$description": "Strong line tint"},

    # --- brand chrome (from brand.ts) ---
    "brand-charcoal":    {"$type": "color", "$value": "#404043", "$description": "Brand charcoal — theme/background chrome"},
    "brand-white":       {"$type": "color", "$value": "#FFFFFF"},
}

# Role-scoped brand colours (data-role="client|partner|production")
role = {
    "client": {
        "brand":        {"$type": "color", "$value": "#e44725", "$description": "Client role brand"},
        "brand-deep":   {"$type": "color", "$value": "#a8301a"},
        "brand-bright": {"$type": "color", "$value": "#f06a4b"},
        "mint":         {"$type": "color", "$value": "#fdece6"},
        "mint-2":       {"$type": "color", "$value": "#f9dbd0"},
    },
    "partner": {
        "brand":        {"$type": "color", "$value": "#2867b2", "$description": "Partner role brand"},
        "brand-deep":   {"$type": "color", "$value": "#1c4a80"},
        "brand-bright": {"$type": "color", "$value": "#4a86c8"},
        "mint":         {"$type": "color", "$value": "#e8f0fa"},
        "mint-2":       {"$type": "color", "$value": "#d6e4f4"},
    },
    "production": {
        "brand":        {"$type": "color", "$value": "#0a8c60", "$description": "Production role brand"},
        "brand-deep":   {"$type": "color", "$value": "#076846"},
        "brand-bright": {"$type": "color", "$value": "#14a876"},
        "mint":         {"$type": "color", "$value": "#e6f4ee"},
        "mint-2":       {"$type": "color", "$value": "#d2ebde"},
    },
}

# ---------------------------------------------------------------- typography
BODY_STACK = '"AgletSansVF", "Aglet Sans VF", "Aglet Sans", "Montserrat", "Space Grotesk", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
MONO_STACK = '"AgletSansVF", "Aglet Sans VF", "AgletSans Variable", ui-monospace, "IBM Plex Mono", monospace'

typography = {
    "font-family": {
        "body":     {"$type": "fontFamily", "$value": BODY_STACK, "$description": "Body / UI text"},
        "heading":  {"$type": "fontFamily", "$value": BODY_STACK, "$description": "Headings"},
        "accent":   {"$type": "fontFamily", "$value": BODY_STACK, "$description": "Buttons / links / labels"},
        "display":  {"$type": "fontFamily", "$value": BODY_STACK, "$description": "Display / hero"},
        "mono":     {"$type": "fontFamily", "$value": MONO_STACK, "$description": "Numerals / codes / meta"},
    },
    "font-size": {
        "base":  {"$type": "dimension", "$value": "1rem",    "$description": "Body — 16px, line-height 1.55"},
        "xs":    {"$type": "dimension", "$value": "0.75rem", "$description": "12px — micro labels"},
        "sm":    {"$type": "dimension", "$value": "0.875rem","description": "14px — small text / inputs"},
        "2xl":   {"$type": "dimension", "$value": "1.625rem","description": "26px"},
        "3xl":   {"$type": "dimension", "$value": "1.9rem",  "$description": "30.4px"},
        "4xl":   {"$type": "dimension", "$value": "2.3rem",  "$description": "36.8px"},
        "5xl":   {"$type": "dimension", "$value": "3rem",    "$description": "48px"},
        "6xl":   {"$type": "dimension", "$value": "3.7rem",  "$description": "59.2px"},
        "7xl":   {"$type": "dimension", "$value": "4.55rem", "$description": "72.8px"},
    },
    "font-size-line-height": {
        "base": {"$type": "number", "$value": 1.55},
        "2xl":  {"$type": "number", "$value": 1.3077},
        "3xl":  {"$type": "number", "$value": 1.2105},
        "4xl":  {"$type": "number", "$value": 1.1739},
        "5xl":  {"$type": "number", "$value": 1.0},
        "6xl":  {"$type": "number", "$value": 1.0},
        "7xl":  {"$type": "number", "$value": 1.0},
    },
    "font-weight": {
        "thin":      {"$type": "fontWeight", "$value": 200, "$description": "Aglet Extra-Light"},
        "light":     {"$type": "fontWeight", "$value": 300},
        "regular":   {"$type": "fontWeight", "$value": 400},
        "medium":    {"$type": "fontWeight", "$value": 500},
        "semibold":  {"$type": "fontWeight", "$value": 600},
        "bold":      {"$type": "fontWeight", "$value": 700, "$description": "Headings default"},
        "extrabold": {"$type": "fontWeight", "$value": 800},
        "black":     {"$type": "fontWeight", "$value": 900},
    },
    "letter-spacing": {
        "body":    {"$type": "dimension", "$value": "0.01em"},
        "heading": {"$type": "dimension", "$value": "-0.02em"},
        "label":   {"$type": "dimension", "$value": "0.14em", "$description": "Uppercase mono labels"},
    },
}

# ---------------------------------------------------------------- spacing
spacing = {
    "1":  {"$type": "dimension", "$value": "0.25rem"},
    "2":  {"$type": "dimension", "$value": "0.5rem"},
    "3":  {"$type": "dimension", "$value": "0.75rem"},
    "4":  {"$type": "dimension", "$value": "1rem"},
    "5":  {"$type": "dimension", "$value": "1.25rem"},
    "6":  {"$type": "dimension", "$value": "1.5rem"},
    "8":  {"$type": "dimension", "$value": "2rem"},
    "10": {"$type": "dimension", "$value": "2.5rem"},
}

# ---------------------------------------------------------------- radius
radius = {
    "sm":        {"$type": "dimension", "$value": "0.5rem",  "$description": "Small — chips, tags"},
    "md":        {"$type": "dimension", "$value": "0.75rem", "$description": "Medium — controls, inputs"},
    "lg":        {"$type": "dimension", "$value": "1rem",    "$description": "Large — cards, panels"},
    "xl":        {"$type": "dimension", "$value": "1.25rem", "$description": "Extra-large — showcases, modals"},
    "control":   {"$type": "dimension", "$value": "0.75rem", "$description": "Alias of md — form controls"},
    "panel":     {"$type": "dimension", "$value": "1rem",    "$description": "Alias of lg — panels"},
    "showcase":  {"$type": "dimension", "$value": "1.25rem", "$description": "Alias of xl — showcases"},
}

# ---------------------------------------------------------------- shadow
shadow = {
    "sm":      {"$type": "shadow", "$value": "0 1px 2px 0 rgb(16 24 40 / 0.05)", "$description": "Controls"},
    "md":      {"$type": "shadow", "$value": "0 8px 20px -12px rgb(16 24 40 / 0.14), 0 3px 8px -6px rgb(16 24 40 / 0.1)", "$description": "Panels"},
    "lg":      {"$type": "shadow", "$value": "0 18px 36px -18px rgb(16 24 40 / 0.24), 0 8px 18px -10px rgb(16 24 40 / 0.16)", "$description": "Modals / hero"},
    "card":    {"$type": "shadow", "$value": "0 1px 0 rgb(26 23 18 / 0.06), 0 12px 32px -18px rgb(26 23 18 / 0.28)", "$description": "Design card"},
    "lift":    {"$type": "shadow", "$value": "0 2px 0 rgb(26 23 18 / 0.08), 0 28px 48px -24px rgb(26 23 18 / 0.38)", "$description": "Design lift on hover"},
    "brand":   {"$type": "shadow", "$value": "0 18px 44px -18px rgb(14 124 95 / 0.5)", "$description": "Brand glow"},
    "soft":    {"$type": "shadow", "$value": "0 12px 30px -20px rgb(16 24 40 / 0.18), 0 6px 16px -12px rgb(16 24 40 / 0.12)", "$description": "Soft panel"},
    "soft-inset": {"$type": "shadow", "$value": "inset 0 1px 0 rgb(255 255 255 / 0.7), inset 0 -1px 0 rgb(148 163 184 / 0.08)", "$description": "Soft inset"},
}

# ---------------------------------------------------------------- motion
motion = {
    "ease-out-expo": {"$type": "cubicBezier", "$value": [0.16, 1, 0.3, 1], "$description": "Primary easing for reveals/transitions"},
    "duration-fast": {"$type": "duration", "$value": "150ms"},
    "duration-base": {"$type": "duration", "$value": "300ms"},
    "marquee":       {"$type": "duration", "$value": "42s", "$description": "Ticker marquee duration"},
}

tokens = {
    TOKEN_PREFIX: {
        "color": color,
        "role": role,
        "typography": typography,
        "spacing": spacing,
        "radius": radius,
        "shadow": shadow,
        "motion": motion,
    }
}

OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "tokens")
OUT_DIR = os.path.abspath(OUT_DIR)
os.makedirs(OUT_DIR, exist_ok=True)

with open(os.path.join(OUT_DIR, "tokens.json"), "w") as f:
    json.dump(tokens, f, indent=2)
print("wrote tokens.json")

# ---------------------------------------------------------------- markdown
def md_color_block(title, d):
    lines = [f"### {title}", "", "| Token | Value |", "|---|---|"]
    for k, v in d.items():
        lines.append(f"| `{TOKEN_PREFIX}-{k}` | `{v['$value']}` |")
    lines.append("")
    return lines

md = []
md.append(f"# {TOKEN_PREFIX} Design Tokens\n")
md.append("Extracted from the Printy UI source (Tailwind v4 CSS-first `@theme` + `:root` vars, "
          "`design/tokens.css`, `design/base.css`, `brand.ts`). Named by **role**, never by raw hex.\n")
md.append("Import `tokens.json` into Figma as Variables (see README). Groups: "
          "`color`, `role` (role-scoped), `typography`, `spacing`, `radius`, `shadow`, `motion`.\n")

md.append("## color\n")
md += md_color_block("Neutral surfaces & ink", {
    k: color[k] for k in ["bg","bg-soft","bg-deep","surface","surface-2","surface-dark","ink","ink-light","ink-muted","ink-subtle","border","border-light","border-strong"]
})
md += md_color_block("Brand (primary green) scale", {
    k: color[k] for k in ["primary","primary-hover","primary-soft","primary-border","primary-50","primary-100","primary-200","primary-300","primary-400","primary-500","primary-600","primary-700","primary-800","primary-900","primary-950"]
})
md += md_color_block("Secondary (mirage blue) scale", {
    k: color[k] for k in ["secondary","secondary-hover","secondary-soft","secondary-dark","secondary-50","secondary-100","secondary-200","secondary-300","secondary-400","secondary-500","secondary-600","secondary-700","secondary-800","secondary-900","secondary-950"]
})
md += md_color_block("Brand orange & selection", {k: color[k] for k in ["brand-orange","selection"]})
md += md_color_block("Semantic status", {k: color[k] for k in ["success","success-soft","warning","warning-soft","danger","danger-soft","info","info-soft","overdue","done"]})
md += md_color_block("On-dark & calculator", {k: color[k] for k in ["text-on-dark","text-on-dark-muted","text-on-dark-soft","calculator-bg","calculator-surface","calculator-text","calculator-muted","calculator-border"]})
md += md_color_block("Utility & chrome", {k: color[k] for k in ["whatsapp","whatsapp-hover","print-ink","inkcraft","paper-design","ink-design","line","line-strong","brand-charcoal","brand-white"]})

md.append("## role (scoped by `data-role`)\n")
for rk, rv in role.items():
    md.append(f"### role / {rk}\n")
    md.append("| Token | Value |")
    md.append("|---|---|")
    for k, v in rv.items():
        md.append(f"| `{TOKEN_PREFIX}-role-{rk}-{k}` | `{v['$value']}` |")
    md.append("")

md.append("## typography\n")
md.append("### font-family\n")
md.append("| Token | Stack |")
md.append("|---|---|")
for k, v in typography["font-family"].items():
    md.append(f"| `{TOKEN_PREFIX}-font-{k}` | `{v['$value']}` |")
md.append("")
md.append("### font-size (with line-height)\n")
md.append("| Token | Size | Line-height |")
md.append("|---|---|---|")
for k in ["base","xs","sm","2xl","3xl","4xl","5xl","6xl","7xl"]:
    lh = typography["font-size-line-height"].get(k, {}).get("$value", "—")
    md.append(f"| `{TOKEN_PREFIX}-text-{k}` | `{typography['font-size'][k]['$value']}` | {lh} |")
md.append("")
md.append("### font-weight\n")
md.append("| Token | Weight |")
md.append("|---|---|")
for k, v in typography["font-weight"].items():
    md.append(f"| `{TOKEN_PREFIX}-weight-{k}` | {v['$value']} |")
md.append("")
md.append("### letter-spacing\n")
md.append("| Token | Value |")
md.append("|---|---|")
for k, v in typography["letter-spacing"].items():
    md.append(f"| `{TOKEN_PREFIX}-tracking-{k}` | `{v['$value']}` |")
md.append("")

md.append("## spacing\n")
md.append("| Token | Value |")
md.append("|---|---|")
for k, v in spacing.items():
    md.append(f"| `{TOKEN_PREFIX}-space-{k}` | `{v['$value']}` |")
md.append("")

md.append("## radius\n")
md.append("| Token | Value |")
md.append("|---|---|")
for k, v in radius.items():
    md.append(f"| `{TOKEN_PREFIX}-radius-{k}` | `{v['$value']}` |")
md.append("")

md.append("## shadow\n")
md.append("| Token | Value |")
md.append("|---|---|")
for k, v in shadow.items():
    md.append(f"| `{TOKEN_PREFIX}-shadow-{k}` | `{v['$value']}` |")
md.append("")

md.append("## motion\n")
md.append("| Token | Value |")
md.append("|---|---|")
for k, v in motion.items():
    md.append(f"| `{TOKEN_PREFIX}-motion-{k}` | `{v['$value']}` |")
md.append("")

with open(os.path.join(OUT_DIR, "tokens.md"), "w") as f:
    f.write("\n".join(md))
print("wrote tokens.md")
