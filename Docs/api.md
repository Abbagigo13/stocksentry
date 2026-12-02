
# StockSentry — API Documentation

## 1. Overview

The StockSentry backend exposes an HTTP REST API.

The API is responsible for communication between the frontend, application services, database and external integrations.

## 2. Base URL

Development:

```text
http://localhost:4000
```

API version prefix:

```text
/api/v1
```

Production URL will be configured during deployment.

## 3. Response Conventions

Successful responses should use a consistent structure.

Example:

```json
{
  "success": true,
  "data": {}
}
```

Error responses should use:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request contains invalid fields."
  }
}
```

## 4. Implemented Endpoints

### GET /

Returns basic API information.

Example:

```http
GET /
```

### GET /api/v1/health

Checks whether the API process is responding.

Example:

```http
GET /api/v1/health
```

Example response:

```json
{
  "success": true,
  "service": "StockSentry API",
  "status": "operational",
  "environment": "development",
  "timestamp": "2026-11-16T16:16:28.221Z",
  "uptime": 21,
  "database": "not_configured"
}
```

The current health route does not test PostgreSQL connectivity.

## 5a. Authentication

Sign-in uses a wallet signature (Sign-In with Ethereum, EIP-4361). No password, no transaction, no gas.

1. `GET /auth/nonce` returns a one-time nonce (valid 5 minutes).
2. The wallet signs a SIWE message for an allowed domain (`AUTH_ALLOWED_DOMAINS`) containing that nonce.
3. `POST /auth/verify` with `{ message, signature }` returns `{ address, token, expiresAt }`.
4. Send `Authorization: Bearer <token>` on every other call. `GET /auth/me` checks the session.

Everything except `/health`, `GET /market/*` and `GET /ledger/anchor-config` requires a session, and every resource is scoped to the signed-in wallet: another wallet's id returns 404, not 403. Plain (EOA) wallets only; smart contract wallets are not supported yet. Tokens are stateless, so signing out only forgets the token client-side until it expires (`SESSION_TTL_HOURS`).

Rate limits (per IP unless noted): 600 requests per 15 minutes overall, 40 sign-in calls per 15 minutes, 30 agent runs per hour per wallet, 6 catalog syncs per hour per wallet. Exceeding one returns 429 `RATE_LIMITED`.

`POST /auth/claim-legacy` assigns data created before sign-in existed to the caller. It works only when `ALLOW_LEGACY_CLAIM=true` (development).

## 5. Implemented Resources

All list endpoints accept `?page=1&limit=20` (limit max 100) and return `meta: { page, limit, total, totalPages }`.

| Resource | Endpoints |
| --- | --- |
| Portfolios | `GET/POST /portfolios`, `GET/PATCH/DELETE /portfolios/:id` |
| Holdings | `GET/POST /portfolios/:id/holdings`, `PATCH/DELETE /holdings/:id` |
| Research | `GET/POST /research`, `GET /research/:id` (filters: `symbol`, `status`) |
| Risk | `GET /risk`, `GET /risk/policy`, `POST /risk/assessments`, `GET /risk/assessments/:id` |
| Decision Ledger | `GET/POST /ledger`, `GET /ledger/:id`, `GET /ledger/:id/verify` (append-only) |
| Agents | `GET /agents`, `GET /agents/runs`, `GET /agents/runs/:id`, `POST /agents/:name/run` |
| Proposals | `GET /proposals`, `GET /proposals/:id`, `POST /proposals/:id/approve`, `POST /proposals/:id/reject` (body `{ note? }`). Created by `POST /agents/portfolio_agent/run`. |
| Anchoring | `GET /ledger/anchor-config`, `POST /ledger/:id/anchor/confirm` (body `{ txHash? }`). Anchoring is sent by the user's wallet to the EvidenceRegistry on Base Sepolia; the API re-reads the transaction from the chain before marking a record anchored. `GET /ledger/:id/verify` also asks the registry directly. |
| Market | `GET /market/summary` (catalog totals), `POST /market/sync` (the server also refreshes the catalog on startup and every 5 minutes), `GET /market/stocks` (`sort=supply|nav|name`, `q`, `hasNav`, `limit` up to 500), `GET /market/stocks/:ref`, `GET /market/quote/:ref`, `GET /market/company/:ref` (`:ref` is a contract address or ticker). `history` returns 501: the source publishes only the latest NAV. |

Notes:

- `GET /health` now checks PostgreSQL connectivity and returns 503 when it is unreachable.
- Market data comes from the public Coinbase Tokenized Stocks API (no key). `POST /market/sync` loads the catalog (about 415 tokens). Only a small share publish a NAV price; those holdings are valued at quantity x NAV, the rest at cost basis. Responses state the basis (`nav`, `cost` or `mixed`) and whether a NAV is stale (`NAV_STALE_HOURS`).
- NAV is a reference value, not a live price. A token is not one share: `shareEquivalent` applies the current multiplier.
- Holdings can be linked by `contractAddress` or by ticker (`NVDA` resolves to `NVDAc`).
- Each risk assessment and each completed research report writes a Decision Ledger record with a SHA-256 evidence hash. `GET /ledger/:id/verify` recomputes it.
- `risk_guardian` (body `{ portfolioId }`) and `research_agent` (body `{ symbol }`, needs a model key: `MODEL_API_KEY`, `QWEN_API_KEY` or `GEMINI_API_KEY`; providers are tried in `MODEL_PROVIDER_ORDER`) are runnable. Others return 501 `AGENT_NOT_IMPLEMENTED`. Research output is validated against a schema and ledgered with the exact facts the model saw.
- Portfolio Agent (`POST /agents/portfolio_agent/run`, body `{ portfolioId }`): a deterministic engine sizes every trade (self-financing, filled at NAV, per-position cap below the policy limits). The model only orders which NAV-priced candidates to add, and falls back to alphabetical order if unavailable. The result is re-checked by the risk engine; a proposal that does not pass cannot be approved. Approving applies the trades to the tracked holdings only (a simulation) and is refused if the holdings changed since the proposal (`STALE_PROPOSAL`) or it is older than 60 minutes (`PROPOSAL_EXPIRED`). Proposals and decisions are written to the ledger.
- Still planned: the Quant agent.

## 6. Request Validation

Requests must be validated before processing.

Validation should cover:

- Required fields.
- Symbol formats.
- Numeric ranges.
- UUID identifiers.
- Pagination parameters.
- Allowed enum values.
- Request body size.

Zod is included in the backend for validation.

## 7. Error Handling

Expected error categories:

- VALIDATION_ERROR
- ROUTE_NOT_FOUND
- RESOURCE_NOT_FOUND
- UNAUTHORIZED
- FORBIDDEN
- RATE_LIMITED
- PROVIDER_ERROR
- DATABASE_ERROR
- INTERNAL_SERVER_ERROR

The API should avoid returning internal stack traces in production.

## 8. Pagination

List endpoints should support pagination.

Example planned parameters:

```text
?page=1&limit=20
```

Responses should provide pagination metadata.

## 9. Authentication

See section 5a. Wallet sign-in protects every private resource.

## 10. API Versioning

The `/api/v1` prefix establishes the initial API version.

Breaking API changes should be introduced through an intentional versioning strategy.

## 11. Current Status

See section 5 for what is implemented. The Quant agent is not.
