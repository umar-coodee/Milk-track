# MilkTrack — Product Design System & Google Stitch Specification

> **Usage Instruction for Google Stitch:** Paste Section 1 (Global Style Tokens) as project context, then generate Screens 1–8 sequentially using each exact mobile frame prompt (`390×844` primary frame, responsive up to `1280px` desktop container).

---

## 1. Global Design System Tokens

### Visual Direction & Tone
- **Aesthetic:** Crisp, calm "Ledger Utility" — daylight-legible high contrast designed for outdoor morning sunlight use on budget Android phones. Think modern fintech ledger meets clean pocket register (no dark-neon clutter, no glassmorphism blur).
- **Primary Layout:** Mobile-first (`390×844` px, centered `max-w-md` shell on desktop for vendor Run Sheet; expanded `max-w-5xl` grid on `/reports` and `/bills`).

### Color Palette (Tailwind Config)
| Token | Hex | Usage |
|---|---|---|
| `brand-primary` | `#0F766E` | Deep Fresh Teal — primary buttons, active nav, header accents |
| `brand-primary-hover` | `#115E59` | Pressed/hover primary states |
| `brand-soft` | `#CCFBF1` | Active shift chips, selected row tint |
| `canvas-bg` | `#F8FAFC` | Slate-50 page background |
| `surface-card` | `#FFFFFF` | Card, modal, row surface |
| `border-subtle` | `#E2E8F0` | Hairline dividers & card borders |
| `text-primary` | `#0F172A` | Slate-900 headings, PKR totals, household names |
| `text-secondary` | `#475569` | Slate-600 labels, route subtitles, quantities |
| `status-delivered` | `#16A34A` (`#DCFCE7` bg) | Delivered check button & calendar cell |
| `status-skipped` | `#DC2626` (`#FEE2E2` bg) | Skipped customer/vendor badge & X button |
| `status-paused` | `#D97706` (`#FEF3C7` bg) | Vacation pause badge & calendar cell |
| `status-pending` | `#64748B` (`#F1F5F9` bg) | Unlogged row awaiting tap |
| `status-extra` | `#2563EB` (`#DBEAFE` bg) | Adjusted / extra delivery badge |
| `whatsapp-green` | `#16A34A` / `#25D366` | WhatsApp share CTA exclusively |

### Typography
- **UI Sans:** `Inter` (weights `400, 500, 600, 700`) with `tabular-nums` (`font-variant-numeric: tabular-nums`) on **all** PKR totals, quantities, and dates.
- **Urdu Receipt Font (lazy-loaded on `/receipt` & `/c/[token]`):** `Noto Nastaliq Urdu` (fallback system Urdu) with `line-height: 2.0`.
- **Scale:** Page Title `20px / 700`, Section Header `16px / 600`, Body/Row Name `15px / 600`, Meta/Qty `13px / 500`, Pill Label `11px / 600` uppercase tracking.

### Geometry & Elevation
- Cards & Rows: `rounded-2xl` (`16px`), `1px solid #E2E8F0`, minimal shadow `0 1px 2px rgba(15,23,42,0.04)`.
- Action Buttons: `min-h-[44px] min-w-[44px] rounded-xl` (thumb-friendly outdoor targets).
- Bottom Sheet Modals: `rounded-t-3xl` with drag handle pill (`36×4px`).

### Persistent Mobile Bottom Navigation (Vendor App)
5 icons, fixed bottom (`64px` height + safe-area inset), `#FFFFFF` bg, `#E2E8F0` top border:
1. **Today** (`/today`) — ClipboardCheck icon
2. **Customers** (`/customers`) — Users icon
3. **Bills** (`/bills`) — ReceiptText icon
4. **Reports** (`/reports`) — BarChart3 icon
5. **More** (`/settings`) — SlidersHorizontal icon (Products, Prices, Routes, Disputes, n8n)

---

## 2. Screen-by-Screen Google Stitch Prompts

