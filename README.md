# AppelloPOS — Porcelain Precision

A fast, local-first **Restaurant Point of Sale (POS), Kitchen Order Ticket (KOT) Display, and Owner Backoffice** web application built with React, TypeScript, Tailwind CSS v4, and Vitest.

Designed around the **Porcelain Precision** UI system (`#F6F8FB` canvas, crisp `1px` borders, `Plus Jakarta Sans` + tabular `JetBrains Mono`), AppelloPOS is engineered for high-volume Indian restaurant counter operations (**Saffron Table · Bengaluru** sample outlet) with integer-paise financial math, GST (CGST + SGST) billing, split multi-tender collection, 80 mm / 58 mm thermal receipt previews, bulk CSV/Excel menu import, and multi-sheet Excel sales reporting.

![AppelloPOS Floor Plan](docs/screenshots/01-floor-plan.png)

---

## Table of Contents

- [Core Highlights](#core-highlights)
- [Output Snapshots](#output-snapshots)
- [Demo Staff PINs & Role Permissions](#demo-staff-pins--role-permissions)
- [Keyboard Shortcuts](#keyboard-shortcuts)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [CSV / Excel Menu Import & Report Exports](#csv--excel-menu-import--report-exports)
- [Getting Started](#getting-started)
- [Architecture & Financial Invariants](#architecture--financial-invariants)

---

## Core Highlights

### Front-of-House POS & Table Management
- **50-Table Multi-Section Floor Plan:** Pre-configured sections (*Family*, *AC*, *First Floor*, *General*, *VIP*) with per-table seat counts, live section filters, and color-coded status cards (*Available*, *Occupied*, *Bill ready*).
- **Unified Service Channels:** Switch seamlessly between **Dine-In**, **+ Quick Takeaway** (`F2`), and **New Delivery** (`F3` drawer with customer name, phone, and delivery address), plus a live **Pickups & Deliveries** resume rail.
- **Optimistic Menu Workbench:** Category & *Favourites* tabs, *Veg only* filter, instant dish search (`/` or `⌘K`, `Enter` adds top match), 1-tap direct-price steppers, inline portion/size variant buttons (*Half*, *Full*, or custom sizes), and ★ Favourite pinning.
- **Coursing & Table Operations:** Hold/Fire toggles per unsent item, guest count cycling, live **Move table** transfer across free tables, inline `%` or `₹` order discounts, and automatic release of empty unbilled orders.

### Billing, Split Tenders & Thermal Receipts
- **Direct & Split Collection Modes:** Accept full or partial **Cash** (with `Exact` and quick-denomination pills + live change calculation), **UPI**, or **Card** tenders — or split a single check across **Cash + UPI + Card** simultaneously with 1-tap `Fill rest` reconciliation.
- **Immutable Bills & Cancellation Audit:** Generating a bill locks an immutable `BillSnapshot` with sequential statutory tax invoice numbers (`ST/26-27/00882`, etc.). Unpaid bills can be cancelled with a mandatory reason while retaining the cancelled bill number for audit.
- **80 mm / 58 mm Thermal Paper Receipt Preview:** Scalloped thermal receipt preview featuring outlet address, optional 14-digit FSSAI license, GSTIN, Tax Invoice number, CGST/SGST breakdown, payment tender summary, custom footer note, and print support (`@media print`).

### Kitchen Display / KOT Operations
- **Dispatch & Cancellation KOTs:** Sends only newly added, non-held items on `Send new → KOT` (`F4`). Cancelling a previously dispatched item requires a reason and generates an explicit red-flagged `CANCELLATION` KOT without mutating earlier tickets.
- **Live Kitchen Queue:** Color-coded elapsed timers (`<8m` green, `8–14m` amber, `15m+` red), interactive per-dish completion checkboxes with strikethrough, `All prepped · Bump ticket ✓` (with Undo toast), `Retry print · same KOT` on offline failures, and `Reprint · marked DUPLICATE`.
- **Direct Billing Toggle:** Kitchen / KOT workflows can be disabled in Settings for counter-service outlets that bill directly from the cart.

### Owner Backoffice, Analytics & Settings
- **Orders Service Ledger & Owner Refunds:** Searchable order history across statuses (*Open*, *Awaiting payment*, *Completed*, *Cancelled*), full item/payment/activity inspector, and **Owner-only partial or full refunds** capped at remaining refundable balance.
- **Menu Management + Bulk Spreadsheet Import:** Create/edit dishes, toggle 86'd availability (`Available` / `Unavailable` with Undo), manage categories, and bulk import `.csv`, `.xlsx`, or `.xls` sheets with row-level `Create new` / `Update existing` / `Error` preview.
- **Reports & Multi-Sheet Excel Exports:** Analyze *Today*, *7 Days*, *This Month*, or *Custom* date ranges with KPI comparisons, dynamic sales bar charts, channel share, tender collections, *Top 5 dishes today*, *Cancellations & discounts audit*, CSV exports, and 3-sheet `.xlsx` workbooks.
- **Local-First Persistence & JSON Backups:** All state persists automatically to `localStorage` (`appellopos_local_state_v1`), with full JSON backup export/restore, sample-order clearing for live counter deployment, and factory reset.

---

## Output Snapshots

### 1. Floor Plan & Active Channels (`PosHomeView`)
Live 50-table floor plan with section tabs, status badges (*Available*, *Occupied*, *Bill ready*), Quick Takeaway / Delivery actions, and active Pickups & Deliveries rail.

![Floor Plan](docs/screenshots/01-floor-plan.png)

---

### 2. Menu Workbench & Live Ticket (`MenuWorkbenchView`)
Split-pane order entry with *Favourites* default filter, Veg/Non-Veg indicators, inline `Half` / `Full` variant pills, `Sent ×N` badges, `Hold` / `Fire` controls, inline 10% discount, and GST calculation (`₹567.00` total on `T07 · #1042`).

![Menu Workbench](docs/screenshots/02-menu-workbench.png)

---

### 3. Direct Cash Collection & Change Calculator (`BillingView`)
Direct tender collection supporting `Cash`, `UPI`, and `Card`, featuring smart quick-denomination pills (`Exact`, `₹1,000`, `₹2,000`) and real-time change calculation (`₹265.00`).

![Direct Cash Billing](docs/screenshots/03-billing-cash.png)

---

### 4. Multi-Tender Split Collection (`BillingView`)
Split check mode dividing balance across Cash (`₹300`), UPI (`₹435`), and Card with 1-tap `Fill rest` and `Balanced ✓` status.

![Split Payment](docs/screenshots/04-billing-split.png)

---

### 5. Settled Order & 80 mm Thermal Receipt (`BillingView`)
Instant settlement confirmation (`Paid in full · ₹735.00`) paired with an 80 mm thermal paper receipt preview including GSTIN, Tax Invoice number, CGST/SGST split, and tender summary.

![Thermal Receipt Preview](docs/screenshots/05-thermal-receipt.png)

---

### 6. Kitchen / KOT Display Board (`KitchenKotView`)
Active KOT cards showing `Pending`, `Failed` (`CANCELLATION` KOT), and `Printed` states, elapsed timers, per-line prep checkboxes with strikethrough, duplicate reprint, and ticket bumping.

![Kitchen KOT Board](docs/screenshots/06-kitchen-kot.png)

---

### 7. Fast 4-Digit Staff PIN Switcher & Counter Lock (`PinSwitchModal`)
Keyboard- and touch-friendly 4-digit PIN pad for rapid cashier switching or locking the terminal (`Alt+L`) with background shell isolation (`inert`).

![PIN Switcher Modal](docs/screenshots/07-pin-switcher.png)

---

### 8. Orders Service Ledger & Owner-Only Refund (`OrdersView`)
Filterable operational ledger paired with an Order Inspector showing items, KOT status, payments, activity timeline, thermal receipt jump, and Owner-restricted refund controls.

![Orders Service Ledger](docs/screenshots/08-orders-ledger.png)

---

### 9. Menu Management & Bulk Spreadsheet Import (`MenuManagementView`)
Catalog editor with search, dietary/category filters, inline ★ Favourites, 1-click availability (86) toggling, and `.csv` / `.xlsx` / `.xls` bulk menu importer with downloadable templates.

![Menu Management](docs/screenshots/09-menu-management.png)

![Import CSV / Excel Modal](docs/screenshots/10-menu-import-modal.png)

---

### 10. Owner Reports & Analytics (`OwnerReportsView`)
Live sales KPIs with day-over-day comparison, hourly/period sales bar chart, order-type channel mix, Cash/UPI/Card collections, GST totals, discounts/refunds summary, and Excel/CSV export dialog.

![Owner Reports](docs/screenshots/11-owner-reports.png)

---

### 11. Settings Workspace (`SettingsView`)
Grouped split settings panel covering *Restaurant* (outlet, FSSAI, receipt footer), *Tax & GST*, *Kitchen & Printers*, *Staff & PINs*, *Table sections*, *Backup & Data*, and *Legal & License*.

![Settings Workspace](docs/screenshots/12-settings-restaurant.png)

---

## Demo Staff PINs & Role Permissions

| Staff Member | Role | PIN | Default Terminal | Permissions |
| :--- | :--- | :---: | :--- | :--- |
| **Priya Nair** | Cashier | `1111` | Counter 01 | POS Floor Plan, Order Taking, KOT Dispatch, Billing & Split Collection, Orders Ledger |
| **Rohan Shah** | Cashier | `2222` | Counter 02 | POS Floor Plan, Order Taking, KOT Dispatch, Billing & Split Collection, Orders Ledger |
| **Ananya Rao** | Owner | `9999` | Counter 01 | Full Cashier access + **Menu**, **Reports**, **Settings**, and **Owner-Only Refunds** |

> [!TIP]
> The app starts signed in as **Priya Nair (Cashier)**. Click **Switch** in the bottom-left sidebar (or press `Alt+L`) and enter `9999` to unlock the **Owner Workspace**.

---

## Keyboard Shortcuts

| Scope | Shortcut | Action |
| :--- | :--- | :--- |
| **Global Navigation** | `Alt + 1` | Open **POS** (Floor plan) |
| **Global Navigation** | `Alt + 2` | Open **Orders** |
| **Global Navigation** | `Alt + 3` | Open **Kitchen / KOT** (when KOT is enabled) |
| **Global Navigation (Owner)** | `Alt + 4` / `Alt + 5` / `Alt + 6` | Open **Menu** / **Reports** / **Settings** |
| **Security** | `Alt + L` | Lock counter (opens PIN lock dialog) |
| **Floor Plan** | `F2` / `F3` | Start Quick Takeaway / Open New Delivery drawer |
| **Menu / Orders / Menu Mgmt** | `/` or `Ctrl/Cmd + K` | Focus search bar (zero-leak `/` capture) |
| **Menu Workbench Search** | `Enter` | Add top matching available dish & clear search |
| **Menu Workbench** | `F4` | Send new unsent items to Kitchen (KOT) |
| **Menu Workbench** | `Ctrl/Cmd + Enter` or `F8` | Generate bill & proceed to Billing |
| **Billing** | `Enter` | Submit Direct payment (or `Done · Next order` on settled receipt) |
| **Orders Ledger** | `↑` / `↓` and `Enter` | Select order in ledger / Open selected order |
| **Settings** | `Ctrl/Cmd + S` | Save unsaved settings changes |
| **Modals / Drawers** | `Esc` | Close active modal or drawer |

---

## Tech Stack

- **UI Framework:** React `19.1` + React DOM `19.1`
- **Language:** TypeScript `5.8` (`strict: true`)
- **Build Tool:** Vite `7.3` (`@vitejs/plugin-react`)
- **Styling:** Tailwind CSS `4.1` (`@tailwindcss/vite`, `@theme` tokens)
- **Icons:** `lucide-react` `0.511`
- **Spreadsheets:** SheetJS `xlsx` `0.18.5` (lazy-loaded on demand for import/export)
- **Utilities:** `clsx`, `tailwind-merge`
- **Unit Testing:** Vitest `3.2`

---

## Project Structure

```text
pos_project/
├── docs/
│   └── screenshots/                # Verified UI output snapshots referenced by README
├── index.html                      # Document shell & Google Fonts (Plus Jakarta Sans, JetBrains Mono)
├── package.json                    # Scripts and dependencies (appello-pos)
├── tsconfig.json                   # Strict TypeScript config with @/* path alias
├── vite.config.ts                  # Vite + React + Tailwind v4 configuration
└── src/
    ├── App.tsx                     # Root PosProvider + AppShell + view router
    ├── main.tsx                    # React 19 entrypoint
    ├── index.css                   # Theme tokens, tabular-nums helpers, @media print rules
    ├── types/
    │   └── pos.ts                  # Domain interfaces (Order, KotTicket, BillSnapshot, TaxConfig, etc.)
    ├── data/
    │   └── mockRestaurant.ts       # Seed outlet (Saffron Table), 50 tables, 22 dishes, orders, 45d history
    ├── store/
    │   └── posStore.tsx            # Centralized React Context state + localStorage persistence & backup
    ├── lib/
    │   ├── pricing.ts              # Integer-paise cart, GST (Exclusive/Inclusive), split & INR formatters
    │   ├── pricing.test.ts         # Vitest suite covering pricing, splits, import, and Excel/CSV exports
    │   ├── keyboard.ts             # Zero-leak `/` and `Ctrl/Cmd+K` search shortcut hook
    │   ├── menuImport.ts           # SheetJS CSV/XLS/XLSX menu parser & sample template generator
    │   └── reports.ts              # Date-range aggregator, CSV builders & 3-sheet Excel workbook generator
    └── components/
        ├── ui/Primitives.tsx       # Button, Panel, StatusBadge, VegIndicator, GuidanceCallout
        ├── layout/
        │   ├── AppShell.tsx        # Responsive sidebar, top operational bar, mobile nav & toast bar
        │   └── PinSwitchModal.tsx  # 4-digit PIN lock/switcher modal with Terms & License dialog
        ├── pos/
        │   ├── PosHomeView.tsx     # Floor plan, section filters, Pickups & Deliveries, Delivery drawer
        │   ├── MenuWorkbenchView.tsx # 2-pane menu grid, Favourites, sticky Current order & KOT/Bill actions
        │   └── BillingView.tsx     # Direct/Split collection, bill cancellation & 80mm thermal receipt
        ├── kot/
        │   └── KitchenKotView.tsx  # Active KOT cards, elapsed timers, prep checkboxes & ticket history
        ├── orders/
        │   └── OrdersView.tsx      # Searchable orders ledger, order inspector & Owner-only refund panel
        └── owner/
            ├── MenuManagementView.tsx # Menu CRUD, categories, Favourites, 86 toggle & CSV/Excel import modal
            ├── OwnerReportsView.tsx   # Sales KPIs, charts, Top 5 dishes, audit & Day/Month/Custom export
            └── SettingsView.tsx       # 7-section grouped settings, table seat editor & JSON backup/reset
```

---

## CSV / Excel Menu Import & Report Exports

### Bulk Menu Import (`src/lib/menuImport.ts`)
Upload `.csv`, `.xlsx`, or `.xls` spreadsheets from **Menu → Import CSV / Excel**:
- **Matching:** Existing dish names (case-insensitive) trigger an `UPDATE`; new dish names trigger `CREATE`; missing names or negative prices flag row-level `ERROR` validation in the preview table.
- **Supported Columns:**
  - `Item Name` *(required)*, `Category`, `Veg / Non-Veg`, `Favourite` (`Yes`/`No`), `Available` (`Yes`/`No`), `Description`
  - **Single price:** `Price`
  - **Portion / Size variants:** Any column ending in `Price` or `Rate` (e.g., `Quarter Price`, `Half Price`, `Full Price`, `Large Price`), or legacy `Variants` (`Half:180 | Full:280`).
- Built-in **Sample CSV** and **Sample Excel** template downloads are available right inside the import modal and `?` guide.

### Sales & GST Exports (`src/lib/reports.ts`)
From **Reports → Export**, choose **Single Day**, **Month**, or **Custom Range**:
- **CSV Export:** UTF-8 BOM-encoded `Daily Summary` or itemized `Orders & Bills` register.
- **Excel (`.xlsx`) Export:** Structured 3-sheet workbook containing `Summary`, `Daily Breakdown`, and `Orders & Bills`.

---

## Getting Started

### Prerequisites
- **Node.js** `>= 18` (tested on Node + npm)

### Installation & Local Development

```bash
# 1. Install dependencies
npm install

# 2. Start the Vite development server
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`).

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts Vite development server with hot module replacement |
| `npm test` | Runs the Vitest unit test suite (`src/lib/pricing.test.ts`) |
| `npm run build` | Type-checks with `tsc -b` and builds production bundle into `dist/` |
| `npm run preview` | Serves the production build locally for verification |

---

## Architecture & Financial Invariants

1. **Integer Paise Arithmetic:** All prices, discounts, taxes, and payment amounts are stored and calculated in integer paise (`100` paise = `₹1.00`), preventing floating-point drift across line items and split checks.
2. **Exclusive & Inclusive GST Math:** `calculateOrderPricing` supports both `EXCLUSIVE` GST (added on top of net taxable value) and `INCLUSIVE` GST (extracted cleanly from menu prices while splitting integer paise between CGST and SGST without losing a single paisa).
3. **Penny-Exact Split Checks:** `splitEquallyPaise` and `calculateSplitChecks` allocate remainder paise deterministically so split sub-checks always sum to the exact master bill total.
4. **Immutable Bill & Order Snapshots:** Items added to an order capture their unit prices and variant labels at order time; future menu edits affect new selections only. Paid orders preserve original bills, and owner refunds are recorded as separate `RefundRecord` entries.
