---
name: "Astral — Autonomous Treasury Layer"
description: "An institutional, light-first programmable treasury design system and frontend implementation guide for Stellar and Soroban, built with React, Vite, Tailwind CSS, and shadcn/ui."
---

# Astral Design System

## 1. Product Overview

Astral is an autonomous, policy-driven treasury coordination protocol built on Stellar and Soroban. It brings treasury visibility, control, policy enforcement, and automation into one institutional workspace.

The interface is organized around five core capabilities:

- **Observatory** — treasury overview, activity, monitoring, and operational visibility.
- **Vault** — balances, assets, accounts, deposits, withdrawals, and treasury movements.
- **Policy** — programmable rules, permissions, spending limits, and approval conditions.
- **Automations** — scheduled or event-driven treasury operations and recurring workflows.
- **Consensus** — approvals, quorum, signer coordination, and execution status.

The product uses a **Centered Workspace Shell** with a compact horizontal navigation bar. There is no persistent sidebar. The application content sits in a centered, responsive main container (typically Tailwind `max-w-5xl`) with consistent horizontal padding. A compact top navigation provides access to the core capabilities, while each page header includes an always-available **Astral Intent Command Bar** and a context-appropriate primary action.

The interface should feel dependable, precise, calm, and operationally clear. It is an institutional financial workspace, not a consumer banking app or a speculative crypto dashboard.

### Core experience principles

1. **Clarity before decoration.** Show balances, policy conditions, transaction states, and next actions without visual noise.
2. **Trust through consistency.** Use stable layouts, predictable interaction patterns, and explicit status language.
3. **Make risk legible.** Distinguish pending, approved, rejected, failed, and executed states clearly.
4. **Progressive disclosure.** Keep the primary workspace concise and reveal technical details when they are useful.
5. **Intent to execution.** Natural-language requests should resolve into reviewable, structured configurations before an on-chain action is submitted.
6. **Technical precision.** Stellar addresses, Soroban contract identifiers, asset codes, and transaction references must remain readable and copyable.

---

## 2. Frontend Technology and Project Conventions

Astral is implemented as a **React + Vite** application using **Tailwind CSS** and **shadcn/ui**.

### Technology baseline

| Area | Convention |
|---|---|
| Application | React |
| Build tooling and dev server | Vite |
| Styling | Tailwind CSS |
| Component primitives | shadcn/ui |
| Accessible interaction primitives | Radix UI, as used by shadcn components |
| Icons | Lucide |
| Design tokens | CSS custom properties using OKLCH |
| Theme strategy | Light-first, with `.dark` theme variables |
| Font | Geist Variable from `@fontsource-variable/geist` |

Use the project's existing dependency versions and package manager. Do not introduce a second component library or a new styling system for individual features.

### Global stylesheet

The main stylesheet is `src/index.css` (or the equivalent existing global stylesheet). It is the source of truth for:

- Tailwind and shadcn stylesheet imports.
- The `dark` custom variant.
- Font family tokens.
- shadcn semantic color variables.
- Astral-specific semantic and transaction colors.
- Light and dark theme values.
- Chart and sidebar tokens.
- Shared radius and base element styles.

The expected import foundation is:

```css
@import "tailwindcss";
@import "tw-animate-css";
@import "shadcn/tailwind.css";

@import "@fontsource-variable/geist";

@custom-variant dark (&:is(.dark *));
```

**Font dependency rule:** Keep the existing Geist Variable dependency. Do not add Raleway, Commissioner, Geist Mono, Google Fonts imports, or other font packages unless the project explicitly changes its font strategy.

### Theme and component usage

- Use shadcn semantic classes such as `bg-background`, `text-foreground`, `bg-card`, `text-muted-foreground`, `border-border`, `bg-primary`, and `text-primary-foreground`.
- Prefer semantic tokens over hard-coded color utilities.
- Use the shadcn components already installed and customized in the project.
- Extend shadcn components through variants, composition, and local wrappers rather than duplicating their accessible behavior.
- Keep application-specific components in the project's established component directory and follow its existing import aliases.
- Use the `.dark` class on the document root or the project's established theme provider to activate dark mode.

Example:

```tsx
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function ExamplePanel() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Treasury overview</CardTitle>
      </CardHeader>
      <CardContent>
        <Button>View vault</Button>
      </CardContent>
    </Card>
  );
}
```

