# Backend API contract

This is the API the AccaForge frontend expects. The frontend works without it, falling back to a sample slate and demo forecasts. Any backend that implements these endpoints can drive it.

**Conventions**

| Thing | Unit / format |
|---|---|
| Probabilities (`fairProb`, `modelProb`, `consensusProb`, `statProb`, `vigPct`, `edgePct`) | **Percent, 0–100.** Not 0–1. |
| Odds | Decimal (e.g. `1.85`) |
| Times | `kickoffMs` = Unix epoch **milliseconds**, or `kickoffISO` = ISO-8601 string |
| Country | `ng` or `gh` |
| Content type | `application/json` |

The base URL is whatever the user types in the header (default `http://localhost:3011`). The server must send CORS headers that allow the page's origin.

---

## Outcome object

This shape is used by `/acca/scan` and `/acca/event-props`.

```jsonc
{
  "marketId": "18",               // required
  "marketName": "Over/Under",     // required
  "specifier": "total=2.5",       // or null
  "outcomeId": "12",              // required
  "pick": "Over/Under (2.5) - Over 2.5",
  "odds": 1.85,                   // required, must be > 1
  "fairProb": 52.4,               // de-vigged probability, %
  "modelProb": 54.0,              // model probability, %
  "consensusProb": 53.0,          // optional; defaults to 0.6·fair + 0.4·model
  "vigPct": 5.1,                  // market margin, %
  "edgePct": 0.9,                 // optional; defaults to consensus − 100/odds
  "propGroup": "goal_kicks",      // optional: goal_kicks | three_pointers | rebounds
  "modelType": "Poisson"          // optional label
}
```

If `fairProb` or `modelProb` is missing, the UI falls back to the implied price and labels the outcome *"No model · price only"*. If `vigPct` is missing, the UI assumes 5.5% and sets `vigKnown: false`. **Always send `vigPct`.**

---

## Endpoints

### `GET /bookies`
Used as the health check, and to fill the code-converter dropdowns.

```json
{ "message": "success",
  "data": [{ "name": "sportybet", "country": "Nigeria", "countryShortCode": "ng", "inputDisabled": false, "outputDisabled": false }] }
```

### `GET /acca/scan`
Query parameters: `country, sports (all|football|basketball), minProb, maxProb, maxVig, probBasis (consensus|fair|model), timeline (hours, 0 = all), maxPages, excludeSrl, excludeAmateur, minLeadMins, includeProps, propCategories (comma list), maxPropEvents`. Optional: `minOdds, maxOdds`.

```jsonc
{ "matches": [
  { "eventId": "sr:match:123", "sport": "football",       // or sportId "sr:sport:2" for basketball
    "category": "England", "league": "Premier League", "match": "Arsenal vs Man Utd",
    "kickoffMs": 1766170800000,
    "outcomes": [ /* Outcome objects */ ] }
]}
```
Flat rows (one outcome per item, each repeating the `eventId` and fixture fields) are also accepted. The UI groups them by `eventId`.

### `GET /acca/event-props`
Query parameters: `country, eventId, sport, minProb, maxProb, maxVig`.
```json
{ "propOutcomes": [ /* Outcome objects */ ] }
```

### `POST /acca/book`
Request body:
```jsonc
{ "country": "ng",
  "selections": [{ "eventId": "…", "marketId": "18", "specifier": "total=2.5", "outcomeId": "12" }],
  "meta": {
    "logForecast": true, "source": "main",          // "main" | "split"
    "stake": 0, "bankroll": 100000, "kellyFraction": 0.25,
    "combinedOdds": 4.29, "trueHitProbPct": 19.8, "adjHitProbPct": 16.1,
    "errorBufferPct": 2, "probBasis": "consensus",
    "legs": [{ "eventId": "…", "sport": "football", "match": "…", "league": "…", "kickoffMs": 0,
               "marketId": "18", "specifier": "…", "outcomeId": "12", "pick": "…",
               "entryOdds": 1.85, "statProb": 53.0, "fairProb": 52.4, "modelProb": 54.0 }]
  } }
```
Response:
```json
{ "message": "success", "data": { "shareCode": "ABC123" }, "loggedSlipId": 42 }
```
On failure, send a non-2xx status or `{ "error": "reason" }`.

### `GET /acca/analytics?limit=100`
```jsonc
{ "summary": {
    "totalLogged": 0, "gradedCount": 0, "pendingCount": 0, "clvTrackedCount": 0,
    "avgClvPct": 0, "clvTStat": 0,
    "brierScore": 0, "marketBrierScore": 0, "brierSkillScore": 0,
    "logLoss": 0, "avgOutcomeMinusPrice": 0 },
  "calibrationBins": [{ "label": "60–70%", "count": 0, "avgPredicted": 0, "actualRate": 0 }],
  "recentForecasts": [{ "id": 1, "kickoffMs": 0, "sport": "football", "match": "…", "pick": "…",
                        "entryOdds": 1.85, "closingOdds": 1.78, "statProb": 53.0,
                        "result": "pending" }] }   // win | loss | void | pending
```
If `summary` is missing, the UI treats the backend as unavailable and shows demo data. Compute CLV the same way the UI does per row: `(1/closingOdds − 1/entryOdds) × 100`.

### `POST /acca/clv/refresh`
Body `{ "country": "ng" }`. Fetches closing odds for logged legs that have kicked off. Any 2xx response counts as success.

### `POST /acca/forecasts/:id/grade`
Body `{ "result": "win" | "loss" | "void" }`. Any 2xx response counts as success.

### `POST /` (code converter)
Body `{ "code": "UPZCEG", "input": <bookie>, "output": <bookie>, "remove": false }`.
Response `{ "message": "success", "data": { "shareCode": "…" } }` or `{ "error": "…" }`.

---

## Backend recommendations

1. **Filter scans on the page, not the server.** Right now `/acca/scan` filters by probability and margin, so widening the band on the page finds nothing new until you scan again. Either return the full slate, or have the page re-scan when a filter is widened.
2. **Return booked odds.** `/acca/book` should return the odds Football.com actually accepted for each leg and log those as `entryOdds`. Prices can move between scanning and booking.
3. **Use de-vigged probabilities as the market baseline.** Measure market Brier and CLV against fair probabilities, not `1/odds`. The margin otherwise inflates your skill scores.
4. **Remove duplicate forecasts.** Use the key `eventId + marketId + specifier + outcomeId`, so minting a slip and then its splits (`meta.source = "split"`) doesn't log the same legs twice.
5. **Require authentication.** Use at least an API-key header on `/acca/book`, the grade endpoint and `/acca/clv/refresh` before deploying anywhere public.
6. **Use one response shape.** `{ ok, data, error }` for every endpoint would simplify the client.
