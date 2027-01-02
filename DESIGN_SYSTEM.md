# DESIGN_SYSTEM.md

The single source of truth for all visual design in the Infinite Automation Dashboard. Every component, page, and phase must follow this file.

Do NOT deviate from these tokens. If a screen calls for something not covered here, ask before inventing new tokens.

The overall feel to aim for: **premium, airy, modern SaaS**. Think Linear or a polished CRM. Solid white cards with hairline borders on a plain light grey page, near-black text, one strong blue used sparingly, generous radius, calm typography.

---

## Typography

**Font family:** DM Sans, loaded via `next/font/google` (`app/layout.tsx`, CSS variable `--font-sans`). Used for everything in the app: headings, body, labels, buttons, nav, numbers, chart axes, toasts and the vendor PO PDF. The quotation PDF uses Inter Tight (see PDF).

**Weights loaded:** 400, 500 and 600 only.
- 400: body text, labels, table cells.
- 500: page and card titles (set globally on `h1`-`h3`), buttons, active nav and tabs, numbers in `<Num>` / `<Price>`.
- 600: the one key total on a screen (e.g. "Won this month"). Don't use it for ordinary headings.
- Never `font-bold` or `font-light`: they aren't loaded.

Fallback stack: `DM Sans, system-ui, sans-serif`.

### Numbers
Keep wrapping KPI values, currency, table numeric cells and badge counts in `<Num>` / `<Price>`. DM Sans has no tabular figures, so digits don't stack exactly; right-align money columns.

### Typographic scale (Tailwind)
| Use | Size | Notes |
|---|---|---|
| Page title | `text-3xl` | 500, tight letter-spacing |
| KPI value / large number | `text-3xl`–`text-4xl` | `<Num>` (tabular) |
| Section title (inside cards) | `text-lg` | |
| Card title | `text-base` | |
| Body | `text-sm` | |
| Small / meta / footnote | `text-xs` | `text-text-muted` |
| Table header | `text-xs uppercase tracking-wider` | |
| Table numeric cell | `text-sm` | `<Num>` (tabular) |
| Nav item | `text-sm` | |
| Chart axis label | 12px | `AXIS_TEXT` / `AXIS_NUM` in `components/dashboard/chartBits.tsx` |

---

## Color tokens

### Brand: one blue
The brand colour is the **logo blue `#1C5FCC`**, flat. There is no gradient. Use it for the primary button, active nav item, links, focus ring, selected states and the main chart series, and leave the rest neutral.

- `brand.blue` = **#1C5FCC** (white text on it is 5.9:1)
- `brand.dark` = **#174FAB** (hover on solid blue)
- `brand.tint` = **#EAF1FC** (icon tiles, active nav, selected rows)

### Neutral scale
| Token | Hex | Use |
|---|---|---|
| `surface.page` | `#F3F4F6` | Page background, neutral count pills |
| `surface` | `#FFFFFF` | Cards, modals, table rows, kanban cards |
| `surface.warn` | `#FFF8EB` | Cards that need attention (e.g. dashboard Follow-ups) |
| `surface.alt` | `#F7F8FA` | Table header row, kanban column background, subtle hover fills, secondary surfaces |
| `border` | `#E5E7EB` | Cards, inputs, table dividers |
| `border.strong` | `#D1D5DB` | Input focus border (when not brand-colored) |
| `text.primary` | `#16181D` | Headings, body copy |
| `text.secondary` | `#5C626B` | Subtitles, secondary content, inactive nav |
| `text.muted` | `#6B7280` | Placeholders, footnotes, table headers |

### Semantic colors
| Token | Hex | Use |
|---|---|---|
| `success` | `#10B981` | Won stage, Active status, positive delta, Accepted quote |
| `warning` | `#F59E0B` | Missing price, Qualified stage |
| `danger` | `#EF4444` | Lost stage, delete buttons, negative delta, Rejected quote |
| `info` | `#3B82F6` | New stage, Sent quote status |
| `purple` | `#8B5CF6` | Quoted stage, Super Admin role |

**Status colours as text** are darker than the fills so small text stays readable: `text-success` / `text-warning` / `text-danger` / `text-info` / `text-purple` are overridden in `tailwind.config.js` (`textColor`). For a colour that comes from data, use `pillStyle(hex)` or `inkFor(hex)` from `lib/utils/color.ts`; never put the raw hex on text.

