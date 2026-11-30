---
name: WhiteBank Lending
description: A calm, exact staff console for loan origination, where every figure and every decision has its place.
colors:
  ink: "#2d2d3d"
  ink-deep: "#1e1e29"
  paper: "#f5f5f9"
  surface: "#ffffff"
  mist: "#ececf2"
  hairline: "#dedee8"
  gold: "#a5631a"
  gold-ink: "#8f5514"
  gold-focus: "#a5631a"
  gold-focus-on-dark: "#d88728"
  gold-tint: "#f2d6a8"
  info: "#435289"
  info-soft: "#eef1f9"
  success: "#276b4d"
  success-soft: "#eaf6f0"
  warning: "#8f5514"
  warning-soft: "#fbf3e3"
  danger: "#b23138"
  danger-soft: "#fcecee"
typography:
  display:
    fontFamily: "Bricolage Grotesque, Manrope, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  headline:
    fontFamily: "Bricolage Grotesque, Manrope, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.3
  figure:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.015em"
    fontFeature: "tnum"
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, monospace"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.3
rounded:
  md: "10px"
  lg: "14px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
    height: "44px"
    padding: "0 16px"
  button-outline:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "44px"
    padding: "0 16px"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "44px"
    padding: "0 12px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "20px"
  nav-item:
    backgroundColor: "{colors.ink-deep}"
    textColor: "{colors.mist}"
    rounded: "{rounded.md}"
    height: "44px"
    padding: "0 12px"
  nav-item-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
  status-chip:
    backgroundColor: "{colors.info-soft}"
    textColor: "{colors.info}"
    rounded: "{rounded.full}"
    padding: "2px 10px"
---

# Design System: WhiteBank Lending

## Overview

**Creative North Star: "The Ledger Desk"**

A precise, orderly desk where every figure has its place and nothing is ornamental. The staff console is where money decisions are made and signed off, so the surface stays quiet and the numbers and statuses carry the weight. Layout, spacing and type do the work; colour is rationed. The gold accent appears where the eye should land (a link, the focus ring, the brand mark) and is otherwise absent.

The voice is calm, exact and plain-spoken: plain words for statuses, real figures set in tabular numerals, a short sentence for what happens next. Warmth comes from restraint and clarity, never from decoration. The product is an Operate surface (staff doing a task), so familiar patterns earn their place and expression lives in precise details.

**Key Characteristics:**
- Flat and bordered: white cards with a 1px hairline, no resting shadows.
- Money is data: tabular numerals, never decorative; the amount leads a case.
- Status is shown in words with a tone and a dot, so colour is never the only signal.
- A dark ink sidebar anchors navigation; the work area is a pale paper tone.
- Default theme, tenant-overridable: the WhiteBank variant (ink, slate and gold) built on the White Cloak base, with the name, logo and accent replaceable through tenant configuration. Theme values are read from tokens, never hard-coded in components.

## Colors

An ink-and-slate neutral base with one gold accent and four tinted status colours. Each status colour is a dark ink on a soft tint of the same hue, so text keeps its contrast.

