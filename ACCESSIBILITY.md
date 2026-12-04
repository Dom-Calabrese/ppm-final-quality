# Accessibility Evaluation: PPM Final Inspection & Packing

- **Standard:** WCAG 2.2, Level AA
- **App evaluated:** https://ppm-final-quality.vercel.app
- **Primary screens:** Screen 1, Production Orders (`/#/`), and Screen 2, Final Inspection & Packing (`/#/orders/4203`)
- **Tools:** WAVE browser extension (WebAIM); axe-core 4.10 automated scan (WCAG 2.0, 2.1 and 2.2 A/AA plus best practices) at desktop (1280px) and phone (375px) widths; a keyboard-only walk-through; manual review

Accessibility was designed in from the start (see section 4). This evaluation checks that work and corrects what it missed.

---

## C1. Initial evaluation (before corrections, 12/3/2026)

### WAVE results (desktop)
| Screen | Errors | Contrast errors | Alerts | Features | Structure | ARIA | AIM score |
|---|---|---|---|---|---|---|---|
| Screen 1, Production Orders | 0 | 0 | 0 | 4 | 25 | 13 | 10/10 |
| Screen 2, Order 4203 | 0 | 0 | 0 | 10 | 27 | 20 | 10/10 |

Screenshots (in `docs/accessibility/`): `wave-before-screen1.png` and `wave-before-screen2.png`. They were taken around 4:34 PM on 12/3/2026 on the pre-correction deployment (commit ec60ac0, before fix 7d7bc54). By then the database had been restored to the original ppm schema, and that old build read its data through views that no longer exist. So the screenshots show the app's error message instead of order data. The page structure WAVE checks is the same: header, navigation, skip link, headings, form labels and colors. WAVE again reported 0 errors, 0 contrast errors and 0 alerts (AIM 10/10) on both screens. The feature, structure and ARIA counts are lower than in the table above only because the data-driven parts (order table, unit list, inspection form) were not shown.

### axe-core results (live site)
| Screen / state | Desktop 1280px | Phone 375px |
|---|---|---|
| Screen 1, order list | 0 violations | 0 violations, **but the page scrolled sideways (787px wide)** |
| Screen 1, search error shown | 0 violations | 0 violations |
| Screen 2, order 4203 | 0 violations; 1 "needs review" | **1 serious violation: target-size (2.5.8)**; 1 "needs review" |
| Screen 2, Fail selected (defect list) | 0 violations; 1 "needs review" | 1 serious (target-size) |
| Screen 2, form errors shown | 0 violations; 1 "needs review" | 1 serious (target-size) |

### Manual keyboard check
I completed the primary workflow with the keyboard only: search → open order → fill in the inspection form → submit → pack. Every control was reachable and operable, and the focus outline was always visible. **One problem:** on page load, focus jumped to the page heading, so pressing Tab skipped the "Skip to main content" link and the main menu.

WAVE found **no** issues. The three problems below were found only by testing at phone width and by using the keyboard. This shows that a clean WAVE report does not by itself prove WCAG compliance.

---

## C2. Accessibility analysis and corrections

| Screen | Accessibility issue | Impact on user | WCAG criterion | Corrective action |
|---|---|---|---|---|
| Screen 2, Final Inspection & Packing (phone width) | The "← All production orders" link was only 21px tall, below the 24px minimum target size | People with tremors, limited dexterity, or large fingers on a touchscreen may miss the link or tap the wrong thing | **2.5.8 Target Size (Minimum)**, AA, new in WCAG 2.2 | Made the link a 44px-tall tap target (`display:inline-flex; min-height:44px`) |
| Screens 1 and 2 (phone width, or desktop zoomed to 400%) | The whole page scrolled sideways (787px of content on a 375px screen). Hidden screen-reader text inside the tables escaped the table's own scroll box | Low-vision users who zoom in, and phone users, must scroll in two directions to read each line, and can lose their place | **1.4.10 Reflow**, AA | Added `position:relative` to the table container, so the hidden text stays inside it. The page now fits at 375px, and only the data table scrolls, which WCAG allows for data tables |
| Screens 1 and 2 (on page load) | The script moved keyboard focus to the main heading when the page loaded, so Tab skipped the skip link and the main menu that come before it | Keyboard and screen-reader users start in the middle of the page. They can't reach the skip link or menu with Tab, and the reading order is confusing | **2.4.3 Focus Order**, A (also affects 2.4.1 Bypass Blocks) | Focus now moves to the heading **only after navigating between screens** inside the app. On a fresh load it starts at the top, so Tab goes skip link → menu → search |
| Screen 2 (items that needed no change) | axe asked for a manual contrast review of the "←" arrow in the back link | None. The arrow is decorative (`aria-hidden`) and uses the same color as the link text, which passes contrast at 6.7:1 | 1.4.3 Contrast (Minimum) | **No corrective action needed**, verified manually |

