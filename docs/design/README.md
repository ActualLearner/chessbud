# ChessBud Frontend Design Mockups & UI Handover Guide

This folder contains complete, production-grade HTML & CSS mockups for every view in **ChessBud**.
These mockups serve as the visual and structural specification for implementing the frontend styles.

---

## 🎨 Design System Overview (`00-design-system.html`)

All mockups share a unified, dark-first chess palette tailored for focus and readability:
- **Base Canvas:** `#0f0f11` (Deep dark slate)
- **Surfaces / Cards:** `#18181b` with subtle 1px border `#27272a`
- **Raised Elements:** `#27272a` (inputs, buttons, pill badges)
- **Brand Accent:** `#7c3aed` (Electric violet) with glow shadows `rgba(124, 58, 237, 0.35)`
- **Secondary Accent:** `#f59e0b` (Amber gold for tactical highlights, hints, ratings)
- **Chess Board:** `#f0d9b5` (Classic Light) / `#b58863` (Classic Dark)
- **Semantic Statuses:**
  - Strengths / Success: `#22c55e` (Green)
  - Weaknesses / Blunders / Danger: `#ef4444` (Coral Red)
  - Informational / Tooltips: `#3b82f6` (Sky Blue)

---

## 📄 Screen-by-Screen Mockup Index

| File | Page / Route | Core Components & Features Included |
| :--- | :--- | :--- |
| [`00-design-system.html`](file:///home/actual/projects/chessbud/docs/design/00-design-system.html) | **Tokens & Primitives** | Color swatches, typography scale, button variants, inputs, badges, alerts, spinners, skeleton loaders |
| [`01-landing.html`](file:///home/actual/projects/chessbud/docs/design/01-landing.html) | `/` (Unauthenticated) | Hero with CTA, live interactive chess demo, feature highlights, 4-step process, player testimonials, company footer (About, Legal, Changelog), and EU/GDPR cookie consent banner |
| [`02-auth.html`](file:///home/actual/projects/chessbud/docs/design/02-auth.html) | `/login` & `/register` | Sign In / Register tabs, Google & GitHub OAuth buttons, email/password form with validation error banner, terms & privacy footer |
| [`03-dashboard.html`](file:///home/actual/projects/chessbud/docs/design/03-dashboard.html) | `/` (Authenticated) | Connected platforms (Chess.com / Lichess sync status), "+ Connect Account" modal, PGN Export CTA, Director daily coaching banner, Strengths & Weaknesses matrix cards with direct "Test" and "Spar" buttons |
| [`04-sparring-setup.html`](file:///home/actual/projects/chessbud/docs/design/04-sparring-setup.html) | `/sparring` | Mode selector (Freeform, Weakness, Opening, etc.), ECO opening picker, Deliberate Practice difficulty slider (-100 to +150 ELO) with interactive explanation tooltip, color selector, pre-game prompt textarea, mid-game prompt toggle |
| [`05-sparring-session.html`](file:///home/actual/projects/chessbud/docs/design/05-sparring-session.html) | `/sparring/:sessionId` | 8x8 chessboard with active move indicators, real-time Eval bar (+/-), Director coaching commentary, 3-tier progressive hint button, mid-game steering prompt bar with gradual bias blend indicator, move notation history, game control actions |
| [`06-scouting.html`](file:///home/actual/projects/chessbud/docs/design/06-scouting.html) | `/scouting` | Opponent search bar (platform select + username input), dossier header with confidence score, White/Black repertoire breakdown with win/draw/loss distribution bars, exploitable weaknesses list, Director battle plan, "Spar Against Clone" CTA |

---

## 🛠 Handover & Implementation Instructions for the Frontend Agent

When translating these HTML/CSS mockups into React (`frontend/src/`):

1. **Extract Global Tokens into `frontend/src/index.css`:**
   Copy the `:root` custom properties from `00-design-system.html` into `frontend/src/index.css` so all React components can use standard `var(--token-name)`.

2. **Preserve Existing Accessibility and Test Hooks:**
   The existing test suite relies on specific test IDs and ARIA attributes (e.g., `data-testid="confidence-badge"`, `data-testid="low-confidence-notice"`, `data-testid="opening-picker"`, `role="alert"`). Keep these intact when applying CSS classes.

3. **Routing Integration:**
   - Add `/login` and `/register` route components styled according to `02-auth.html`.
   - Update `Dashboard.tsx` to render the cards and modal matching `03-dashboard.html`.
   - Enhance `SparringSetup.tsx` with the difficulty slider and color cards from `04-sparring-setup.html`.
   - Polish `SparringSessionPage.tsx` using the 3-column layout (eval bar, board, director panel) from `05-sparring-session.html`.
   - Polish `Scouting.tsx` using `06-scouting.html`.
   - If landing page is used for unauthenticated visitors, render `01-landing.html` when no JWT token is stored.

4. **Verify TypeScript & Vitest:**
   After styling edits, ensure the frontend continues to pass:
   ```bash
   cd frontend
   npm run typecheck
   npm test
   ```