This is an implementation example, not a requirement to create a new component structure if the repository already uses a different one.

---

## 3. Brand Identity

Astral's visual identity is anchored in two colors:

- **Midnight Indigo** — institutional authority, primary actions, selected navigation, and core brand expression.
- **Cerulean Soroban** — protocol activity, on-chain execution, informational emphasis, and intent-to-policy previews.

The primary palette is supported by cool-tinted alabaster surfaces, white elevated panels, and restrained functional status colors.

### Brand color references

| Name | HEX | Role |
|---|---:|---|
| Midnight Indigo | `#1E1B4B` | Primary brand and actions |
| Deep Indigo | `#070235` | Deep brand tone |
| Cerulean Soroban | `#006398` | Secondary brand and protocol accent |
| Alabaster Canvas | `#F7F8FC` | Light application background |
| Pure White | `#FFFFFF` | Elevated cards and panels |

Use the brand colors deliberately. Cerulean is an accent, not a replacement for all primary actions. Status colors must communicate meaning rather than decoration.

---

## 4. Color System

### 4.1 Color format

The implementation uses **OKLCH CSS custom properties** for theme tokens. OKLCH provides a perceptually oriented representation and makes it easier to maintain coherent light and dark palettes.

- Use the exact token values from `src/index.css` as the implementation source of truth.
- Do not replace the OKLCH values with approximate HEX values in components.
- HEX values in this document are brand reference values for recognition and communication.
- Components should consume semantic variables, not define their own parallel palette.

### 4.2 Semantic token groups

The global stylesheet defines the standard shadcn tokens and Astral extensions.

| Token group | Purpose |
|---|---|
| `background`, `foreground` | Main application canvas and default text |
| `card`, `card-foreground` | Cards and elevated content |
| `popover`, `popover-foreground` | Menus, popovers, and floating surfaces |
| `primary`, `primary-foreground` | Main brand action and its readable text |
| `secondary`, `secondary-foreground` | Secondary action and brand accent |
| `muted`, `muted-foreground` | Quiet surfaces and supporting text |
| `accent`, `accent-foreground` | Hover, selected, and highlighted surfaces |
| `destructive` | Destructive actions and error emphasis |
| `border`, `input`, `ring` | Borders, form controls, and focus indicators |
| `success`, `warning`, `info`, `error` | Functional semantic statuses |
| `chart-1` to `chart-5` | Data visualization series |
| `sidebar-*` | Reserved shadcn compatibility tokens; the standard Astral shell does not use a persistent sidebar |
| `surface-*` | Tonal surface hierarchy |
| `type-*` | Transaction-type labels and backgrounds |

### 4.3 Astral brand and semantic colors

The following HEX values are the brand and semantic reference palette. The stylesheet expresses these as OKLCH values.

```yaml
brand:
  midnight-indigo: "#1E1B4B"
  deep-indigo: "#070235"
  cerulean-soroban: "#006398"
  canvas: "#F7F8FC"
  white: "#FFFFFF"

semantic:
  success: "#15803D"
  on-success: "#FFFFFF"
  success-container: "#DCFCE7"
  on-success-container: "#14532D"

  warning: "#B45309"
  on-warning: "#FFFFFF"
  warning-container: "#FEF3C7"
  on-warning-container: "#78350F"

  info: "#006398"
  on-info: "#FFFFFF"
  info-container: "#E7F2FF"
  on-info-container: "#003351"

  error: "#BA1A1A"
  on-error: "#FFFFFF"
  error-container: "#FFDAD6"
  on-error-container: "#93000A"

transaction:
  send-background: "#F3E8FF"
  send-foreground: "#7E22CE"
  receive-background: "#E7F2FF"
  receive-foreground: "#004B73"
```

### 4.4 Light theme

Astral is **light-first**. The default experience should use a cool alabaster canvas with white cards, clear borders, and dark readable text.

