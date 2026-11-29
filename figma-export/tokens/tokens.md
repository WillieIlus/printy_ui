# printy Design Tokens

Extracted from the Printy UI source (Tailwind v4 CSS-first `@theme` + `:root` vars, `design/tokens.css`, `design/base.css`, `brand.ts`). Named by **role**, never by raw hex.

Import `tokens.json` into Figma as Variables (see README). Groups: `color`, `role` (role-scoped), `typography`, `spacing`, `radius`, `shadow`, `motion`.

## color

### Neutral surfaces & ink

| Token | Value |
|---|---|
| `printy-bg` | `#F4F1EA` |
| `printy-bg-soft` | `#EFEAE0` |
| `printy-bg-deep` | `#F2EEE5` |
| `printy-surface` | `#FCFAF4` |
| `printy-surface-2` | `#EFEAE0` |
| `printy-surface-dark` | `#090D13` |
| `printy-ink` | `#1B1710` |
| `printy-ink-light` | `#39342B` |
| `printy-ink-muted` | `#514D43` |
| `printy-ink-subtle` | `#5F5A4F` |
| `printy-border` | `#DED8CB` |
| `printy-border-light` | `#E1DBCB` |
| `printy-border-strong` | `#C4BBAA` |

### Brand (primary green) scale

| Token | Value |
|---|---|
| `printy-primary` | `#0B7A52` |
| `printy-primary-hover` | `#096645` |
| `printy-primary-soft` | `#EAF6F0` |
| `printy-primary-border` | `#A8DBC4` |
| `printy-primary-50` | `#eaf6f0` |
| `printy-primary-100` | `#d3ede1` |
| `printy-primary-200` | `#a8dbc4` |
| `printy-primary-300` | `#75c2a3` |
| `printy-primary-400` | `#3fa67e` |
| `printy-primary-500` | `#0B7A52` |
| `printy-primary-600` | `#096648` |
| `printy-primary-700` | `#08513b` |
| `printy-primary-800` | `#073f2f` |
| `printy-primary-900` | `#052d22` |
| `printy-primary-950` | `#031b14` |

### Secondary (mirage blue) scale

| Token | Value |
|---|---|
| `printy-secondary` | `#4173B6` |
| `printy-secondary-hover` | `#305999` |
| `printy-secondary-soft` | `#E7EDF7` |
| `printy-secondary-dark` | `#090D13` |
| `printy-secondary-50` | `#f3f6fc` |
| `printy-secondary-100` | `#e7edf7` |
| `printy-secondary-200` | `#cad8ed` |
| `printy-secondary-300` | `#9bb7de` |
| `printy-secondary-400` | `#6591cb` |
| `printy-secondary-500` | `#4173b6` |
| `printy-secondary-600` | `#305999` |
| `printy-secondary-700` | `#28487c` |
| `printy-secondary-800` | `#243e68` |
| `printy-secondary-900` | `#233657` |
| `printy-secondary-950` | `#101828` |

### Brand orange & selection

| Token | Value |
|---|---|
| `printy-brand-orange` | `#E54725` |
| `printy-selection` | `#FF7A29` |

### Semantic status

| Token | Value |
|---|---|
| `printy-success` | `#2FBF71` |
| `printy-success-soft` | `#E9F9F0` |
| `printy-warning` | `#F5A623` |
| `printy-warning-soft` | `#FDF3E2` |
| `printy-danger` | `#FB4D6D` |
| `printy-danger-soft` | `#FEE7EB` |
| `printy-info` | `#49A8FF` |
| `printy-info-soft` | `#E8F3FF` |
| `printy-overdue` | `#FF6B4A` |
| `printy-done` | `#9BA3B4` |

### On-dark & calculator

| Token | Value |
|---|---|
| `printy-text-on-dark` | `#f8fafc` |
| `printy-text-on-dark-muted` | `#cbd5e1` |
| `printy-text-on-dark-soft` | `#94a3b8` |
| `printy-calculator-bg` | `#F2EEE5` |
| `printy-calculator-surface` | `#FCFAF4` |
| `printy-calculator-text` | `#1B1710` |
| `printy-calculator-muted` | `#57544B` |
| `printy-calculator-border` | `#D9D2C2` |

### Utility & chrome

| Token | Value |
|---|---|
| `printy-whatsapp` | `#25D366` |
| `printy-whatsapp-hover` | `#1ebe5c` |
| `printy-print-ink` | `#0B0C10` |
| `printy-inkcraft` | `#1B1710` |
| `printy-paper-design` | `#f6f2e7` |
| `printy-ink-design` | `#1a1712` |
| `printy-line` | `rgb(26 23 18 / 0.14)` |
| `printy-line-strong` | `rgb(26 23 18 / 0.32)` |
| `printy-brand-charcoal` | `#404043` |
| `printy-brand-white` | `#FFFFFF` |

## role (scoped by `data-role`)

### role / client

| Token | Value |
|---|---|
| `printy-role-client-brand` | `#e44725` |
| `printy-role-client-brand-deep` | `#a8301a` |
| `printy-role-client-brand-bright` | `#f06a4b` |
| `printy-role-client-mint` | `#fdece6` |
| `printy-role-client-mint-2` | `#f9dbd0` |

### role / partner