### Screen 1: Vendor Auth & Demo Entry (`/login`)
> **Stitch Prompt:** Design a clean mobile-first login screen (`390×844`) on a `#F8FAFC` background for "MilkTrack — Daily Milk, Water & Newspaper Ledger". Centered white rounded-2xl card with a minimalist teal (`#0F766E`) milk-drop + checkmark logo mark. Email and password inputs (`44px` height, `rounded-xl`), primary teal button "Sign In", secondary outline button "Continue with Google", and subtle link "Send Magic Link". Below the card, place a highlighted soft-teal banner card with a bold CTA button "Try Interactive Demo (12 Sample Houses)" so judges can explore instantly. Zero clutter, crisp Inter typography, high contrast.

### Screen 2: 3-Step Onboarding Wizard (`/onboarding`)
> **Stitch Prompt:** Design Step 2 of 3 in a mobile onboarding flow (`390×844`) for MilkTrack. Top progress bar showing 2 of 3 teal segments. Heading: "Your Delivery Catalog". Subtitle: "Pick what you deliver. Edit prices anytime—mid-month changes never break past bills." Three selectable white rounded-2xl cards with teal checkmarks: (1) "Fresh Buffalo Milk" — `PKR 220 / L` — chip `Twice Daily` — stepper `0.5 L`; (2) "19L Filtered Water" — `PKR 150 / bottle` — chip `On Demand` — tag `Track Empties`; (3) "Daily Newspaper" — `PKR 40 / copy` — chip `Morning`. Below: dashed outline button "+ Add Custom Product (Yogurt, Eggs...)". Sticky bottom bar with "Back" text link and full-width teal button "Save & Add Households".

### Screen 3: Today's Run Sheet — Primary 1-Tap Screen (`/today`)
> **Stitch Prompt:** Design the hero mobile app screen (`390×844`) for MilkTrack's "Today's Run Sheet". Sticky white header showing "Sunday, Dec 20" with left/right date arrows, a small green pill "Synced", and segmented pill toggle "Morning | Evening". Below header: a compact teal progress bar card reading "18 of 25 Logged" with tabular numbers and horizontal scrollable filter chips: "All (25)", "Pending (7)", "Skipped (2)", "Disputed (1)". Main list grouped under collapsible route header "Block A — DHA Route (12 stops)". Each white rounded-2xl household row shows stop badge `#01`, bold name "House 14-B • Tariq Mahmood", subtitle chips "1.5 L Milk • 19L Water", subtle yellow tag when paused or blue tag "+0.5 L Extra", and right-side thumb buttons: large green circular/rounded Check (`44×44px`, `#16A34A` when delivered, soft tint when pending) and red X button (`44×44px`, Skip). Bottom-right floating action button in teal: "Mark 7 Remaining Delivered" above the 5-tab bottom navigation bar.

### Screen 4: Row Adjustment & `+ Extra` Bottom Sheet (Overlay on `/today`)
> **Stitch Prompt:** Design a mobile bottom sheet modal (`390×520`) sliding over the dimmed MilkTrack Today screen. Handle bar at top, header "House 14-B • Dec 20 Morning". Section 1: "Fresh Buffalo Milk (PKR 240/L)" with large minus/plus stepper buttons flanking `1.5 L`, quick-tap chips `0.5`, `1`, `1.5`, `2`, `2.5`, and status selector pills (`Delivered`, `Cust. Skip`, `Vendor Skip`). Section 2: "19L Filtered Water" showing `Bottles Delivered: 1`, `Empties Returned: 1`, and badge "Empty Balance: 1 due". Section 3: soft-blue button "+ Add One-Off Item (e.g. Yogurt, Extra Milk)". Optional short note field. Sticky teal footer button "Save Entry".