| Token | HEX reference |
|---|---:|
| `primary` | `#1E1B4B` |
| `on-primary` | `#FFFFFF` |
| `primary-container` | `#2D2A5B` |
| `secondary` | `#006398` |
| `on-secondary` | `#FFFFFF` |
| `secondary-container` | `#CCE5FF` |
| `background` / `surface` | `#F7F8FC` |
| `on-background` / `on-surface` | `#1C1B1F` |
| `surface-dim` | `#E5E1EC` |
| `surface-bright` | `#FFFFFF` |
| `surface-container-lowest` | `#FFFFFF` |
| `surface-container-low` | `#F3EFFA` |
| `surface-container` | `#EBE7F2` |
| `surface-container-high` | `#E5E1EC` |
| `surface-container-highest` | `#D8D4E0` |
| `surface-variant` | `#EBE7F2` |
| `on-surface-variant` | `#47464F` |
| `outline` | `#787680` |
| `outline-variant` | `#E2DFEA` |
| `inverse-surface` | `#1E1B4B` |
| `inverse-on-surface` | `#F3EFFA` |

### 4.5 Dark theme

Dark mode is a fully supported alternate theme, not a simple inversion. It uses a deep neutral canvas, layered charcoal-indigo surfaces, and brighter brand accents.

| Token | HEX reference |
|---|---:|
| `primary` | `#C4C1FB` |
| `on-primary` | `#181445` |
| `primary-container` | `#2D2A5B` |
| `secondary` | `#93CCFF` |
| `on-secondary` | `#001D31` |
| `secondary-container` | `#004B73` |
| `background` / `surface` | `#131316` |
| `on-background` / `on-surface` | `#E5E1E6` |
| `surface-dim` | `#0E0E11` |
| `surface-bright` | `#2A292D` |
| `surface-container-lowest` | `#0E0E11` |
| `surface-container-low` | `#1C1B1F` |
| `surface-container` | `#201F23` |
| `surface-container-high` | `#2A292D` |
| `surface-container-highest` | `#353438` |
| `surface-variant` | `#2A292D` |
| `on-surface-variant` | `#C8C5D0` |
| `outline` | `#928F9A` |
| `outline-variant` | `#353438` |
| `inverse-surface` | `#E5E1E6` |
| `inverse-on-surface` | `#1C1B1F` |

### 4.6 Semantic color rules

- **Success / Emerald:** completed, confirmed, healthy, or successfully executed.
- **Warning / Amber:** attention required, approaching a limit, delayed, or awaiting an action.
- **Error / Crimson:** failed, rejected, blocked, or destructive.
- **Info / Cerulean:** informational, protocol-related, or explanatory.
- **Violet transaction accent:** use for outgoing/send transaction classification.
- **Cerulean transaction accent:** use for incoming/receive transaction classification.

Never communicate a status through color alone. Pair color with a label, icon, or other accessible cue.

### 4.7 Charts

Use the chart tokens in order and consistently across the application:

- `chart-1`: Midnight Indigo / light-theme primary.
- `chart-2`: Cerulean Soroban.
- `chart-3`: Success / Emerald.
- `chart-4`: Warning / Amber.
- `chart-5`: Violet accent in light mode and the theme-defined contrasting series in dark mode.

Charts should prioritize legibility, clear labels, and meaningful comparisons. Avoid decorative gradients and unnecessary 3D effects.

---

## 5. Typography

### 5.1 Font family

The project uses **Geist Variable** for all typography. It is imported from the existing `@fontsource-variable/geist` package.

```css
--font-heading: "Geist Variable", sans-serif;
--font-sans: "Geist Variable", sans-serif;
--font-mono: "Geist Variable", monospace;
```

Do not add Raleway, Commissioner, or a separate Geist Mono dependency. Use Geist Variable throughout and create hierarchy through size, weight, line-height, and letter spacing.

### 5.2 Type scale

| Style | Size | Weight | Line height | Letter spacing | Usage |
|---|---:|---:|---:|---:|---|
| Display large | 36px | 700 | 44px | -0.75px | Major page titles and hero metrics |
| Display large mobile | 28px | 700 | 36px | -0.5px | Mobile page titles |
| Headline large | 24px | 700 | 32px | -0.3px | Page section titles |
| Headline medium | 18px | 700 | 26px | -0.2px | Card and subsection titles |
| Title medium | 15px | 600 | 22px | 0 | Table headings and component titles |
| Body medium | 14px | 400 | 20px | 0 | Default interface text |
| Body small | 13px | 400 | 18px | 0 | Supporting information |
| Label large | 13px | 600 | 18px | 0 | Form and field labels |
| Label small | 12px | 600 | 16px | 0.3px | Metadata and compact labels |
| Mono medium | 13px | 500 | 18px | 0 | Addresses, IDs, and tabular values |
| Mono small | 12px | 400 | 16px | 0 | Compact technical metadata |