### WAVE items that need no corrective action
WAVE marks these with green and purple icons. They are informational, not errors, and they are intentional:
- **`tabindex="-1"` on each page's `<h1>`:** lets the app move focus to the heading after navigating, so screen-reader users hear the new page's name.
- **`aria-describedby` on inputs:** links each field to its hint and its error message.
- **`aria-current="page"`, `aria-label="Main"`, `role="status"`, `role="alert"`, `aria-labelledby`:** these mark the current menu item, name the navigation landmark, announce save and error messages, and label sections and table regions.
- **`tabindex="0"` on the table wrappers:** lets keyboard users scroll a wide table sideways with the arrow keys.

### Issues that could not be fully resolved, and limitations
- **Screen-reader testing:** structure and announcements were checked through the accessibility tree and ARIA live regions. The app has not been tested end-to-end with NVDA or JAWS. *(Optional: run NVDA, which is free, through one inspection and note the result here.)*
- **Data tables on narrow screens:** the order and unit tables scroll sideways **inside their own box** at 375px. WCAG 1.4.10 makes an exception for data tables, which need two-dimensional layout, so this is acceptable. The rest of the page reflows.
- **Automated tools cover part of WCAG:** criteria such as 3.3.3 Error Suggestion and 2.4.6 Headings and Labels were judged manually (see section 4).

---

## C3. Redeployment and re-evaluation (after, 12/3/2026)

The fixes were deployed to Vercel in two commits: `7d7bc54` (target size and reflow) and `734b642` (focus order).

**Regression check after the back-end change (12/3/2026).** The app was later changed so that the browser talks only to Vercel `/api` server functions instead of Supabase. Screens, markup, styles and messages were kept identical. The live site was re-scanned after that redeploy:
- axe found **0 violations** on every screen and state, at desktop and at 375px phone width.
- No sideways scrolling.
- The keyboard walk-through gave the same results: skip link → menu → search, the full inspection form, Inspect buttons moving focus to *Inspector*, and the orange focus outline on every control.

Nothing regressed.

| Check | Before | After |
|---|---|---|
| WAVE errors / contrast errors / alerts, Screen 1 | 0 / 0 / 0 (AIM 10/10) | **0 / 0 / 0 (AIM 10/10)** |
| WAVE errors / contrast errors / alerts, Screen 2 | 0 / 0 / 0 (AIM 10/10) | **0 / 0 / 0 (AIM 10/10)** |
| axe violations, all screens and states, desktop | 0 | 0 |
| axe violations, all screens and states, phone 375px | 1 serious type (target-size) on 3 Screen 2 states | **0** |
| Page width at 375px | 787px (scrolls sideways) | **375px (fits)** |
| Back-link tap target height | 21px | **44px** |
| First Tab press after page load | Search box (skip link and menu skipped) | **Skip link → menu → search** |
| Keyboard-only workflow | Completable | Completable, in logical order |

WAVE "after" screenshots of the live site, taken 12/3/2026 at 12:59 PM (in `docs/accessibility/`): `wave-after-screen1.png` and `wave-after-screen2.png`.

Phone-width before/after screenshots (in `docs/accessibility/`):
- `before-reflow-375px.png` and `after-reflow-375px.png`
- `before-target-size-375px.png` and `after-target-size-375px.png`

**Summary:** both screens passed WAVE with no errors before and after. Testing at phone width and with the keyboard found three real WCAG 2.2 AA problems that WAVE cannot detect: target size, reflow and focus order. All three are fixed and verified on the live site. No automated violations remain. What's left is manual screen-reader testing and the data-table side-scrolling that WCAG permits.

---

## 4. Accessibility built in during development