| Token | Value |
|---|---|
| `printy-role-partner-brand` | `#2867b2` |
| `printy-role-partner-brand-deep` | `#1c4a80` |
| `printy-role-partner-brand-bright` | `#4a86c8` |
| `printy-role-partner-mint` | `#e8f0fa` |
| `printy-role-partner-mint-2` | `#d6e4f4` |

### role / production

| Token | Value |
|---|---|
| `printy-role-production-brand` | `#0a8c60` |
| `printy-role-production-brand-deep` | `#076846` |
| `printy-role-production-brand-bright` | `#14a876` |
| `printy-role-production-mint` | `#e6f4ee` |
| `printy-role-production-mint-2` | `#d2ebde` |

## typography

### font-family

| Token | Stack |
|---|---|
| `printy-font-body` | `"AgletSansVF", "Aglet Sans VF", "Aglet Sans", "Montserrat", "Space Grotesk", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif` |
| `printy-font-heading` | `"AgletSansVF", "Aglet Sans VF", "Aglet Sans", "Montserrat", "Space Grotesk", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif` |
| `printy-font-accent` | `"AgletSansVF", "Aglet Sans VF", "Aglet Sans", "Montserrat", "Space Grotesk", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif` |
| `printy-font-display` | `"AgletSansVF", "Aglet Sans VF", "Aglet Sans", "Montserrat", "Space Grotesk", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif` |
| `printy-font-mono` | `"AgletSansVF", "Aglet Sans VF", "AgletSans Variable", ui-monospace, "IBM Plex Mono", monospace` |

### font-size (with line-height)

| Token | Size | Line-height |
|---|---|---|
| `printy-text-base` | `1rem` | 1.55 |
| `printy-text-xs` | `0.75rem` | — |
| `printy-text-sm` | `0.875rem` | — |
| `printy-text-2xl` | `1.625rem` | 1.3077 |
| `printy-text-3xl` | `1.9rem` | 1.2105 |
| `printy-text-4xl` | `2.3rem` | 1.1739 |
| `printy-text-5xl` | `3rem` | 1.0 |
| `printy-text-6xl` | `3.7rem` | 1.0 |
| `printy-text-7xl` | `4.55rem` | 1.0 |

### font-weight

| Token | Weight |
|---|---|
| `printy-weight-thin` | 200 |
| `printy-weight-light` | 300 |
| `printy-weight-regular` | 400 |
| `printy-weight-medium` | 500 |
| `printy-weight-semibold` | 600 |
| `printy-weight-bold` | 700 |
| `printy-weight-extrabold` | 800 |
| `printy-weight-black` | 900 |

### letter-spacing

| Token | Value |
|---|---|
| `printy-tracking-body` | `0.01em` |
| `printy-tracking-heading` | `-0.02em` |
| `printy-tracking-label` | `0.14em` |

## spacing

| Token | Value |
|---|---|
| `printy-space-1` | `0.25rem` |
| `printy-space-2` | `0.5rem` |
| `printy-space-3` | `0.75rem` |
| `printy-space-4` | `1rem` |
| `printy-space-5` | `1.25rem` |
| `printy-space-6` | `1.5rem` |
| `printy-space-8` | `2rem` |
| `printy-space-10` | `2.5rem` |

## radius

| Token | Value |
|---|---|
| `printy-radius-sm` | `0.5rem` |
| `printy-radius-md` | `0.75rem` |
| `printy-radius-lg` | `1rem` |
| `printy-radius-xl` | `1.25rem` |
| `printy-radius-control` | `0.75rem` |
| `printy-radius-panel` | `1rem` |
| `printy-radius-showcase` | `1.25rem` |

## shadow

| Token | Value |
|---|---|
| `printy-shadow-sm` | `0 1px 2px 0 rgb(16 24 40 / 0.05)` |
| `printy-shadow-md` | `0 8px 20px -12px rgb(16 24 40 / 0.14), 0 3px 8px -6px rgb(16 24 40 / 0.1)` |
| `printy-shadow-lg` | `0 18px 36px -18px rgb(16 24 40 / 0.24), 0 8px 18px -10px rgb(16 24 40 / 0.16)` |
| `printy-shadow-card` | `0 1px 0 rgb(26 23 18 / 0.06), 0 12px 32px -18px rgb(26 23 18 / 0.28)` |
| `printy-shadow-lift` | `0 2px 0 rgb(26 23 18 / 0.08), 0 28px 48px -24px rgb(26 23 18 / 0.38)` |
| `printy-shadow-brand` | `0 18px 44px -18px rgb(14 124 95 / 0.5)` |
| `printy-shadow-soft` | `0 12px 30px -20px rgb(16 24 40 / 0.18), 0 6px 16px -12px rgb(16 24 40 / 0.12)` |
| `printy-shadow-soft-inset` | `inset 0 1px 0 rgb(255 255 255 / 0.7), inset 0 -1px 0 rgb(148 163 184 / 0.08)` |

## motion

| Token | Value |
|---|---|
| `printy-motion-ease-out-expo` | `[0.16, 1, 0.3, 1]` |
| `printy-motion-duration-fast` | `150ms` |
| `printy-motion-duration-base` | `300ms` |
| `printy-motion-marquee` | `42s` |
