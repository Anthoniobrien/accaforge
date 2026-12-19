# AccaForge

**A multi-sport accumulator analysis dashboard.** It takes bookmaker prices, strips out the margin, compares them with a statistical model, and sizes stakes with error-adjusted fractional Kelly. It is also built to tell you when there is no edge.

![AccaForge dashboard](docs/screenshot.png)

> **Status:** frontend only. It runs fully offline on a built-in sample slate and demo forecast log. Live data needs a separate backend that implements the [API contract](docs/API.md); that backend is not included in this repo.

---

## What it does

| Area | What it shows |
|---|---|
| **Match pool** | Football and basketball fixtures, including stat props (goal kicks, 3-pointers made, total rebounds). You can filter by probability band, maximum bookmaker margin, odds range, kick-off window and league quality. |
| **Probability basis** | Switch between the de-vigged fair price, the model probability, or a 60/40 blend of the two. Each outcome shows its fair, model, margin and edge figures. |
| **Betslip & Kelly sizer** | Combined odds, true hit probability compared with the bookmaker's implied probability, and a fractional-Kelly stake. The stake comes after a per-leg **model error buffer** and a hard cap. |
| **Monte Carlo** | 2,000 bankroll paths of 200 bets each, showing the median and 5th–95th percentile fan, typical drawdown and 1-in-20 drawdown. |
| **CLV & calibration lab** | Closing-line value with a t-statistic, Brier score and Brier Skill Score against the market, log loss, and calibration by probability bin. You can grade forecasts with one click and export them as CSV. |
| **Slip splitter / code converter** | Split a long slip into balanced tickets, and convert booking codes between bookmakers through the backend. |

## The maths, briefly

- **De-vigging (power method, done by the backend):** solve for *k* so that Σ(1/oᵢ)ᵏ = 1. Compared with proportional scaling, this puts more of the margin on longshots.
- **Edge:** blended probability minus the price-implied probability (with margin).
- **Error-adjusted Kelly:** each leg is shrunk to *pᵢ − err* before multiplying, so *p_adj = Π(pᵢ − err)*. A stake is suggested only if *b·p_adj − (1 − p_adj) > 0*. It is then scaled by the Kelly fraction (default ¼) and capped at a maximum share of bankroll.
- **CLV:** *P_close − P_entry* in implied-probability points. If your entry prices consistently beat the closing line, that is much quicker evidence of skill than win rate.
- **Brier Skill Score:** *1 − Brier_model / Brier_market*. Above 0 means the forecasts beat the market's own prices.

**Known limitation:** the combined hit probability treats legs as independent. Legs that move together (several "Over" props on high-pace games the same night) carry more risk than the panel shows.

> With realistic numbers, most multi-leg accumulators come out **negative EV** once the compounded margin is included. When that happens the sizer says *No Positive EV*. This project is an exercise in quantitative tooling, not a betting system.

## Run it

No build step is needed to *view* it. The compiled CSS is committed.

```bash
# Option 1: just open index.html in a browser
# Option 2: serve it locally
npm start            # → http://localhost:5173
```

### Develop

```bash
npm install          # Tailwind CLI (dev only)
npm run watch:css    # rebuild assets/css/app.css while you edit
npm test             # unit tests for the core maths (Node ≥ 20, no dependencies)
```

To use a live backend, enter its URL in the **API** box in the header. The page checks `GET /bookies` and switches out of demo mode if it gets a valid answer.

## Project structure

```
index.html              Page markup
assets/js/core.js       Pure, DOM-free maths: outcome normalisation, slip stats,
                        Kelly, analytics. Runs in the browser and in Node.
assets/js/app.js        UI state, rendering, events, API calls, Monte Carlo
assets/css/app.css      Compiled Tailwind (generated, committed for zero-build hosting)
src/input.css           Tailwind entry point
tests/core.test.js      node:test suite for core.js
docs/API.md             Backend contract the UI expects
```

The core is kept separate on purpose. Everything that decides numbers (probabilities, stakes, scores) is a pure function with tests. The UI layer only reads state and draws.

## Tech

Vanilla JavaScript (no framework), Tailwind CSS 3, Canvas 2D for the Monte Carlo fan chart, and Node's built-in test runner. The page has no runtime dependencies.

## Responsible use

Gambling involves risk of loss. Nothing in this repository is financial or betting advice. If gambling stops being fun, organisations such as [BeGambleAware](https://www.begambleaware.org/) and [Stödlinjen](https://www.stodlinjen.se/) (Sweden) offer free, confidential support.

## Licence

[MIT](LICENSE)