### Role colors (Phase 7)
| Role | Color |
|---|---|
| Super Admin | `#8B5CF6` (purple) |
| Admin | `#1C5FCC` (brand blue) |
| Purchase | `#64748B` (slate) |

### Chart palette
Use this exact order for chart series:
1. `#1C5FCC` (brand blue)
2. `#10B981` (green)
3. `#8B5CF6` (purple)
4. `#F59E0B` (amber)
5. `#EF4444` (red)
6. `#64748B` (slate)

---

## Shadows

Borders separate cards from the page; shadows are light and neutral. Tokens live in `tailwind.config.js` → `boxShadow`: `card`, `cardHover`, `modal`, `dropdown`, `iconBtn`, `btn`, `drag`. Never use Tailwind's `shadow-lg` / `shadow-xl` presets or coloured shadows.

---

## Surfaces

Defined in `app/globals.css`. The `.glass*` names come from the earlier frosted theme; they are now solid, with no blur or transparency.

- `.glass`: page cards, stat cards, table and board wrappers. White, 1px `#E5E7EB` border. Pair with `rounded-3xl`.
- `.glass-pop`: floating overlays that are not modals (UserMenu, NotificationPanel, SearchPanel, popovers, chart tooltips, toasts).
- `.glass-tile`: white cards inside a lane or card (kanban cards).
- `.glass-lane`: grey kanban lane.
- `.glass-control`: inputs, selects, secondary and icon buttons.
- `.lift`: hover feedback for clickable cards (firmer border, soft shadow, no movement).
- `.seg` + `.seg-item` (`.is-active`): every segmented switch. Grey track, white active pill. Don't hand-build tab pills.
- `.chip` (`.is-active`): loose filter chips; the active chip is solid blue.
- Tables inside `.glass` get the header strip, dividers and row hover automatically.
- Keyboard focus: every button, link and input shows the same blue ring on `:focus-visible`.
- `<ScrollArea>` (`components/ui/ScrollArea.tsx`): wrap any wide table or board in it. It fades the edge that has more content; add `arrows` on boards.
- A quiet box inside a white card uses `bg-surface-alt`, never translucent white.

**Toasts:** sonner `<Toaster richColors>` in `app/layout.tsx`, with solid light tints. Every mutation shows a success or error toast; optimistic updates (kanban moves, deletes) revert and toast on failure.

**Skeletons:** never show plain "Loading…" text. Use `Skeleton`, `SkeletonTableRows` or `SkeletonList` from `components/ui/Skeleton.tsx`, or a page skeleton.

---

## Layout

- **Page background:** plain `#F3F4F6`.
- **Sidebar:** fixed white panel on the left at `lg` and up; content is offset with `lg:pl-[272px]`. See Component specs.
- **Header:** floats top-right on desktop, level with the page title (no extra row); a white bar with hamburger on mobile.
- **Content padding (side gaps are always equal):** `px-4` (16px) on phones, `sm:px-6` (24px) on tablets, and on desktop the content starts at the sidebar's right edge (`lg:pl-[260px]` expanded / `lg:pl-[88px]` collapsed) then pads `lg:px-6` — 24px from the sidebar and 24px from the window edge. The header uses the exact same offsets so its right edge lines up with the cards. Pages must not add their own horizontal padding on their outer wrapper. Content is capped at `max-w-[1860px] mx-auto`.
- **Grid gap:** `gap-4` (16px) between cards, `gap-3` (12px) for tight rows, `gap-6` (24px) between major sections.

### Border radius
- Cards, modals, kanban cards: **`rounded-2xl`** (16px) — premium feel.
- Bigger feature containers (e.g., the whole Kanban board wrapper, dashboard hero card if any): `rounded-[20px]`.
- Buttons (rectangular): `rounded-lg` (8px). Buttons in nav / pill-style: `rounded-full`.
- Inputs, selects: `rounded-lg` (8px). Search-style inputs in top nav: `rounded-full`.
- Badges, pills, small chips: `rounded-md` (6px). Role badges and status badges: `rounded-full` for extra premium look.
- IconTiles: `rounded-xl` (12px).
- Avatars, circular icon buttons: `rounded-full`.
- Logo mark: `rounded-xl` (12px).

### Borders (used sparingly)
- Cards: 1px `#E5E7EB`. Dropdowns too; modals have none.
- Inputs, selects: 1px border in `#E5E7EB`; on focus, transition to `#1C5FCC`.
- Table dividers (row-to-row): 1px `#E5E7EB` — kept because tables need row separation.
- Circular icon buttons: 1px `#E5E7EB` — very subtle to define the shape on white background.
- Modals: no border (shadow is enough).