### Screen 5: Customers & Product Pricing Drawer (`/customers` & `/settings/products`)
> **Stitch Prompt:** Design a mobile screen (`390×844`) for MilkTrack "Products & Rate History". Card for "Fresh Buffalo Milk" showing active rate `PKR 240.00 / L` (effective Dec 15, 2026) and a muted previous rate row `PKR 220.00 / L` (Dec 1 – Dec 14, 2026) with lock icon "Locked for past logs". Prominent teal button "Schedule Price Change" opening fields for New Rate (`PKR`) and Effective From Date with helper info box: "Dates before Dec 15 stay billed at PKR 220/L automatically." Also show a second card for "19L Filtered Water • PKR 150 / bottle" with toggle badge "Returnable Empties Tracked".

### Screen 6: Monthly Bills Dashboard (`/bills`)
> **Stitch Prompt:** Design a mobile screen (`390×844`) for MilkTrack "December 2026 Bills". Top amber warning banner: "3 unresolved pending days before finalizing bills" with action button "Review". Three compact summary KPI cards in a row (tabular numerals): "Expected `PKR 128,400`", "Collected `PKR 74,200`", "Pending `PKR 54,200`". Scrollable list of household bill cards: each shows name "House 14-B • Tariq Mahmood", bill code `MT-202612-0042`, large total `PKR 11,170`, status pill (`Draft`, `Issued`, `Partial`, `Paid`, `Dispute`), and inline button row: "View Bill", green WhatsApp button "Share", and "Record Payment". Sticky bottom nav bar.

### Screen 7: Printable / PNG Receipt & WhatsApp Share Preview (`/bills/[id]`)
> **Stitch Prompt:** Design a mobile screen (`390×844`) displaying MilkTrack's itemized receipt preview card styled like a clean digital invoice (`360px` wide white card with dashed receipt dividers on `#F1F5F9` backdrop). Header: "Tariq Dairy & Water • Dec 2026", bill code `MT-202612-0042`, customer "House 14-B • Tariq Mahmood". Segmented language switcher above the card: "English | Roman Urdu | اردو". Itemized rate-split table: "Milk (Dec 1–14) 19.5 L × 220 = 4,290", "Milk (Dec 15–31) 24.5 L × 240 = 5,880", "19L Water 4 × 150 = 600", "Prev. Balance +500", "Credit (Dec 18) -100". Bold bottom total `PKR 11,170`. Footer shows "Empty Water Bottles Due: 1", "JazzCash / EasyPaisa: 0300-XXXXXXX", and small QR code labeled "Check Live Calendar". Bottom sticky bar: bright WhatsApp green button "Send on WhatsApp", outline button "Download PNG", icon button "Print".

### Screen 8: Customer No-Login Portal (`/c/[token]`)
> **Stitch Prompt:** Design a calm, trustworthy read-only mobile web page (`390×844`) for a household opening their private MilkTrack link (no login header, no bottom admin nav). Brand header: "Tariq Dairy & Water • House 14-B". Hero card showing December running estimate `PKR 11,170`, chip "1 Water Bottle Due", and sub-label "Updated today 7:15 AM". Clean 7-column monthly calendar grid (Mon–Sun) where each date cell is soft-colored (green Delivered, red Skipped, amber Vacation, blue Extra) with tiny qty text like `1.5L` inside. Tapping a day opens a detail drawer showing exact rate applied and a subtle button "Report Wrong Entry". Two bottom buttons: amber outline "Pause Delivery (Vacation)" and muted link "View Payment History".

---

## 3. Interaction & State Standards
- **Empty State:** Friendly line-art icon + 1 sentence + 1 action button (never blank white space).
- **Optimistic Taps:** Button turns green/red immediately; subtle bottom toast only on errors or offline queue (`Offline — 2 taps queued`).
- **Rate-Split Clarity:** Never hide mid-month price splits inside a single opaque average rate; always render two separate lines (`Dec 1–14` vs `Dec 15–31`).
- **RTL Isolation:** Only the Urdu receipt/bill preview container switches `dir="rtl"`; app chrome stays `dir="ltr"`.
