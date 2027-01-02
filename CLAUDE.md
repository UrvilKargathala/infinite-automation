# CLAUDE.md

Persistent project context, rules, and workflow for the Infinite Automation Dashboard. Claude Code reads this before every task and follows it as project-wide law.

For all visual, color, typography, and component-styling rules see the companion file **DESIGN_SYSTEM.md** at the project root. Read both files together.

---

## Project overview

**Name:** Infinite Automation Dashboard
**Purpose:** Internal operations dashboard for Infinite Automation (infiniteautomation.com.au), a Melbourne-based smart home and building automation company.
**Users:** Internal team — Super Admin, Admin, Purchase.
**Modules:** Dashboard, CRM (CRM | Complaints | Tasks tabs — the CRM tab is the Kanban pipeline, internally the `projects` table/routes). **Tickets was removed from the UI** (no tab, sidebar item, bell row, search group or Dashboard card; `/tickets` redirects to `/crm` in `next.config.js`); its tables, API routes and components stay in the codebase, unused — don't re-add Tickets anywhere without asking,  Customers, Quote, Master File, Procurement, User Management, Audit Log.
**Navigation style:** White left sidebar (grouped nav with count badges) plus a light header strip; solid white cards on a plain light grey page, one blue (`#1C5FCC`). See DESIGN_SYSTEM.md.

The company sells hardware (smart switches, controllers, cameras, sensors, Unifi networking gear) and installation services across 6 customer segments: Residential, Hospitality, Government / Council, Retail, Healthcare / Aged Care, Industrial.

---

## Tech stack (locked — do not change without asking)

- **Framework:** Next.js 16 (App Router, React 19) with TypeScript. Route handlers and pages get `params` as a Promise: `const params = await props.params`
- **Styling:** Tailwind CSS only (no CSS-in-JS, no styled-components, no emotion)
- **Icons:** lucide-react
- **Charts:** recharts
- **Excel handling:** xlsx (sheetjs) 0.20.3, installed from `vendor/xlsx-0.20.3.tgz` — the npm registry copy is old and has known security issues, so never `npm install xlsx` from there
- **Shared state (Phase 1-5):** Zustand
- **Drag & drop (Phase 3 Kanban, Phase 4 Quote sections):** @dnd-kit/core, @dnd-kit/sortable
- **Backend (Phase 6):** Supabase (auth, Postgres, RLS)
- **Data fetching (Phase 6):** @tanstack/react-query
- **Toasts:** sonner
- **Fonts:** DM Sans (400 text, 500 titles and numbers, 600 key totals), loaded via next/font/google; the quotation PDF uses Inter Tight. See DESIGN_SYSTEM.md.

Do NOT introduce: Material UI, Chakra, Ant Design, Redux, styled-components, emotion, DaisyUI, shadcn (unless asked), or any other UI/component library.

---

## Data conventions

### Currency
- **Each user picks a working currency in Settings** (`users.currency`, default `INR`; codes and tax rates in `/lib/utils/currency.ts`). Read it with `useCurrency()` (`/lib/hooks/useCurrency.ts`) — never hard-code `"INR"` in UI.
- It also sets the header clock's time zone (`timeZone`/`city` on each currency in `currency.ts`: INR → India, AED → Dubai, AUD → Melbourne, …) — `components/layout/HeaderClock.tsx`.
- It applies to: new quotes and vendor POs (no currency picker in those forms), the product picker and Master File price column, Excel-imported quotes without a Currency column, and every money figure on the Dashboard.
- A saved quote / PO keeps the currency it was created in (its own tax rate too), so lists, PDFs and project cards show each record in its own currency.
- Never add amounts in different currencies together — the Dashboard counts only quotes in the user's currency; the Open pipeline card lists each currency separately.
- Products are priced per currency (`product_prices`). Read a price with `priceIn(product, code)` — the legacy single `price` column is an INR-only fallback. Missing price = no price in the user's currency → "Not set" in warning color.
- Display: `<Price value currency />` (symbol + locale grouping, e.g. ₹1,85,000 / A$185,000). Null renders as em dash in secondary color.

### Complaints (CRM → Complaints tab, `/complaints`)
- Fields: Name, Phone Number, Site address, Remarks, Engineer (one active user), optional linked Customer (`complaints.customer_id`; picking one fills Name, Phone and Site address, still editable — `customerSiteAddress()` in `lib/utils/customer.ts`). Numbered `CMP-0001`. Statuses: `Pending`, `Completed`, `Cancelled`.
- Flow: Super Admin/Admin raises it and assigns an engineer → engineer is notified → engineer (or an admin) marks it **Completed** with a required "what was done" note → the raiser is notified. An admin can instead **Cancel** a Pending complaint with a required reason (raised by mistake, customer withdrew, duplicate…) → the engineer is notified. An admin can **Reopen** a Completed or Cancelled complaint (back to Pending, engineer notified) or edit/reassign (new engineer notified). A cancelled complaint can't be completed until reopened. Every step writes a `complaint_events` row (shown as History) and an audit entry (module `CRM`, entity `complaint`).
- Cancelled complaints are withdrawn: the page's Total card and "All" tab, and the Dashboard's Complaints card, leave them out; they have their own card and tab. The four stat cards on the page double as tab shortcuts.
- Age: a pending complaint shows "Nd open", orange from 3 days, red from 7 (`complaintAge()` and the thresholds in `lib/utils/complaints.ts`); a completed one shows "fixed in Nd".
- Gate with `can(role, "manageComplaints")`; non-admins only ever see complaints where they are the engineer (enforced in the API).
- Notifications carry an `href`; complaint notifications link to `/complaints?open=<id>`, which opens that complaint's panel.

