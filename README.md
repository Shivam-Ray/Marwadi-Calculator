# Paisa Ghumao, Dhanda Banao

The default is the kirana shop game. Play five independent practice deals or skip to the first five-day challenge. Tea costs ₹60 per pack; sell for ₹100 now or ₹120 in two days. Pay ₹20 at every close before the next morning's payments. Only cash in the till counts towards the day-five target.

1. Run the shop: start with ₹160 and aim for ₹450. Win to advance.
2. Festival rush: start fresh with ₹300 and aim for ₹600. The supplier closes on day three, when customers want three packs. Save stock in advance.

Link directly to a practice deal with `/?practice=2` or a challenge with `/?challenge=2` (both numbered from 1).

The game and original calculator keep their state when switching modes in a tab. Reloading starts over. Link to `/#legacy` for the original calculator or `/#game` for the shop. Only Legacy loads the charts.

## Legacy · Being Marwadi Simulator

Being Marwadi Simulator is a learning-first business simulator built on a `₹100/yr` revenue base. It helps students understand whether a business is rotating money well, trapping cash, or getting funded by suppliers.

The product now has two modes:

- **Learning Mode**: friendly first screen for average students. It focuses on one-lever experiments, a verdict, the cash cycle, working capital bridge, and a deterministic "Why did this change?" explanation.
- **Experiment Mode**: deeper simulator for advanced users. It exposes tax, depreciation / maintenance capex, WACC, before/after comparison, the corrected waterfall, and a rebuilt monthly cash timeline.

## Core Engine

The finance engine lives in `src/financeEngine.js`.

The current model calculates:

```text
COGS = Revenue * (1 - Gross Margin)
Gross Profit = Revenue * Gross Margin
EBIT = Gross Profit - Cash Fixed Costs - Depreciation
Tax = EBIT * Tax Rate, only when EBIT is positive
NOPAT = EBIT - Tax

AR = Revenue / 365 * AR Days
Inventory = COGS / 365 * Inventory Days
AP = COGS / 365 * AP Days
NWC = AR + Inventory - AP
CCC = AR Days + Inventory Days - AP Days

Fixed Operating Assets = Revenue / Asset Turnover
Invested Capital = Fixed Operating Assets + NWC
ROIC = NOPAT / Invested Capital
Economic Profit = NOPAT - WACC * Invested Capital

Capex = Depreciation
Float Income = 0
Free Cash Flow = NOPAT + Depreciation - Capex - Change in NWC
```

## Recent Product Changes

- Replaced the dark dashboard with a warm off-white learning interface.
- Replaced Basic / Advanced with **Learning / Experiment** modes.
- Added the logo, compressed header, and clearer mode switch.
- Moved business presets into a prominent scenario dropdown with a compact business-story panel.
- Rebuilt the first screen around verdict, core levers, cash cycle, working capital, and why-changed logic.
- Added verdict reason text plus top Learning metrics for FCF, cash locked / supplier-funded balance, and accounting profit.
- Made the cash cycle feel more like a visual flow and aligned the working-capital bridge to the same Inventory / AR / AP order.
- Added Pesa Ghumao Score cues for cash flow, working capital, and ROIC spread.
- Gave Experiment Mode a denser lab-style background and more room for its explanation/comparison column.
- Removed arbitrary 5% float income from the model.
- Kept WACC, but placed it in value creation / Experiment Mode where it belongs.
- Replaced the P&L bridge with a corrected floating waterfall.
- Rebuilt Monthly Cash Timeline using monthly NOPAT, maintenance capex, and change in working capital.
- Renamed asset turnover in the UI to **Assets needed for ₹100/yr sales**.
- Added responsive layout rules for desktop and mobile.

## Current Assumptions

- Revenue stays on a `₹100/yr` base.
- Capex is assumed equal to depreciation.
- No debt structure is modeled.
- Net profit is treated as operating profit after tax.
- WACC affects Economic Profit, not Net Profit.
- Negative working capital can reduce invested capital and increase free cash flow.
- ROIC is clamped in extreme negative-capital cases so outputs remain finite.

## Test Coverage

Engine tests live in `src/financeEngine.test.js`.

They cover:

- base business case
- cash-trap business
- negative-working-capital business
- inventory-heavy case
- WACC behavior
- asset-turnover behavior
- zero-revenue case
- bad/extreme inputs
- missing inputs
- supplier-funded negative-invested-capital case

## Commands

Run the app:

```bash
npm start
```

Run tests:

```bash
npm test -- --watchAll=false
```

Build for production:

```bash
npm run build
```

## Cheapest Hosting Path

Use Cloudflare's free static hosting. This app does not need a paid Node server.

### Recommended: Cloudflare Pages

This is the cleanest option for a React-only simulator.

If your GitHub repo root is this app folder:

```text
Root directory: /
Build command: npm run build
Build output directory: build
Deploy command: leave blank
```

If your GitHub repo includes the full Codex workspace:

```text
Root directory: outputs/my-app
Build command: npm run build
Build output directory: build
Deploy command: leave blank
```

### If Using Your Current Workers Build Screen

Your screenshot shows a Workers deploy command: `npx wrangler deploy`. That can also work, but the build cannot be `None`.

If your GitHub repo root is this app folder:

```text
Root directory: /
Build command: npm install && npm run build
Deploy command: npx wrangler deploy
```

If your GitHub repo includes the full Codex workspace:

```text
Root directory: outputs/my-app
Build command: npm install && npm run build
Deploy command: npx wrangler deploy
```

`wrangler.jsonc` tells Cloudflare Workers to serve the React `build` folder as static assets and to treat the app as a single-page application.