| WCAG criterion | How the app meets it |
|---|---|
| 1.1.1 Non-text content | Decorative symbols (✓, !, ←) are `aria-hidden`; the logo mark has text |
| 1.3.1 Info and relationships | Real `<label>` for every input; `<fieldset>`/`<legend>` for Pass/Fail and the defect list; tables with `<caption>` and `<th scope>`; `<dl>` for the order summary |
| 1.4.1 Use of color | Status badges always show text ("Failed – on hold"), and errors use text and icons, not color alone |
| 1.4.3 / 1.4.11 Contrast | Text at least 4.5:1 (body 15.6:1, muted 7.4:1, buttons 6.7:1); input borders and focus ring at least 3:1 |
| 2.1.1 Keyboard | Whole workflow works with Tab, Shift+Tab, arrows, Space and Enter; no mouse-only actions |
| 2.4.1 Bypass blocks | "Skip to main content" link |
| 2.4.2 Page titled | Tab title changes per screen, e.g. "Production order 4203 · PPM Final Inspection" |
| 2.4.6 Headings and labels | One `<h1>` per screen, `<h2>` per section; descriptive labels with "(required)" |
| 2.4.7 Focus visible | 3px orange focus outline on every control (light orange on the dark header) |
| 2.4.11 Focus not obscured | No sticky headers or overlays cover focused items |
| 3.1.1 Language of page | `<html lang="en">` |
| 3.3.1 Error identification | Errors appear in text next to the field, with `aria-invalid`; focus moves to the first problem |
| 3.3.2 Labels or instructions | Hints such as "For example 4201 or PPM-4201-001" are linked with `aria-describedby` |
| 3.3.3 Error suggestion | Messages say how to fix the problem, e.g. "Select one or more defect codes" |
| 3.3.4 Error prevention | Saves happen only through the app's server functions, which validate every input and rule before writing; the button is disabled while saving to prevent double submits |
| 4.1.2 Name, role, value | Native HTML controls; table buttons have full names, e.g. "Inspect unit PPM-4203-003" |
| 4.1.3 Status messages | Save confirmations in `role="status"` and errors in `role="alert"`, so screen readers announce them without moving focus |

---

## 5. Keyboard-only test checklist (primary workflow)

Put the mouse aside. Use **Tab** (forward), **Shift+Tab** (back), **arrow keys** (radio buttons and dropdowns), **Space** (checkboxes and buttons) and **Enter** (links and buttons).

| # | Step | Expected result | Result |
|---|---|---|---|
| K1 | Load https://ppm-final-quality.vercel.app and press **Tab** | "Skip to main content" appears at top left with an orange outline | Pass (12/3, automated walk-through) |
| K2 | Press **Tab** again | "Production orders" menu link is outlined | Pass |
| K3 | Press **Tab** | Search box is outlined | Pass |
| K4 | Type `PPM-4203-002` and press **Enter** | Order 4203 opens; focus is on the "Production order 4203" heading; the unit is pre-filled in the inspection form | Pass |
| K5 | **Tab** to *Unit barcode*, then **Tab** to *Inspector*, then **Down arrow** | An inspector is selected | Pass |
| K6 | **Tab** to *Result*, then **Right arrow** | "Fail" is selected and the defect checkboxes appear | Pass |
| K7 | **Tab** past the checkboxes without ticking any, to *Record inspection*, and press **Enter** | Red "Not saved" message; focus moves to the first defect checkbox; the error text is next to the list | Pass |
| K8 | Press **Space** on a checkbox, Tab to *Record inspection*, and press **Enter** | Green "Saved … FAILED" message *(this records real data, so do it only when demonstrating)* | Optional |
| K9 | **Tab** into the units table and press **Enter** (or **Space**) on an *Inspect* button | That unit's barcode fills the form, and focus jumps to *Inspector* | Pass |
| K10 | Press **Enter** on a *Pack* button (on a passed unit) | Barcode fills the pack form, and focus jumps to *Packer* | Pass (same mechanism as K9) |
| K11 | **Tab** to a wide table and use **Left/Right arrows** | The table scrolls sideways inside its box | *Confirm by hand (narrow the window first)* |
| K12 | Activate "← All production orders" | Returns to Screen 1, with focus on its heading | Pass |
| K13 | Throughout | The focus outline is always visible, never hidden behind anything, and the order follows the page from top to bottom | Pass |