### Tasks (CRM → Tasks tab, `/tasks`)
- Any user gives a task to an active user (or themself): title, details, due date, priority (the ticket priorities) and an optional CRM record. Numbered `TSK-0001`. Statuses: `To do`, `Waiting for check`, `Done`, `Cancelled`. Not the same as Tickets.
- Flow: the assigned person marks it done with a required note → the giver is told and either **finalises** it or **sends it back** with a reason (back to To do, tagged "Sent back"). The giver can also edit, reassign (starts again at To do), cancel or reopen; cancel and reopen need a reason. A task given to yourself closes without a check.
- **Nobody checks their own work.** An admin can step in on any task, except one assigned to themself while its giver is active. When the giver has left, the admins are told and check it.
- The giver and the assigned person see a task; admins see all. All of these rules live in `lib/utils/tasks.ts` (`canSeeTask`, `canManageTask`, `needsCheckBy`), shared by the page and the API. Never repeat them in a component.
- `lib/taskSteps.ts` says what each step changes, who is told and what is audited (module `CRM`, entity `task`); every step also writes a `task_events` row (History). Steps run in `withTransaction()` on the locked row; edits send `base`.
- Tasks store user **ids** (`assigned_to`, `created_by`), so a rename needs no sync. Deleting a user unassigns their open tasks and tells the givers.
- Linked tasks show in the CRM record's Details (`components/projects/ProjectTasks.tsx`), which passes `projectId` to the same `TaskModal`.
- Migration: `db/migrate-tasks.mjs` (only adds tables; run it on a database before deploying the code). Design: `docs/superpowers/specs/2026-12-29-crm-tasks-design.md`.

### Customers
- Add/Edit Customer fields: SR No (the id, shown as `0017`), Customer Code, Prefix, Name*, Surname, Mobile Number, Email, Architect Name, GST No, Address, City, State, Postcode, Birthday, plus Segment.
- Phone and email are optional but checked when new or changed (`contactErrors()` in `lib/utils/customer.ts`, form and API); the Excel import leaves an invalid one blank and reports it.
- `customers.name` is the **full display name** (first name + surname) that quotes, CRM and search use — the API recomputes it on every save; never edit it directly.
- Customer Code is generated by the API on create (first two letters of Name + Surname, e.g. RAVE; RAVE2 if taken) and never changes. Helpers in `lib/utils/customer.ts`, server mapping in `lib/customersDb.ts`.
- Renaming a customer renames their CRM records too (`projects.customer_name`); saved quotes keep the name they were made with.
- Birthday is stored as `YYYY-MM-DD`, or `--MM-DD` when the year is unknown.
- **Architects** (Customers → Architects tab, `/customers/architects`, `architects` table, `/api/architects`, `useArchitects()`): name (unique, case-insensitive), firm, mobile, email, city, notes. Customers and CRM records still store the architect as a **name** (`customers.architect`, `projects.architect`); the picker lists the directory plus older typed names, and a name newly chosen on a customer or CRM record (not one that was already there) is added to the directory and audited (`ensureArchitect()` in `lib/architectsDb.ts`); the customer and project stores then call `refreshArchitects()` so the Architects tab is current. Renaming an architect renames it on those records; deleting one leaves the name on them as text. Audited under CRM, entity `architect`. Migration: `db/migrate-architects.mjs`.

### Saving edits (two people, old tabs)
- A form saves **only the fields that changed**, plus `base` = the values they had when it was opened (`changedFields()` / `baseOf()` in `lib/utils/changes.ts`). `PATCH` on quotes, CRM records and customers checks `base` inside the row lock and refuses with 409 `{ error, conflict: true }` if someone else changed one of them; a request without `base` is refused as an out-of-date page. Quotes compare the whole opened quote, the others only the fields being saved. New edit routes for shared records should do the same.
- Stores and hooks send through `apiSend()` (`lib/apiSend.ts`; `sendOrToast()` also shows the reason), which turns a lost connection or an error into a readable message. Never leave a bare `fetch` on a save or delete: the user must see that it failed, and the button must come back.