### 5.3 Typography rules

- Use strong, compact headings with restrained letter spacing.
- Use 14px body text as the normal baseline for dense application interfaces.
- Use `font-variant-numeric: tabular-nums` or Tailwind's `tabular-nums` for balances, rates, amounts, and aligned numeric columns.
- Use a monospace treatment for Stellar public keys (`G...`), Soroban contract IDs (`C...`), transaction hashes, and other machine-readable identifiers.
- Do not use monospace for entire tables or paragraphs; reserve it for technical values.
- Keep labels concise and avoid unnecessary uppercase text.

---

## 6. Layout and Workspace Shell

### 6.1 Desktop shell

At desktop widths (`1280px+`), use a persistent **Sidebar + Main Workspace** layout.

- **Left sidebar (`w-64`, approximately 256px):** persistent navigation for the five Astral capabilities.
- **Top utility bar (`h-16`, approximately 64px):** current page context, intent command bar, and relevant global actions.
- **Main canvas:** flexible content area with a cool alabaster background and generous spacing.
- **Vault selector:** located near the top of the sidebar.
- **Connected signer / account status:** located near the bottom of the sidebar.
- **Intent command bar:** available from the top utility area and clearly discoverable.

The command bar placeholder is:

> Describe a policy, transfer, or stream...

The intent bar should communicate that the user is expressing an intent, not directly authorizing an irreversible transaction. Provide a review and confirmation step before submitting on-chain actions.

### 6.2 Navigation

Use the following capability order unless the product's information architecture requires a justified change:

1. Observatory
2. Vault
3. Policy
4. Automations
5. Consensus

Navigation should make the active capability obvious through a tonal background, text contrast, and a clear active indicator. Avoid relying only on an icon or color.

### 6.3 Responsive behavior

- **Desktop:** persistent sidebar and full utility bar.
- **Tablet:** compact or collapsible sidebar; preserve access to vault selection and global intent.
- **Mobile:** use a compact navigation pattern, stack data panels, and keep critical actions reachable without horizontal scrolling.
- Tables may scroll horizontally when necessary, but essential values and row actions should remain discoverable.
- Dialogs and command surfaces must fit within the viewport and remain keyboard accessible.

### 6.4 Spacing scale

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
  page-margin: 32px
```

Use 16px–24px gaps between major desktop content groups, with 20px–24px card padding where the content warrants it. Keep table rows and page headers compact. Maintain consistent internal card padding and avoid overly dense groupings.

---

## 7. Surfaces, Borders, and Elevation

Astral uses **crisp hairline borders and soft ambient shadows**. Depth should be subtle and functional.

- **Canvas:** `#F7F8FC` in the light theme.
- **Elevated cards and tables:** white surfaces with a 1px outline-variant border.
- **Nested detail rows and intent previews:** use a softly tinted surface such as the low surface container.
- **Popovers and dialogs:** use the theme's popover or card tokens with clear separation from the canvas.
- **Dark theme:** use layered dark surfaces rather than shadows as the only indication of depth.

Avoid heavy drop shadows, glassmorphism, excessive blur, and decorative gradients. Borders and surface contrast should do most of the work.

---