---

## Component specs

### Sidebar + header (`components/layout/Sidebar.tsx`, `TopNav.tsx`)
- **Sidebar (lg+):** `fixed left-3 top-3 bottom-3 w-[248px] rounded-[28px] bg-white border border-border`.
  - Top: logo in a 40px white `rounded-xl` tile, "Infinite" / "Automation workspace" (`text-text-muted`).
  - Nav grouped under `text-[11px] uppercase tracking-[0.12em] text-text-muted` labels: **Workspace** (Dashboard, CRM, Customers, Quote), **Catalogue** (Master File, Procurement), **Admin** (Users, Audit Log — gated by `can()`).
  - Item: `h-10 px-3 rounded-xl text-sm`, 18px icon + label + optional count pill. Inactive `text-text-secondary hover:bg-surface-page`; active `bg-brand-tint text-brand-blue font-medium`.
  - Footer: "New quote" card (solid blue, `rounded-2xl`) linking to `/quote?new=1`, then the signed-in user card linking to `/profile`.
  - **Collapse:** a toggle next to the logo shrinks the sidebar to a 76px icon rail (group labels become thin dividers, counts become an amber dot, labels move to tooltips). State lives in `useSidebarStore` (persisted to localStorage); content offset switches between `lg:pl-[260px]` and `lg:pl-[88px]` (the sidebar's right edge).
- **Header:** on desktop it takes no row of its own — the action strip (date pill in `glass`, Search, Bell, blue avatar → UserMenu) floats top-right, level with the page title, so page content starts right at the top (`lg:pt-5`). Page title rows therefore must not put buttons on the right; put page actions below the subtitle or in the card toolbar. On mobile it is a white bar with hamburger + logo; the hamburger opens the same nav (`NavLinks`) in a white panel.

### UserMenu (dropdown from top-right avatar)
- Positioned absolute below the avatar, `mt-2 right-0`, width 260px, `rounded-2xl bg-white shadow-dropdown p-2 z-50`.
- Top block (padding 3, border-b `#E5E7EB`, `pb-3 mb-2`):
  - Small row: 40px avatar + name (`text-sm` weight 400) and email (`text-xs text-muted`) on the right of it.
  - Below: RoleBadge showing the user's role.
- Menu items (`px-3 py-2 rounded-lg text-sm text-primary hover:bg-surface-alt flex items-center gap-2`):
  - "Profile" (User icon) — placeholder in Phase 1, wire up in Phase 6
  - "Settings" (Settings icon) — placeholder
  - Divider (`my-2 border-t border-[#E5E7EB]`)
  - "Sign out" (LogOut icon, text `text-danger`) — placeholder in Phase 1, real logout in Phase 6

### Circular icon button
- 40x40 `rounded-full`, `bg-white`, `border border-border`, `shadow-iconBtn`.
- Icon centered, 18px, `text-secondary`.
- Hover: background `#F7F8FA`, icon `text-primary`.
- Active/pressed: background `brand.tint`, icon `#1C5FCC`.
- Notification indicator dot: 8x8 rounded-full solid brand-blue, absolute top-1 right-1, with 1px white ring.

### Buttons (rectangular)
- **Primary:** solid `bg-brand-blue`, white text, `rounded-lg`, `px-4 py-2`, `text-sm`, weight 500. Hover: `bg-brand-dark`. Optional lucide icon on the left (16px).
- **Secondary:** white background, `border border-border`, text `text-primary`. Hover: background `#F7F8FA`.
- **Danger:** solid `#EF4444`, white text.
- **Ghost:** transparent, text `text-secondary`. Hover background `#F7F8FA`.
- **Sizes:** sm (`px-3 py-1.5 text-xs`), md (`px-4 py-2 text-sm`), lg (`px-5 py-2.5 text-sm`).
- **Disabled:** opacity 50%, `cursor-not-allowed`.
- **Rounded variant:** for pill-shaped CTAs (e.g., inside cards), use `rounded-full` instead of `rounded-lg`.

### Inputs / Selects
- White background, `border border-border`, `rounded-lg`, `py-2.5 px-3`, `text-sm`.
- On focus: border color `#1C5FCC`, no ring.
- Placeholder: `text-muted`.
- Leading icon: absolute lucide icon at 16px in `text-muted`, input gets `pl-9`.
- Search input in top nav uses `rounded-full` and slightly larger padding.
- **Never use a native `<select>`** — the browser draws its own OS menu that ignores the design system. Use `<Select>` from `components/ui/Select.tsx` everywhere (pages, modals, panels). It takes the same `<option value>` children and `onChange={(e) => …e.target.value}` handler as a native select, plus optional `label`, `disabled`, `title`, `className` (styles the trigger; defaults to the standard control).
  - Trigger: the control styles above + a `ChevronDown` that rotates when open; width stays fixed at the longest option, like a native select.
  - List: `glass-pop rounded-xl p-1`, portalled to `<body>` at `z-[100]` so modals and panels never clip it; opens upward when there's no room below. Selected option is `text-brand-blue` with a check; hovered/keyboard row is `bg-brand-blue/10`.
  - Options whose value starts with `__` or label starts with `+` (e.g. "+ Add new brand") render as blue actions below a divider.
  - Keyboard: ↑/↓, Home/End, Enter/Space, type-ahead, Escape closes the list without closing the surrounding modal.
- **Never use a native `<input type="date">`** — use `<DatePicker>` from `components/ui/DatePicker.tsx`. Same contract: `value` is a `YYYY-MM-DD` string (or `""`), `onChange={(e) => …e.target.value}`; optional `label`, `disabled`, `placeholder`, `className`, `aria-label`.
  - Trigger: standard control showing the date as "30 Oct 2026" (or a muted placeholder) with a `CalendarDays` icon.
  - Calendar: 288px `glass-pop rounded-2xl` popover (same portal/flip behaviour as `<Select>`, via `useAnchoredPopover`), month header with ‹ › arrows, Monday-first week, selected day `bg-brand-blue text-white`, today ringed in brand blue, other-month days muted. Footer: **Clear** and **Today**.
  - Keyboard: arrows move by day/week, PageUp/PageDown by month (Shift = year), Home/End to week start/end, Enter/Space picks, Escape closes without closing the modal.

### Cards
- Use `<Card>` or `.glass rounded-3xl` (see Surfaces), `p-6` default. Compact stat cards use `p-5`.
- Hover on interactive cards (e.g., TicketCard, KpiCard when clickable): `shadow-cardHover`, no border change.
- **KPI / stat cards everywhere use `<StatCard>` (`components/ui/StatCard.tsx`)** — Dashboard, CRM, Complaints, Tickets, Quote, Master File, Kits, Customers, Users, Audit. White card, blue icon in a tinted tile beside the title (`icon` prop), number in near-black or its status colour. Clickable cards firm up their border on hover; nothing changes colour. Don't hand-build stat cards.
  - A card can also be a button: pass `onClick` (and `active` for the current one, which gets a blue ring) when it doubles as a filter shortcut — the Complaints cards switch the table tab.
- **Chat backdrop:** the CRM and Ticket chat feeds sit on `<ChatBackdrop />` (`components/chat/ChatBackdrop.tsx`) — a live, slow, very pale blue-grey fluid drawn by a tiny WebGL shader at half resolution, ~30fps, paused while the tab is hidden and frozen under `prefers-reduced-motion`. It looks like a gradient video but is rendered live, so there's no file to load. The `.chat-fluid` CSS blobs in `globals.css` stay underneath as the fallback if WebGL isn't available. Never call `loseContext()` in its cleanup (React strict mode re-runs the effect on the same canvas). Date labels sit on a small white pill so they stay readable over it. Keep it pale: messages are the content.
- **Sidebar:** when collapsed, hovering or focusing the logo opens it over the page (content doesn't shift) and leaving the sidebar closes it; clicking the logo pins it open (there is no expand button while collapsed). When open, a collapse button sits next to the logo and the logo links to the dashboard.
- Non-interactive cards stay static on hover.

### Modals
- Centered, `bg-white`, no border, `rounded-2xl`, `shadow-modal`.
- Max widths: sm `max-w-md`, md `max-w-2xl`, lg `max-w-4xl`, xl `max-w-6xl`.
- Header `px-6 py-5`, bottom border 1px `#E5E7EB`, close (X) circular icon button on the right.
- Body `p-6`, scrollable, `max-h-[85vh]`.
- Footer `px-6 py-4`, top border 1px `#E5E7EB`, buttons right-aligned, `gap-2`.
- Backdrop: `bg-slate-900/40 backdrop-blur-sm`.

### Tables
- Full-width. Header row `bg-surface.alt`, no top/side border. Header text `text-xs uppercase tracking-wider text-muted`, `px-4 py-3`.
- Row divider `border-t border-border`. Hover row `bg-surface-alt/60`.
- Cell padding `px-4 py-3`, `text-sm`.
- No zebra striping.
- Wrap the table in a card (`bg-white rounded-2xl shadow-card overflow-hidden`) — the toolbar sits above the table but inside the card.
- Empty state: centered "No X found" in muted color, `py-12`.

### Badges
- Standard: `inline-flex items-center px-2.5 py-1 rounded-full text-xs`. Yes — `rounded-full` on badges to match the premium pill style.
- Colored badge: background = colorHex + `18` (opacity ~10%), border = none (badges are borderless in this system), text = solid colorHex.
- Status Active/Inactive uses success/muted respectively.

### IconTiles
- 44x44 `rounded-xl` square (slightly larger than before to match the airier design).
- **Default:** background `brand.tint`, icon color `#1C5FCC`, icon size 22.
- **Semantic:** if tile represents a semantic value (success/warning/danger), use that color's `+18` opacity for bg and solid for icon.

### Avatar (component)
- Sizes: xs 24, sm 32, md 40, lg 48, xl 64. All `rounded-full`.
- If a photo URL is provided, use it. Otherwise: solid brand blue background, white initials from `full_name` via `initials(name)` util (max 2 chars, uppercase), font weight 400 sized proportionally.
- Optional right-bottom status dot: 8x8 rounded-full, green for online / gray for offline. Skip in Phase 1.

### Avatar stack (Phase 3)
- Horizontal row of overlapping Avatars, each with `ring-2 ring-white` for the overlap effect and negative left margin (`-ml-2` from the second onward).
- Under each avatar: a small `rounded-full` count badge (18px min-width, `text-[10px]` weight 400, white text, colored background using the semantic palette based on load — green for light, amber medium, red heavy, or just brand-blue if using a single accent).
- If more than N (e.g., 6) avatars, collapse extras into a final "+X" avatar tile with `bg-surface.alt text-secondary`.

### Kanban board (Phase 3 — Tickets)
- Board wrapper: white card (`bg-white rounded-2xl shadow-card p-6`). Inside:
  - Board header row (flex justify-between, mb-6):
    - Left: "Ticket Pipeline" title (`text-lg` weight 400) with ticket count in `text-xs text-muted` underneath.
    - Center: **AssigneeStack** — horizontal avatar stack of all support staff assigned to any ticket, each with a count badge showing how many tickets that person owns. Clicking an avatar filters the board to that assignee (toggle). Selected avatar gets a `ring-2 ring-brand-blue`.
    - Right: circular icon buttons — Add (Plus, primary style: solid blue instead of white, icon white), Export (Download), Filter (SlidersHorizontal). The Add button is the eye-catcher.
  - Columns row (`flex gap-4 overflow-x-auto pb-2`).
- **Column**:
  - Fixed width `w-80`, min-height `min-h-[560px]`, background `#F7F8FA`, `rounded-2xl`, `p-3`.
  - Column header (flex row, `px-2 py-2 mb-2`):
    - Left: colored dot (`w-2 h-2 rounded-full` in status color) + status name (`text-sm` weight 400 text-primary) + count in a small pill (`ml-2 text-[10px] text-muted bg-white rounded-full px-2 py-0.5`).
    - Right: ghost Plus icon button (opens new-ticket modal with this status preselected).
  - Card list: `space-y-2`.
  - Drop zone when a card is dragged over: background changes to `brand.tint`, and an inset dashed border `border-2 border-dashed border-brand-blue rounded-2xl` appears around the column.
- **TicketCard**:
  - `bg-white rounded-2xl shadow-card p-4 cursor-grab`, no border.
  - Row 1: ticket subject (`text-sm` weight 400 text-primary) on the left, priority badge on the right.
  - Row 2 (`mt-1`): contact name + company (`text-xs text-secondary`).
  - Row 3 (`mt-3`): category pill on the left, tiny date pill on the right (`text-[10px] text-muted bg-surface-alt rounded-full px-2 py-0.5`).
  - Row 4 (`mt-3 pt-3 border-t border-[#E5E7EB]`): small Avatar (xs, 24px) + assignee name (`text-xs text-secondary`) on the left; three-dot menu icon button on the right (ghost circular).
  - Hover: `shadow-cardHover`.
  - Dragging: `shadow-drag`, `scale-[1.02]`, opacity 95%, no rotation.
- Cross-column drag with @dnd-kit updates the ticket's status. No intra-column reordering.

### Cascading product picker (Phase 4)
A single row of three linked selects with an Add button. All elements share the same height (`py-2.5`) and align in a row (`flex gap-2 items-end`).
- **Brand select** — options: unique brands with at least one active product. Default label "Choose brand".
- **Category select** — disabled until Brand chosen. Options: categories under the chosen brand only. Default label "Choose category".
- **Product select** — disabled until Category chosen. Options: active products in that brand+category, each labelled `Name — ₹Price`. Default label "Choose product".
- **Add button** — primary blue, Plus icon, disabled until Product chosen. On click: append the product to the current section (qty 1, price copied, discount 0), then reset the three selects.
- Sits above the section's items table, inside the section card.

### Quote section blocks (Phase 4)
- Each section is a `bg-white rounded-2xl shadow-card p-5` container. No border.
- Header row (flex justify-between mb-4): drag handle (GripVertical, text-muted) + section number pill (`w-8 h-8 rounded-full bg-brand-blue grid place-items-center text-white text-sm` weight 400) + editable section-name input (borderless, transparent bg, `text-lg` weight 400). Right: section subtotal (INR, weight 400) + delete section ghost circular button (Trash icon, danger color on hover).
- Cascading picker row (see above) sits below the header.
- Items table below the picker (standard table styles). Sr. No column shows `sectionNo.itemIdx` (1.1, 1.2, etc).

### RoleBadge (Phase 7)
Standard Badge component with the role color from the table above. Rounded-full pill style.

### Charts (recharts)
- Grid `strokeDasharray="3 3"` `#E5E7EB`.
- Axis text `#6B7280` size 12.
- Tooltip: white bg, `rounded-xl`, `shadow-dropdown`, no border, `text-primary text-xs`, `p-3`.
- Legend text `text-secondary text-xs`.
- Lines: `strokeWidth={2.5}`, dots `r={4}`.
- Bars: `radius={[8, 8, 0, 0]}` (slightly rounder for the premium feel).
- Pie/donut: `innerRadius={50} outerRadius={85} paddingAngle={3}`.

### PDF (print view)
**Quotation** (`lib/utils/quotePdf.ts`): the one exception to the DM Sans rule. It follows the client's reference quotation (Infinite-Quotation-IA-Q-2026-004-v5.pdf) in sizes, gaps and page breaks, and has no logo: don't restyle it without asking. Inter Tight 400/500/600, near-black on a `#F2F2F0` page, grey `#6D6D70` labels, thin `#C6C6C6` and `#D9D9D8` rules. No accent colour, no filled bars or boxes, no project summary. Header, Prepared for / Issued / Valid until / Currency / Status row, sections with totals, a large plain grand total, terms and an acceptance block; running header and page numbers on every page.

**Material slip** (`lib/utils/materialSlipPdf.ts`): shares the quotation's style through `printCss()`, with a smaller title, no prices, "Internal use, not for the customer" under the name, and the floor-wise list on its own page. A change to `printCss()` changes both.

The rules below are for vendor PO PDFs.

- Font: DM Sans via a Google Fonts link, Arial fallback.
- Header bottom border: **solid `#1C5FCC` 3px**.
- Section header rows in items table: solid `#1C5FCC`, white text.
- Grand total: solid `#1C5FCC`, larger size.
- Otherwise black on white typography.

---

## Tokens in code

`tailwind.config.js` holds the colours, shadows and font; `app/globals.css` holds the surfaces above. Change them there, not in components.

---

## What NOT to do

- Do NOT use Tailwind's `shadow-lg`, `shadow-xl`, `shadow-2xl` presets. Use the custom `shadow.card`, `shadow.cardHover`, `shadow.modal`, `shadow.dropdown` tokens.
- Do NOT use blur, translucent white or gradient fills (the `ScrollArea` edge fade is the only exception).
- Do NOT use orange, red, or any color outside this file's tokens (except semantic colors for their intended purpose).
- Do NOT load another font or weight in the app: DM Sans 400, 500, 600 only.
- Do NOT use emojis in UI copy.
- Do NOT use rounded-full on rectangular content containers (only on avatars, badges-when-specified, and pill buttons/inputs).
- Do NOT use borders thicker than 1px except the 3px print-header brand line.
- Do NOT use zebra striping in tables.
- Do NOT allow a category in the quote picker that has no products under the selected brand.