### User passwords
- Each user has their own password: `users.password_hash` (scrypt, `lib/password.ts`, server-only). Add user requires one (rules + generator in `lib/utils/passwordRules.ts`, form in `components/users/PasswordFields.tsx`); Edit user has an optional "Set a new password". The API hashes it and never returns or logs it; setting one is audited without the value.
- Login checks only the user's own password; a user with none set can't sign in until an admin sets one in User Management. There is no shared password: never add one to the code. If nobody can sign in (or on a new database), set one with `node --env-file=.env.local db/set-password.mjs <email>`. Column migration: `db/migrate-user-passwords.mjs`.
- **Deleting a user keeps the row** (Inactive, placeholder `@deleted.invalid` email, no password; `lib/usersDb.ts`) so their chat messages and history stay under their name. It is hidden from every users list, the email can be used again, their Pending complaints become unassigned, and it is audited. Nobody can delete their own account.
- Five wrong passwords in a row pause sign-in for that account for 15 minutes (`lib/loginLimit.ts`). Wrong tries are written to the audit log and counted there; signing in, or an admin setting a new password, clears them.
- Signing in and out always loads a full page (`signOut()` in `lib/signOut.ts`), so one person's data never stays in memory for the next. Any API reply of 401 sends the browser to `/login` (`watchSignIn()`).
- The Edit user form never sends alerts or currency: those are each person's own Settings.
- Sessions last 7 days (`SESSION_MAX_AGE` in `lib/session.ts`, signed into the token). `proxy.ts` (Next.js 16's name for middleware) re-checks on every API request that the user still exists and is Active, so deactivating or deleting someone signs them out at once.

### Dates
- Store as `YYYY-MM-DD` strings. Get today's date with `toISODate(today())` (`components/ui/calendar.ts`), never `toISOString()`, which is a day behind in the early morning in India and Australia.
- Display as "25 Dec 2026" with `displayDate()` (`components/ui/calendar.ts`) in tables, panels and PDFs; Excel exports keep `YYYY-MM-DD`. In forms and filters use `<DatePicker>` (`components/ui/DatePicker.tsx`) — never a native `<input type="date">`; it reads and writes the same `YYYY-MM-DD` string.

### GST
- Standard rate: 18%. Applied on quote subtotals only.

### IDs
- Auto-increment integer IDs client-side in Phase 1-5.
- Supabase bigserial in Phase 6.

### Enums (use exactly these strings, case-sensitive)
- **Assignees** (tickets, CRM records): the dropdown lists every Active user's full name via `useAssignees()` (`lib/hooks/useAssignees.ts`); a record keeps an older assignee name even if that person is no longer active. Never hard-code a team list.
- **Ticket statuses:** `Open`, `In Progress`, `On Hold`, `Resolved`, `Closed`
- **Ticket priority:** `Low`, `Medium`, `High`, `Urgent`
- **Ticket category:** `Installation`, `Repair`, `Maintenance`, `General`
- **CRM pipeline stages:** stored in `pipeline_stages` (ordered by `position`), not hard-coded. Six fixed defaults: `Inquiry`, `Quote`, `Confirm Order`, `Site Instruction`, `Material Requirement`, `Install` — **Install and any stage placed after it count as done** (`STAGE_INSTALL` in `lib/utils/pipeline.ts`). Any user can add custom stages (placed after a chosen stage), rename them, or delete them once empty; defaults can't be renamed or deleted. `Cancelled` is a separate status reachable from any stage (not a column, not in the table). `projects.stage` stores the stage *name* (validated against the table in the API; renaming a custom stage moves its records). Group stages by position with `stagePhase()` in `lib/utils/pipeline.ts`: inquiry (first) → pre-sale (before Confirm Order) → delivery (Confirm Order up to just before Install) → done (Install and after). The CRM "Pre-Sale" card counts inquiry + pre-sale, so Pre-Sale + In Delivery + done always equals Total Active. Moving into Confirm Order is only a label — the Confirm button (or marking the quote Accepted) still takes the stock, and it moves a record that is still before Confirm Order into it (stage event + audit), so a confirmed deal never counts as pre-sale. A record in Confirm Order or later that was never confirmed is flagged "Not confirmed" (`isUnconfirmed()` in `lib/utils/pipeline.ts`) on its card, the In Delivery card, the Dashboard Conversion card and in the move dialog.
- **Quote status:** `Draft`, `Sent`, `Accepted`, `Rejected`
- **Product status:** `Active`, `Inactive`
- **User roles:** `Super Admin`, `Admin`, `Purchase` (`Purchase` replaced the old `Staff` role — do not add or rename without asking)
- **User status:** `Active`, `Inactive`

### Product hierarchy (Brand -> Category -> Product)
Every product belongs to one **Brand** (e.g., Infinite AUS, Unifi Wifi, Unifi Camera, Electrical Product) and one **Category** (e.g., Light Controller, Curtain Controller, AP, Turret Camera). A category always lives under one brand — no cross-brand categories.

A price can't be negative, and a new or changed SKU must be unused (blank is fine; some older products share one). Rules in `lib/utils/productRules.ts`, checked in the form and the API; the Excel import refuses a file with a negative price and warns about repeated SKUs.

When adding a product to a quote, the picker cascades: user picks **Brand** first, which narrows **Category** options, which narrows **Product** options. Never let the user pick a category that has no products under the chosen brand.

### Kits (Master File → Kits tab, `/master/kits`)
- A kit is a named group of Master File products with quantities (`kits` + `kit_items`). Fields: Kit SKU (unique), Kit name, Description, Status, Discount %, components.
- **Kits hold no stock.** "Can build" = the scarcest component's available ÷ its qty. **Price** = sum of component prices in the viewer's currency minus the kit's discount %; "Not set" if any component has no price in that currency. All of this lives in `lib/utils/kits.ts` — never recompute in a component.
- Manage with `editProducts` (Super Admin/Admin); Excel import with `excelImport`. Import is append-only: one row per component (`Kit SKU | Kit Name | Description | Discount % | Product SKU | Product Name | Qty`), components matched by Product SKU (case-insensitive); existing kit SKUs and kits with unknown SKUs are skipped and reported.
- A product with stock or any stock movement can't be deleted, because its stock history would go with it; the Master File offers to archive it instead.
- Saving a product's `prices` replaces its whole price list, so a currency left out is removed.
- A product inside a kit can't be deleted (API names the kit; `kit_items.product_id` is ON DELETE RESTRICT).
- **Kits in quotes = one line.** The quote picker's category dropdown has "Kits (product groups)"; a kit is added as one quote line (`product_id` NULL, `kit_id`, `kit_sku`, `kit_components` JSONB snapshot `[{productId, name, sku, qty}]`) priced at the kit price in the quote's currency (`kitQuoteLine()`). The snapshot is frozen — editing or deleting the kit later never changes an existing quote.
- PDF prints the kit name with its description, Kit SKU and an "Includes 2× X · 1× Y" line below; Excel puts the Kit SKU in the SKU column plus a "Kit Contents" column, and import matches an unknown SKU against kit SKUs.
- **Stock goes through components.** Accepting a quote takes, and reorder demand counts, each kit line as component qty × line qty. Both queries use `QUOTE_PRODUCT_LINES` in `lib/inventoryDb.ts` — any new query over quote lines for stock must use it instead of `quote_items`.

### Quote hierarchy
- Every quote is broken into user-defined Sections (e.g., "Ground Floor", "First Floor", "Basement", "Outdoor Area").
- Quantity is a whole number from 1, price 0 or more, discount 0–100 (`lineProblem()` / `quoteProblem()` in `lib/utils/quote.ts`, checked in the form, the API and the import).
- **The quote form saves itself** 2 seconds after a change (`useQuoteForm()` in `lib/hooks/useQuoteForm.ts`; the line under the title is `QuoteSaveStatus`). A new quote is created as a Draft once it has a client and a product. **The status never autosaves**, because accepting or rejecting moves stock and notifies people: it is sent only by the form's button. Closing saves first and asks only about changes that can't be saved. A conflict with someone else's edit stops autosave.
- Deleting a customer leaves their quotes with only the name (`customerId` null). Such a quote can still be edited, saved and change status; the Client box shows "Name (deleted customer)". Only a new quote needs a customer that exists.
- Lines are added with `ProductPicker`: open in an empty section, behind "Add product" under the lines after that. Numbers in quote lines use `NumberBox` (`components/ui/NumberBox.tsx`): 0 shows as an empty box. A line's quantity left at 0 or empty stays that way in red and the quote isn't saved until it is 1 or more; never put an old number back silently. Quantity is editable for every product, controllers included.
- **Installation and configuration charge** (`quotes.install_charge`, `installCharge`): one amount per quote, editable above the Grand Total and added **after tax** (never taxed) in `calcQuoteTotal()`. New INR quotes start at 15,000, other currencies at 0 (`defaultInstallCharge()`); 0 hides the line in the PDF. Locked with the lines while the quote is accepted and its stock is taken. Migration: `db/migrate-quote-install-charge.mjs`.
- A quote links to **one live CRM record, of the same customer** (`checkQuoteLink()` in `lib/dealStock.ts`).
- A quote needs at least one product or kit to be saved (`hasItems()`, form and API). Its number is the year's highest + 1, never a count of quotes. The year in quote and PO numbers comes from the user's clock (`yearIn(me.timeZone)` in `lib/utils/isoDate.ts`), because the server runs on UTC.
- Sections auto-number 1, 2, 3 in order.
- Items inside a section auto-number as `sectionNumber.itemIndex` (1.1, 1.2, 2.1, 2.2).
- The quote PDF has one template (`printQuote()` in `lib/utils/quotePdf.ts`; look in DESIGN_SYSTEM.md, matched to the client's reference PDF): company name header with no logo, a client / dates / currency / status row, then a Sr / Description / Unit price / Qty / Amount table with a numbered heading and total per section, then totals, terms and an acceptance block.
- Item description in PDF: product name, with the SKU and any discount on a smaller line below.
- **Material slip** (Quote list and the CRM record's Details, any user; not for Rejected quotes): what one order needs, printed without prices. `GET /api/quotes/[id]/material-slip` reads stock fresh each time and never moves or holds it. Maths in `materialSlip()` (`lib/utils/materialSlip.ts`; self-check `node db/check-material-slip.mts`), print in `lib/utils/materialSlipPdf.ts`. Sections are added into one total per product and kits open into their products. Not accepted: "In stock" = available now. Accepted with a confirmed CRM record: "From stock" = what was taken for that order (`shipped_qty`), never the shelf again, so nothing counts twice. Needs no tables. Different from the **Order slip** (`/crm/[id]/order-slip`), the packing list of a confirmed deal.

### Role permissions (final matrix)

> **Purchase is provisional:** it currently has exactly the permissions the old Staff role had. The owner will decide Purchase's final permissions later — change the Purchase column here and the matching cases in `lib/utils/permissions.ts` (and the Admin/Purchase checks in `app/api/users/*`) together.

| Capability | Super Admin | Admin | Purchase |
|---|---|---|---|
| View Dashboard | Yes | Yes | Yes |
| View Tickets | Yes | Yes | Yes |
| Create / edit / move / delete Tickets | Yes | Yes | Yes |
| View Projects | Yes | Yes | Yes |
| Create / edit / advance / cancel / delete Projects | Yes | Yes | Yes |
| View Quote | Yes | Yes | Yes |
| Create / edit Quote | Yes | Yes | Yes |
| Delete Quote | Yes | Yes | No |
| View Master File | Yes | Yes | Yes |
| Create / edit / delete Products | Yes | Yes | No |
| Excel import in Master | Yes | Yes | No |
| Accept a quote / confirm a project / adjust stock & min buffer / draft, issue & receive vendor POs | Yes | Yes | Yes |
| Raise / edit / reassign / cancel / reopen / delete complaints | Yes | Yes | No |
| Complete a complaint assigned to you | Yes | Yes | Yes |
| See complaints | All | All | Only assigned to them |
| Give a task to anyone | Yes | Yes | Yes |
| See tasks | All | All | Only given by or to them |
| Edit / finalise / send back / cancel / reopen a task | Yes | Yes | Only ones they gave |
| View User Management | Yes | Yes | No |
| Create Purchase user | Yes | Yes | — |
| Create Admin | Yes | No | — |
| Create Super Admin | Yes | No | — |
| Edit / deactivate any user | Yes | Only Purchase | — |
| Delete user | Yes | No | — |
| View Audit Log | Yes | Yes | No |
| Export Audit Log (CSV) | Yes | No | No |

Enforce this in the UI (hide/disable actions via `can(role, action)`) and again in Supabase RLS in Phase 6.

---

## File / folder structure

```
/app
  /dashboard/page.tsx
  /tickets/page.tsx
  /crm/page.tsx             (CRM board — old /projects links redirect here)
  /tasks/page.tsx           (CRM → Tasks)
  /quote/page.tsx
  /master/page.tsx
  /procurement/page.tsx     (Additive — Inventory & Procurement)
  /crm/[id]/order-slip/page.tsx
  /users/page.tsx           (Phase 7)
  /audit/page.tsx           (Additive — Audit Log)
  /login/page.tsx           (Phase 6)
  layout.tsx
  globals.css
/components
  /ui                       (Button, IconButton, Input, NumberBox, Select, DatePicker, Modal, Card, Badge, Table, IconTile, ConfirmDialog, Avatar)
  /layout                   (Sidebar, NavLinks, TopNav, UserMenu)
  /dashboard                (KpiCard, RevenueChart, SegmentPie, StageBar, ActivityFeed)
  /tickets                  (KanbanBoard, KanbanColumn, TicketCard, TicketModal, TicketPanel, AssigneeStack)
  /projects                 (KanbanBoard, KanbanColumn, ProjectCard, ProjectModal, ProjectPanel, StageModal, CrmSummary — the CRM page; reuses AssigneeStack from /tickets)
  /tasks                    (TasksPageClient, TaskTable, TaskPanel, TaskActions, TaskModal)
  /quote                    (QuoteModal, QuoteSaveStatus, ProductPicker, KitPickerList, StockWarnings)
  /master                   (ProductTable, ProductModal, BrandFilter, MasterTabs, KitsPageClient, KitModal, KitComponentsEditor)
  /users                    (UserTable, UserModal, RoleBadge)
  /settings                 (CurrencySettings)
  /procurement              (ReorderQueue, CreatePOModal, VendorPOList, ReceiveDeliveryModal)
  /audit                    (AuditPageClient, AuditDetailModal, AuditPageSkeleton, auditMeta — module colors/action icons)
/lib
  /utils                    (formatINR, calcQuoteTotal, generateQuoteNumber, uuid, permissions, initials, timeAgo, relativeTime, pipeline — CRM stage helpers)
  /store                    (useProductStore, useTicketStore, useProjectStore, useQuoteStore, useUserStore, useAuthStore, useSidebarStore)
  /hooks                    (useAuditUnreadCount — shared by TopNav bell dot and NotificationPanel; useCurrency — the user's Settings currency; usePipelineStages — CRM stage columns)
  /api                      (audit.ts — logAction/listAuditLogs/exportAuditLogs/getAuditStats; the app has no other data-access layer, every other route calls the Neon `sql` client directly in app/api/*/route.ts)
/types
  index.ts                  (Product, Ticket, TicketMessage, Project, ProjectStageEvent, ProjectMessage, Quote, Section, QuoteItem, QuoteKitComponent, User, Role, AuditLog, AuditModule, AuditAction, AuditChanges)
CLAUDE.md
DESIGN_SYSTEM.md
```

---

## Coding conventions

- **TypeScript everywhere.** No `any` — use `unknown` or proper types.
- Define all shared types in `/types/index.ts`.
- Use **named exports** for components. Default export only for Next.js pages.
- Prefer **function components** with hooks. No class components.
- Server components by default; use `"use client"` only when needed.
- Keep components under 200 lines. Extract sub-components when they grow.
- Colocate small helpers with their component; move to `/lib/utils` when reused.
- Tailwind class order: layout, spacing, sizing, typography, color, state.
- No inline hex colors in JSX. Use tokens defined in `tailwind.config.ts`.
- Always handle empty, loading, and error states.
- Permission gating: `/lib/utils/permissions.ts` exports `can(role, action)`. Every guarded button, menu item, and page checks through this.

---

## Behavior rules

- **Confirm before destructive actions.** Never use the browser's `window.confirm()` / `alert()` / `prompt()`. Use our own popup: `if (!(await confirmDialog({ title, message?, confirmLabel?, tone: "danger" }))) return;` from `components/ui/ConfirmDialog.tsx` (`<ConfirmHost />` is mounted once in the root layout). Deletes and cancellations use `tone: "danger"`; it closes on Escape, backdrop click and Cancel.
- **Modals close on:** Escape key, backdrop click, explicit Cancel/Close button. Never auto-close except after a successful save. Once something was typed, Escape, the backdrop and the X ask "Discard changes?" first (`Modal` tracks inputs itself; pass `dirty` for changes made by buttons, or `savesItself` for a form that autosaves; panels use `confirmDiscard()`). Escape closes only the top popup.
- **Search inputs:** debounce 250ms if hitting an API; instant filter for local state.
- **Tables / boards:** always show a friendly empty state instead of a blank body.
- **Forms:** minimal validation — required fields only. Trim strings on save.
- **Excel import:** never overwrite; always append. Show a summary alert with count imported. Quotes, products and kits are read with `lib/utils/excelSheet.ts` (`readSheet`, `readNumber` for "1,500" / "₹1,85,000" / "10%", `readDate` for Excel dates and day-first text) and are **all or nothing**: any row that can't be read is listed with its row number (`showImportProblems()`) and nothing is saved. Never turn an unreadable value into 0 or skip its row silently.
- **PDF export:** use `window.open()` + printable HTML + `window.print()` through `openPrintWindow()` (`lib/utils/printWindow.ts`); if the browser blocks the pop-up it prints from a hidden frame instead. When the page must first load data, use `printWhenReady()`, which opens the window during the click. No jsPDF, no external PDF libraries.
- **Kanban drag:** dropping a card into a new column updates the ticket's status optimistically; revert on error.

---

## Phase discipline (7 phases)

- **Phase 1:** Layout shell with top nav. Empty routes.
- **Phase 2:** Master module (products with Brand, Excel import/export).
- **Phase 3:** Tickets Kanban board (drag tickets between status columns, assignee stack at top).
- **Phase 4:** Quote module with Section hierarchy + cascading Brand -> Category -> Product picker + PDF export.
- **Phase 5:** Dashboard KPIs + charts.
- **Phase 6:** Supabase (auth, real persistence, React Query, RLS with role checks).
- **Phase 7:** User Management module.
- **Additive (post-Phase 7):** Projects Kanban board (sales-to-delivery pipeline, drag projects between stage columns, stage-change history log, optional linked Quote). Modeled directly on the Phase 3 Tickets board's components/patterns; not part of the original 7-phase sequence, added as its own sibling module.
- **Additive (post-Phase 7):** Per-record chat on both Tickets (`TicketPanel`) and Projects (`ProjectPanel`, under a Details/Chat tab switcher) — reply, forward-to-another-record-of-the-same-type, delete-for-me (soft delete), attachments of any type (photos, video, audio, PDF, Excel/Word/PowerPoint, zip…, up to 100 MB each, several at once, paste-to-attach) uploaded **straight from the browser to Cloudflare R2** via a presigned PUT link from `/api/chat/upload` (`lib/chatUpload.ts`, `lib/r2.ts` — SigV4 signed by hand, no SDK; env `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL`; the bucket needs a CORS rule allowing PUT from the app's origins; `useChatAttachments`) — never through our own route, which Vercel caps at ~4.5 MB; they render as a photo grid with lightbox, inline video/audio players and typed file cards (`components/chat/AttachmentList.tsx`, `lib/utils/attachments.ts`); the feed sits on the pale live backdrop `ChatBackdrop`, @mention autocomplete, in-panel search with highlighting, avatar + sender name per message. Backed by `ticket_messages` / `project_messages` tables (same shape) and `/api/{tickets,projects}/[id]/messages*` routes. Forwarding does not cross module boundaries (a ticket message can only forward to another ticket, a project message only to another project). **Who hears about a message** (`lib/api/chatNotify.ts`, called from both message POST routes): everyone `@Full Name`-mentioned gets a "mentioned you" notification; the record's assignee (matched by name — `assigned` stores a name) plus everyone who has posted in that chat gets a "new message" notification; never the sender, never twice. Notifications link to `/crm?open=<id>` / `/tickets?open=<id>`, which open that record's chat. **Unread badges** on CRM cards come from `project_message_reads` (per user, per record): `GET /api/projects/unread` counts others' messages since your last read, only on records you follow (assignee, posted, opened before, or mentioned); the open chat marks itself read via `POST /api/projects/[id]/messages/read`. Message delete is "Delete" (soft delete for everyone). **Ticket chats have the same unread badges** (`ticket_message_reads`, `GET /api/tickets/unread`, `POST /api/tickets/[id]/messages/read`, `useTicketUnread`). Sending, editing and deleting a message — and the files on it — are written to the audit log (`lib/api/chatAudit.ts`, entity `message`; ticket chats under CRM, CRM-record chats under Projects).
- **Additive (post-Phase 7):** Inventory & Procurement — stock tracking, deal confirmation, vendor POs. Rules:
  - Products carry `physical_stock` and `min_buffer`. **Accepting a quote takes its products out of `physical_stock` at once** (there is no reserve-then-ship step). On `inventory_allocations`, `shipped_qty` = units already taken; qty − shipped_qty (status `Reserved`) = units still **waiting for stock**, summed as `allocated`, never stored. Available = physical − allocated (negative = accepted orders are short).
  - **All stock maths lives in `lib/utils/inventory.ts`** (`stockStatus`, `splitReadyBackordered`); loaders in `lib/inventoryDb.ts`. Never recompute stock in a component. Self-check: `node db/check-inventory.mts`.
  - Reorder: triggered when available < min buffer. Suggested = ceil(shortage + buffer gap + 0.5 × units on Draft/Sent quotes − incoming), never below 0. Incoming = outstanding units on `Issued`/`Partially Received` POs only (a Draft PO is not incoming).
  - **Accept = confirm.** Marking a quote Accepted (Quote page) and Confirm (CRM) both run `acceptDeal()` in `lib/dealStock.ts`: quote Accepted, CRM record confirmed (the one linked to the quote; else the customer's open record with no quote, if they have exactly one before Install; else a new one at Confirm Order, assigned to whoever accepted), products taken once. A shortage doesn't block it: missing units wait and `fillWaitingOrders()` takes them, first accepted first served, whenever stock is added (delivery, Adjust stock, a returned order) — call it after any new way of adding stock.
  - **Low stock only warns, never blocks.** The quote form and the Accept / Confirm popups show `StockWarnings` (`useQuoteStockWarnings()`, maths in `quoteStockWarnings()`): red when a quote needs more than is available, orange when it leaves a product under its minimum level. Changing stock or a minimum warns the same way. A product with no minimum (0) gets no low warning.
  - While accepted, a quote's products and quantities are locked. Moving it off Accepted, or cancelling the CRM record, returns everything taken (`returnDealStock()`, an ADJUST movement) and un-confirms the record; cancelling also marks the quote Rejected. Once the record is at Install or later, the quote must stay Accepted and cancelling returns nothing; reopening such a record to an earlier stage clears its confirmation, so the installed products never come back to stock. Accepted quotes **imported from Excel** are past deals and never touch stock.
  - Stock changes happen only inside `withTransaction()` (`lib/db.ts`, Pool + `SELECT … FOR UPDATE`; the Neon HTTP `sql` client cannot lock) and each writes a `stock_movements` row (GRN / SHIP / ADJUST). Audit module: `Inventory`.
  - One PO per brand (brand = vendor). Receiving over the ordered quantity is allowed and noted in the audit log; a partially received PO can be closed short.
  - A PO that never moved stock — a **Draft**, or a **Cancelled** one with nothing received — can be deleted from the Vendor POs tab (`DELETE /api/procurement/pos/[id]`, audited). Issued and received POs are kept as the record. A product can't be deleted while a PO, order or kit still references it: the products API names each one (`whyKept()`), and the Master File offers to **archive** it instead (status `Inactive`, hidden from the list by default, new quotes and kits). Units in stock and stock history block it too (`useDeleteProduct()`).
- **Additive (post-Phase 7):** Notification bell panel — two parts. **Needs attention** (`useAttention()` in `lib/hooks/useAttention.ts`) is live counts of work waiting on the signed-in user, one row per kind of work (pending complaints, tasks to do, tasks to check, unread CRM chats, open tickets, quotes to follow up, items to reorder, and new audit entries for admins), each a shortcut to its page; counts are derived from data the app already holds or polls, never stored, and the headline total leaves out audit entries. Below it, the **notification feed** has filter chips (All, Unread, then only the modules present). A notification's module is read from its `href` (`notificationModule()` in `lib/utils/notifications.ts`), so any new notification should pass an `href` to its module's page. **Who gets notified** (helpers in `lib/api/notifications.ts`): a ticket or CRM record **assigned** to someone (new or reassigned) tells that person; a ticket or record **moving status/stage** tells its assignee; **Confirm** in the CRM tells the assignee and sends the same quote-accepted alert as the Quote page (`notifyQuoteStatus`); **receiving a PO delivery** tells whoever raised the PO. The person who made the change is never notified. Links use `?open=<id>`.
- **Additive (post-Phase 7):** Audit Log — an append-only `audit_logs` table records every meaningful create/update/delete/import/export/status-change/stage-change/login/logout/role-change across Master, CRM (Tickets), Quote, Projects, User Management, and Auth. Logged via `logAction()` in `/lib/api/audit.ts`, called directly from each mutating API route right after its DB write (no separate data-access layer — this app has none, so the logger is the one new shared piece, not a new architectural layer). The `/audit` page (Super Admin/Admin only, gated in middleware via the session cookie's embedded role, and again server-side via `can(role, "viewAuditLog")` on every read route) supports filtering, search, cursor-paginated infinite scroll, a detail modal with before/after diffs, and CSV export (`can(role, "exportAuditLog")`, Super Admin only). The Dashboard's "Recent activity" card and the notification panel's unread-count row both read live from this table for Super Admin/Admin; Purchase users see the original ticket/quote-derived activity feed instead, since Purchase users cannot access the audit log itself.

Do not build features from a later phase during an earlier one. If a prompt asks for something out of phase, flag it back to the user.

---

## Business context (for realistic seed data and copy)

- Company is Melbourne-based, Australian Made certified.
- Products are Australian-manufactured hardware (own brand "Infinite AUS") plus resold Unifi network gear.
- Customer types served (not a tracked field — tickets are classified by `category` instead): Residential (homes), Hospitality (hotels/resorts/serviced apartments), Government / Council (public buildings, council infrastructure), Retail (shopfronts, shopping centers), Healthcare / Aged Care (sensors, access control, emergency call systems), Industrial (factories, warehousing, offices).
- Typical products: dimmers, HVAC controllers, garage door controllers, curtain motors, smart locks, cameras, access control, WiFi access points, VoIP phones, sensors.
- Support team names for seed data: Priya, Arjun, Neha, Rohan, Sam.
- Contact names in seed tickets: mix Indian and Australian names for realism.
- Brand naming rule: the clean brand list is: Infinite AUS, Automation Products, Electrical Product, Unifi. Products imported under the Unifi brand keep `brand: "Unifi"` — their sub-line (Wifi, Camera, Video Door Phone, Sensors & Alarms, Advance Hosting, Managed VoIP) is the **category**, not the brand. If the source brand column has a "Unifi " prefix followed by more text (e.g. "Unifi Wifi"), strip the prefix down to "Unifi".
- Excel import in Master must auto-normalize brand names: strip a leading "Unifi " prefix down to "Unifi", trim trailing/leading whitespace, and correct known source typos ("Alarams" -> "Alarms"). This applies to every Excel import going forward, not just the initial seed.

---

## When in doubt

- Ask before installing a new npm package.
- Ask before deviating from DESIGN_SYSTEM.md.
- Ask before changing the folder structure or the role matrix above.
- Ask before adding authentication or backend logic outside Phase 6.
- Keep the UI light, calm, and premium.

---

## Global search and "open this record" links

- The header search (`components/layout/SearchPanel.tsx`) covers CRM records, complaints, tasks, customers, quotes, products, kits, vendor POs and (admins) users, and a result opens **that record**, not just its page.
- Every page opens a record from `?open=<id>`: CRM, Tickets, Complaints and Tasks read it themselves; Quote (view), Customers (detail panel), Master File (edit), Kits (edit), Users (edit) and Procurement (Vendor POs tab) use `useOpenParam()` in `lib/hooks/useOpenParam.ts`. Search fires the `ia:open` event when the result is on the page you're already on. New list pages should do the same.
- Every list page has an **Export** (Excel) button, using `exportSheet()` in `lib/utils/tableExport.ts` for new ones: Complaints, Tasks, Users, and the Procurement Stock, Reorder queue and Vendor POs tables as well as the older ones.