## 8. Shapes and Radius

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px
```

Guidance:

- Cards and tables: 12px.
- Buttons and inputs: 8px.
- Compact status badges: 6px.
- Numeric or presence indicators: fully rounded when appropriate.
- Dialogs and larger grouped surfaces: 12px–16px depending on scale.

The global `--radius` token is the source for shadcn radius utilities. Component radius values should remain consistent with that token system.

---

## 9. Components and shadcn/ui Standards

Astral uses shadcn/ui as its component foundation. Components should inherit the design tokens from the global stylesheet and retain accessible keyboard and screen-reader behavior.

### 9.1 Component principles

- Prefer the project's shadcn components for buttons, inputs, selects, dialogs, dropdowns, tabs, tables, tooltips, sheets, and alerts.
- Use semantic variants (`default`, `secondary`, `outline`, `ghost`, `destructive`) consistently.
- Avoid one-off hard-coded colors in component classes.
- Provide visible keyboard focus using the shared ring token.
- Use clear disabled, loading, selected, invalid, and destructive states.
- Use icon-only controls only when the icon meaning is familiar; provide an accessible label or tooltip.
- Do not use color as the sole indicator of selection or transaction state.

### 9.2 Core component inventory

| Component | Astral usage |
|---|---|
| Button | Primary actions, secondary actions, icon actions, and destructive actions |
| Badge | Status, numeric counts, and compact metadata |
| Card | KPI panels, vault summaries, policy previews, and content groups |
| Input | Search, text entry, and configuration fields |
| Select / Combobox | Vault, asset, network, and signer selection |
| Tabs | Switching between related views within a capability |
| Table | Assets, transactions, policies, signers, and automation runs |
| Dialog | Confirmation and focused workflows |
| Sheet | Mobile navigation and contextual detail panels |
| Dropdown Menu | Row actions and contextual menus |
| Tooltip | Supplemental explanations for icons and technical terms |
| Alert | Important warnings, errors, and protocol messages |
| Skeleton | Loading states that preserve layout |
| Command | Command palette and intent-oriented discovery |

### 9.3 Buttons

- Primary buttons use Midnight Indigo in light mode and the theme's primary token in dark mode.
- Secondary actions use the secondary or outline variants.
- Destructive actions must use the destructive variant and should be clearly labeled.
- Loading actions should communicate progress and prevent accidental duplicate submission.
- High-impact treasury actions should use explicit verbs such as **Approve**, **Execute**, **Reject**, or **Revoke**.

### 9.4 Badges and statuses

Use concise labels such as:

- Active
- Pending
- Approved
- Rejected
- Executed
- Failed
- Paused
- Requires attention

Badges should be compact and consistent. Numeric badges and presence indicators may use a full pill shape.

### 9.5 Cards

Cards group related information and should have a clear heading, optional supporting description, and a focused content area. Use card actions only when the whole card is genuinely interactive; otherwise make the action explicit within the card.

### 9.6 Tables

Tables are a primary interface pattern in Astral.

- Use clear column headings and consistent row heights.
- Right-align numeric values.
- Apply `tabular-nums` to financial values.
- Keep asset symbols and amounts easy to scan.
- Use muted text for secondary metadata, not for critical transaction state.
- Provide empty, loading, error, and populated states.
- Use row selection only when a bulk action is available.
- Keep row actions discoverable and avoid overcrowding the final column.

### 9.7 Forms

- Always show labels for important inputs.
- Use helper text for constraints, network details, and policy implications.
- Show validation close to the affected field.
- Distinguish a field error from a transaction or protocol error.
- Explain irreversible or high-impact actions before confirmation.

---

## 10. Treasury-Specific Patterns

### 10.1 Balances and financial values

- Use tabular numerals for balances, amounts, percentages, and rates.
- Keep currency or asset codes visible.
- Avoid ambiguous number abbreviations for critical balances.
- Distinguish available, locked, pending, and total balances.
- Use consistent decimal precision within a table or comparison.

### 10.2 Stellar and Soroban identifiers

- Display Stellar public keys with a clean abbreviated form, for example `GCKF...9A2B`.
- Display Soroban contract identifiers with a clear abbreviated form, for example `C...`.
- Use a monospace font treatment.
- Provide a copy action and a clear confirmation when copied.
- Preserve the full identifier in accessible text, details, or the copy operation.

### 10.3 Transaction types

Use the transaction type tokens for clear classification:

- **Send:** violet background and violet text.
- **Receive:** pale cerulean background and deep cerulean text.

Pair the color treatment with an explicit Send or Receive label.

### 10.4 Policy and intent previews

Natural-language intent must be converted into a structured, inspectable preview. A preview should make the following clear where applicable:

- Requested operation.
- Source and destination.
- Asset and amount.
- Schedule or recurrence.
- Policy conditions and limits.
- Required approvals or quorum.
- Estimated or known execution implications.
- What will happen after confirmation.

Do not imply that an intent has been executed merely because it has been parsed or previewed.

### 10.5 Consensus and approvals

Show the approval state, required quorum, current approvals, and remaining actions clearly. Distinguish a user's own pending action from the overall transaction state.

---

## 11. Motion and Micro-interactions

Motion is immediate and functional. Use it to communicate state changes, not to decorate the interface.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

Use motion for:

- Hover and pressed states.
- Navigation selection.
- Tab changes.
- Expanding and collapsing table details.
- Dialog and sheet entry/exit.
- Loading and progress feedback.

Respect reduced-motion preferences. Avoid long transitions, spring-heavy effects, and animation that delays access to critical information.

---

## 12. Accessibility

Astral must remain usable across keyboard, pointer, and assistive-technology interactions.

- Preserve semantic HTML and accessible names.
- Maintain visible focus indicators.
- Ensure text and controls have sufficient contrast in both themes.
- Do not rely on color alone for statuses, errors, or selected states.
- Associate form labels, descriptions, and validation messages with their controls.
- Make dialogs, menus, and command surfaces keyboard accessible.
- Respect reduced-motion preferences.
- Keep touch targets comfortable on smaller screens.
- Announce asynchronous results and important status changes appropriately.

---

## 13. Voice and Content Strategy

### Tone

Direct, verifiable, calm, and precise. Write like an institutional treasury protocol.

### Terminology

Use product terminology consistently:

`Observatory`, `Vault`, `Policy`, `Automations`, `Consensus`, `Intent`, `Quorum`, `Soroban`, `USDC`, `XLM`, `EURC`.

### Writing rules

- Prefer short, action-oriented labels.
- Use explicit status language.
- Avoid hype, slang, and vague crypto terminology.
- Explain protocol-specific concepts when users need the context to make a decision.
- Use precise language for transaction states: drafted, pending approval, approved, submitted, confirmed, executed, failed, or rejected.
- Do not describe a transaction as complete until the relevant confirmation state is known.

### Numbers and addresses

- Format currency and token amounts with tabular numerals.
- Keep asset codes visible.
- Abbreviate Stellar keys cleanly in the interface while preserving full values for copy and detail views.

---

## 14. Visual Direction from Current Stitch Screens

The current Stitch references for **Consensus**, **Vault / Automations**, and **Analytics** are the visual baseline for page composition. They share one shell and should feel like screens from the same application.

### 14.1 Shared page composition

- Use a pale cool-gray/alabaster page background.
- Place the compact rounded navigation bar near the top, centered horizontally.
- Keep the page content centered in a `max-w-5xl` container; use `w-full` and responsive side padding.
- Place the page title and subtitle at the upper left of the content area.
- Place the intent command bar and page-specific primary action on the upper right at desktop widths.
- Keep the content density purposeful: clear separation between page header, tabs, summary cards, charts, and data tables.
- Do not add a left sidebar. Do not align the content to the far left or stretch tables across the entire viewport on large screens.

Suggested shell:

```tsx
<div className="min-h-screen bg-background">
  <header className="px-4 pt-4 sm:px-6">
    <div className="mx-auto flex w-full max-w-5xl justify-center">
      {/* Compact horizontal navigation */}
    </div>
  </header>

  <main className="mx-auto w-full max-w-5xl px-4 pb-10 pt-6 sm:px-6 lg:px-8">
    {/* Page header and page content */}
  </main>