### Primary
- **Ledger Ink** (#2d2d3d): primary buttons, headings, body text, the active navigation item. The colour of the desk itself.

### Secondary
- **Counting-House Gold** (#a5631a): the brand monogram and brand moments. Used on a small fraction of any screen; its rarity is the point.
- **Gold Ink** (#8f5514): gold as text on light surfaces (links, the warning status ink). It is the brand gold darkened to 5.55:1 on paper, because the brand gold itself is 4.39:1 and fails for text.
- **Focus Gold** (#a5631a, the Counting-House Gold): the keyboard focus ring on light surfaces (4.8:1 on a card, 4.4:1 on the page, 4.1:1 on a muted fill), always 2px with a 2px offset.
- **Focus Amber** (#d88728): the same ring inside the dark sidebar (5.8:1 on the sidebar, 4.8:1 on its active row), set by marking the surface `data-surface="dark"`. A new dark surface carries that attribute.
- **Gold Tint** (#f2d6a8): the text selection background.

### Neutral
- **Night Ink** (#1e1e29): the sidebar.
- **Paper** (#f5f5f9): the page background and input fill.
- **Surface White** (#ffffff): cards, tables, dialogs, the header bar.
- **Mist** (#ececf2): quiet fills, skeleton blocks, counts, secondary buttons on hover.
- **Hairline** (#dedee8): every border and divider.

### Status tones
- **Info** (#435289 on #eef1f9): Auto-approved, Offer accepted.
- **Success** (#276b4d on #eaf6f0): Booked, confirmations.
- **Warning** (#8f5514 on #fbf3e3): Referred, Pending booking approval.
- **Danger** (#b23138 on #fcecee): Declined, errors.

### Named Rules
**The One Gold Rule.** Gold marks a link, the brand mark, or a warning, and nothing else. It never fills a large area and never decorates. As text it is always Gold Ink.
**The Words-First Rule.** A status is its words plus a tone and a dot. Never colour alone.
**The Tint-Pair Rule.** A status colour is always the dark ink on its own soft tint; never the ink on white, never white on the ink.

## Typography

**Display Font:** Bricolage Grotesque (with Manrope, system-ui)
**Body Font:** Manrope (with system-ui)
**Label/Mono Font:** JetBrains Mono, used only for references, identifiers and measurement

**Character:** A characterful grotesque for headings paired with a clean, readable sans for work text. The mono face appears only where a value is an identifier (for example a case reference), never as a "technical" costume.

### Hierarchy
- **Display** (600, 1.5rem, 1.25): the page title (one h1 per page).
- **Headline** (600, 1.125rem, 1.3): card and section titles.
- **Title** (600, 1rem, 1.4): list-row names and dialog titles.
- **Body** (400, 0.875rem, 1.5): all working text; lines stay under about 70ch.
- **Label** (600, 0.75rem): form labels, table headers, small captions.
- **Figure** (600, 1.875rem, tabular numerals): the one headline amount on a case.
- **Mono** (400, 0.75rem, uppercase with slight tracking): case references.

### Named Rules
**The Tabular Rule.** Every amount, count and date that can sit in a column uses tabular numerals so figures line up.
**The One Figure Rule.** A screen has one large figure, the thing being decided; everything else is body size.

## Layout

A fixed 256px dark sidebar on desktop (lg, 1024px and up), with the header bar and content in the column beside it. Below lg the sidebar becomes a slide-in sheet opened from a 44px menu button, and the header carries the brand monogram, the signed-in name and Sign out. The header is 56px. Content padding is 16px on phones and 32px on desktop; data screens fill the work area up to 1600px and are then centred, because a list or queue is scanned, not read: a narrow cap with left alignment leaves a dead strip on one side, and no cap stretches a screen across an ultrawide monitor. The cap and the centring live in the shell, so no screen sets its own. A case uses two columns from xl (1280px) up (offer, consent and decision beside the history) with the loan and schedule full width above; below xl it is one column. A form page is a white card in a centred column of up to 1024px: fields in two columns from sm, the consents and the actions across the full width, and from xl a side panel that says what happens next, so the page never reads as one stray column on a wide screen. The page header and the content below it share one width, so a header action never floats away from the content it belongs to.

Spacing runs on a 4px base with 8, 16, 24 and 32 as the working steps: tight within a group, generous between groups, more space above a heading than below it. Every screen must work at 375px and 1280px with no horizontal page scroll; wide tables scroll inside their own container.

## Elevation & Depth

Flat by default. Depth comes from tonal layering (white cards on a paper page) and a 1px hairline border, not shadows. The only lifted element is the dialog, which uses a soft shadow over a dimmed overlay because it demands focus.

### Named Rules
**The Flat-By-Default Rule.** Nothing casts a shadow at rest. A shadow appears only on a dialog or sheet, or as a response to a state.

## Shapes

Gently rounded: 10px on controls, 14px on cards, fully round on status chips, counts and avatars. Borders are 1px hairlines. No decorative clipping or geometry; the rounded "W" monogram (32px in the shell, 40px on sign-in) is the only brand shape.

## Components

### Buttons
- **Shape:** 10px radius, 44px tall, 16px side padding.
- **Primary:** solid Ledger Ink with white text; one primary action per view.
- **Outline:** Paper fill with a hairline border (Sign out, Cancel).
- **Hover / Focus:** hover shifts the fill one step; focus shows a 2px Focus Gold ring (Focus Amber on the dark sidebar) with a 2px offset. Disabled drops to half opacity and does not respond.

### Status chips
- **Style:** pill, soft tint with dark ink of the same hue, a 6px leading dot, 14px medium text.
- **State:** the tone follows the status (see Status tones); an unknown status is neutral Mist.

### Cards / Containers
- **Corner Style:** 14px.
- **Background:** Surface White on the Paper page.
- **Shadow Strategy:** none (Flat-By-Default).
- **Border:** 1px Hairline.
- **Internal Padding:** 16px on phones, 20px from sm up.

### Inputs / Fields
- **Style:** 44px tall, Surface White fill (on a white card a Paper fill reads as disabled), 1px Hairline border, 10px radius. A select is drawn the same way with a 20px chevron at the right; its option list stays the browser's own.
- **Focus:** the Focus Gold ring.
- **Error / Disabled:** an invalid field takes a Danger border, with its message beside it in Danger ink; the message names the problem and the way out.

### Navigation
- **Style:** dark Night Ink sidebar; items 44px tall with a 16px icon and the label; the active item is filled Ledger Ink with white text; inactive items are Mist-toned text that lightens on hover. Under lg the same list opens in a sheet.

### Confirmation dialog
- **Style:** a centred card over a dimmed overlay. It states what will happen, repeats who, how much and how long in a Mist summary block, then Cancel and the confirming action. The confirming button is disabled while the request runs.

### Case reference
- **Style:** mono, uppercase, small and muted, written as "Ref" plus the first eight characters of the id. It identifies a case without competing with the name.

## Do's and Don'ts

### Do:
- **Do** lead a case with its amount (Figure) and its status chip, then the details in cards.
- **Do** show a status as words plus tone plus dot.
- **Do** repeat the facts being acted on (who, how much, how long) inside every confirmation.
- **Do** use tabular numerals for every amount, count and date.
- **Do** let lists, queues and tables fill the work area up to the shell's 1600px column, centred; keep only forms narrow. Never cap a screen at a narrow width or left-align it.
- **Do** put a page header and its content in the same width so their edges line up.
- **Do** keep every control at 44px and every screen working at 375px and 1280px.
- **Do** read colours, radii and fonts from the tokens so a tenant theme can override them.

### Don't:
- **Don't** use shadows on cards or tables at rest.
- **Don't** fill large areas with gold or use it for decoration.
- **Don't** convey a status or an error by colour alone.
- **Don't** hard-code a hex value, a font or a currency in a component; use the tokens and the tenant formatters.
- **Don't** copy the prototype's screens; take its behaviour as reference and design our own.
- **Don't** hide a simulated result: it always carries its "Simulated" label.