</div>
```

### 14.2 Top navigation

The navigation is a compact white, pill-shaped surface with a fine border and subtle shadow. It contains:

- Astral icon and wordmark.
- Short capability links such as Vault, Consensus, and Analytics.
- A small pending-count badge where relevant.
- A right-side organization / vault identity pill with a green connection indicator and abbreviated account identifier.

Keep the navigation visually light and compact. The selected page is indicated by a Midnight Indigo rounded pill. Inactive items remain plain text. Avoid a tall navbar, large logo lockup, or sidebar-like navigation treatment.

### 14.3 Page headers and intent command

The page header uses a simple title and short subtitle rather than a large hero section.

- Title: approximately 20px–24px, semibold or bold.
- Subtitle: approximately 12px–13px, muted.
- Intent command: compact outlined input-like control with a small command/spark icon, placeholder text, and keyboard shortcut hint.
- Primary action: compact Midnight Indigo button with a leading plus icon, for example **New Proposal** or **New Automation**.

The intent command and primary action should sit on the same horizontal row as the page title block on wide screens, and wrap cleanly on smaller screens.

### 14.4 Tables and operational lists

The Consensus and Automations references establish the default operational table style:

- White table surface with a thin outline-variant border and approximately 10px–12px corner radius.
- Header row with a very pale lavender/neutral tint.
- Small uppercase or compact semibold column labels with restrained tracking.
- Compact row height, subtle horizontal dividers, and clear alignment.
- Primary row label in dark foreground; secondary metadata below in muted text.
- Numeric values and token amounts use tabular numerals and consistent alignment.
- Statuses use small tinted badges with concise labels.
- Actions are placed at the far right and use compact buttons or icon buttons.
- Expandable rows reveal details in a softly tinted inset panel rather than navigating away.

For proposal rows, show identifiers, transaction type, amount, created/expiry times, quorum status, and actions. Expanded proposal details may show source vault, recipient, policy check, signer approvals, and Soroban contract reference.

For automation rows, show the automation name and supporting metadata, type, trigger/cadence, next release, amount, status, and a concise action affordance. Use secondary tabs for categories such as recurring payments, milestone releases, and conditional rules.

### 14.5 Dashboard and analytics patterns

The Analytics reference establishes a clear hierarchy:

1. A row of compact KPI cards.
2. A chart and allocation panel arranged as a two-column grid on desktop.
3. A full-width recent activity table below.

KPI cards should use a white surface, thin border, subtle shadow, compact uppercase label, prominent value, and a small muted comparison or explanatory line. Highlight positive or healthy values with the success token, not with decorative color.

Charts should be simple and legible. Use grouped bars for inflow/outflow comparisons, a restrained legend, minimal grid lines, and clear month labels. Vault allocations may use horizontal progress bars with category labels, amounts, and percentages. Keep chart panels aligned in height when placed side by side.

### 14.6 Tabs, badges, and actions

- Use compact tabs with a clear active state. The selected tab uses Midnight Indigo with white text; inactive tabs use white or transparent surfaces with subtle borders.
- Use semantic tinted badges for statuses such as `Active`, `Scheduled`, `Armed`, `Quorum (2/3)`, `Ready (3/3)`, `Verified`, and `Settled`.
- Use green for approval/success, amber for pending or scheduled states, cerulean for execution/information, and red for reject/cancel/destructive actions.
- Keep action buttons compact and text-labeled for high-impact actions such as Approve, Reject, Execute, and Cancel.
- Use icon-only actions for secondary row operations only when the icon is recognizable and has an accessible label.

### 14.7 Visual restraint

The Stitch screens use a restrained, low-contrast institutional style. Preserve that character:

- Avoid oversized headings and oversized empty hero panels.
- Avoid strong gradients, glass effects, thick borders, and deep shadows.
- Avoid excessive color in table rows or chart backgrounds.
- Use whitespace to group content, not to make the interface feel sparse.
- Prefer fine borders, subtle tinted surfaces, and precise alignment.

---

## 15. Implementation Rules for Contributors

1. Treat `src/index.css` as the source of truth for colors, typography, radii, and theme tokens.
2. Use the semantic shadcn/Tailwind tokens before reaching for arbitrary color values.
3. Keep all font usage on Geist Variable; do not add font dependencies without an explicit design-system change.
4. Support both light and dark themes when building or modifying shared components.
5. Prefer existing shadcn components and established project patterns.
6. Keep treasury states explicit and accessible.
7. Use tabular numerals for financial and quantitative information.
8. Use monospace styling for Stellar/Soroban identifiers and technical references.
9. Build responsive layouts from the workspace shell down to individual panels and tables.
10. Avoid introducing visual patterns that conflict with Astral's institutional, light-first identity.

When a design decision is not specified here, favor the simplest accessible solution that is consistent with the existing shadcn component system and the visual principles above.

---

## 16. Design-System Source of Truth

| Concern | Source |
|---|---|
| Global colors and OKLCH values | `src/index.css` |
| Light and dark themes | `:root` and `.dark` in `src/index.css` |
| Tailwind theme mappings | `@theme inline` in `src/index.css` |
| Font dependency | `@fontsource-variable/geist` |
| UI primitives | Existing shadcn/ui components in the project |
| Product navigation and workspace | Astral application shell |
| Component-specific behavior | React component implementation |

This document describes the intended product experience and design conventions. The actual CSS custom-property values in the project's global stylesheet take precedence if a reference value in this document becomes outdated.
