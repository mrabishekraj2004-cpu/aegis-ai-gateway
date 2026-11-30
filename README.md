# Aegis AI Gateway

Aegis is a multi-tenant HTTP gateway prototype for model requests. It applies tenant budgets and routing policies before provider calls, then records usage and settlement so teams can see and control model spend.

**Live demo:** Not deployed yet. Start the [local preview](#run-locally).  
**GitHub repository:** [mrabishekraj2004-cpu/aegis-ai-gateway](https://github.com/mrabishekraj2004-cpu/aegis-ai-gateway)

## Key features

- **Tenant-scoped API access:** The backend authenticates bearer API keys and resolves the tenant server-side. Keys support scopes, expiration, revocation, rotation, and hashed-at-rest storage.
- **Budget admission and settlement:** The gateway quotes and reserves budget before dispatch. Over-budget requests are denied before the provider is called. Successful usage is settled against the reservation and recorded in an append-only ledger.
- **Idempotent requests:** Idempotency records prevent a client retry from creating a second billable request.
- **Model routing:** Tenant routing policies support aliases, priorities, weighted selection, model allowlists, and cost or latency ceilings.
- **Provider adapters:** Mock, OpenAI, and Anthropic adapters share request, streaming, usage, and error handling. Local demos use a deterministic mock provider; live provider credentials and calls have not been verified.
- **Streaming and cancellation:** Chat completions can stream over server-sent events. Disconnect signals are passed to providers, with usage and partial settlement handled by the gateway.
- **Control-plane operations:** The admin API supports creating and listing tenants, members, API keys, routing configurations, quotas, and pricing records, plus key rotation and revocation, route publication, audit history, reconciliation status, and provider health.
- **Quota and recovery support:** Tenant, user, and key quota policies cover daily or monthly request, token, cost, and concurrency limits. Reconciliation jobs, retries, dead-letter records, and a billing outbox are represented in the backend and database.
- **Gateway console:** The frontend has fixture mode and API mode for budgets, usage history, and control-plane screens.

## Tech stack

| Area | Technologies |
| --- | --- |
| Frontend | HTML, CSS, browser JavaScript ES modules; no frontend framework |
| Backend | Node.js ES modules, built-in HTTP server, modular monolith |
| Database | PostgreSQL via pg; SQL migrations; an in-memory adapter is available for local demos and tests |
| Model providers | Deterministic mock provider, OpenAI adapter, Anthropic adapter |
| Observability | OpenTelemetry SDK and OTLP exporters; Prometheus alert rules and a Grafana dashboard configuration |
| Packaging and CI | Dockerfiles and GitHub Actions workflows for checks and security scans |

## System architecture

The browser communicates with the gateway API in API mode. Fixture mode uses local synthetic data and does not call the backend. The backend selects its configured storage adapter and provider; the frontend never connects directly to PostgreSQL.

```mermaid
flowchart LR
  User["User or operator"] --> UI["Aegis frontend console"]
  UI -. "Fixture mode" .-> Fixtures["Synthetic fixtures"]
  UI -->|"HTTP API with bearer token"| Server["Node.js HTTP server"]
  Server --> Gateway["Gateway and control-plane modules"]
  Gateway --> Auth["Authentication and tenant resolution"]
  Gateway --> Policy["Budget admission, quotas, routing"]
  Policy --> Storage["Storage adapter"]
  Storage -->|"PostgreSQL mode"| DB["PostgreSQL"]
  Storage -->|"Local mode"| Memory["In-memory store"]
  Policy --> Providers["Provider registry"]
  Providers --> Mock["Deterministic mock"]
  Providers --> OpenAI["OpenAI API"]
  Providers --> Anthropic["Anthropic API"]
  Server --> Telemetry["OpenTelemetry SDK and OTLP exporters"]
  Telemetry --> Collector["Configured telemetry collector"]
```

## Database ER diagrams

The diagrams show the tables and key columns from migrations 001–003. Composite primary and foreign keys are marked on each participating column; other business columns are omitted for readability.

### Budget, requests, and settlement

```mermaid
erDiagram
  TENANTS {
    string tenant_id PK
  }
  BUDGET_WINDOWS {
    string tenant_id PK, FK
    datetime window_start PK
  }
  IDEMPOTENCY_RECORDS {
    string tenant_id FK
    string idempotency_key PK
    string request_id UK
  }
  RESERVATIONS {
    string reservation_id PK
    string tenant_id FK
    datetime window_start FK
    string request_id UK
  }
  USAGE_ENTRIES {
    bigint usage_id PK
    string reservation_id FK, UK
    string tenant_id FK
    datetime window_start FK
    string request_id UK
  }
  LEDGER_EVENTS {
    bigint event_id PK
    string tenant_id FK
    string idempotency_key UK
  }
  BILLING_OUTBOX {
    bigint outbox_id PK
    bigint event_id FK
    string event_key UK
  }
  RECONCILIATION_JOBS {
    string reservation_id PK, FK
    string tenant_id FK
  }
  RECONCILIATION_DEAD_LETTERS {
    bigint dead_letter_id PK
    string reservation_id FK, UK
    string tenant_id FK
  }
  AUDIT_EVENTS {
    bigint audit_id PK
    string tenant_id FK
  }

  TENANTS ||--o{ BUDGET_WINDOWS : owns
  TENANTS ||--o{ IDEMPOTENCY_RECORDS : scopes
  BUDGET_WINDOWS ||--o{ RESERVATIONS : admits
  BUDGET_WINDOWS ||--o{ USAGE_ENTRIES : records
  RESERVATIONS ||--o| USAGE_ENTRIES : settles
  TENANTS ||--o{ LEDGER_EVENTS : records
  LEDGER_EVENTS ||--o{ BILLING_OUTBOX : publishes
  RESERVATIONS ||--o| RECONCILIATION_JOBS : reconciles
  TENANTS ||--o{ RECONCILIATION_JOBS : scopes
  RESERVATIONS ||--o| RECONCILIATION_DEAD_LETTERS : dead_letters
  TENANTS ||--o{ RECONCILIATION_DEAD_LETTERS : scopes
  TENANTS ||--o{ AUDIT_EVENTS : audits
```

### Membership, keys, routing, and quotas

```mermaid
erDiagram
  TENANTS {
    string tenant_id PK
  }
  AEGIS_USERS {
    string user_id PK
  }
  TENANT_MEMBERSHIPS {
    string tenant_id PK, FK
    string user_id PK, FK
  }
  API_KEYS {
    string key_id PK
    string tenant_id FK
    string user_id FK
    string rotated_from FK
  }
  ROUTING_CONFIG_VERSIONS {
    bigint version_id PK
    string tenant_id FK
    bigint rolled_back_from FK
  }
  PROVIDER_PRICING_VERSIONS {
    bigint pricing_id PK
  }
  QUOTA_POLICIES {
    bigint quota_id PK
    string tenant_id FK
    string api_key_id FK
  }
  QUOTA_WINDOWS {
    bigint quota_id PK, FK
    datetime window_start PK
  }
  RESERVATIONS {
    string reservation_id PK
  }
  QUOTA_RESERVATIONS {
    string reservation_id PK, FK
    bigint quota_id PK, FK
    datetime window_start FK
  }

  TENANTS ||--o{ TENANT_MEMBERSHIPS : contains
  AEGIS_USERS ||--o{ TENANT_MEMBERSHIPS : joins
  TENANT_MEMBERSHIPS ||--o{ API_KEYS : authorizes
  API_KEYS ||--o{ API_KEYS : rotates
  TENANTS ||--o{ ROUTING_CONFIG_VERSIONS : configures
  ROUTING_CONFIG_VERSIONS ||--o{ ROUTING_CONFIG_VERSIONS : rolls_back_from
  TENANTS ||--o{ QUOTA_POLICIES : limits
  API_KEYS ||--o{ QUOTA_POLICIES : may_scope
  QUOTA_POLICIES ||--o{ QUOTA_WINDOWS : tracks
  RESERVATIONS ||--o{ QUOTA_RESERVATIONS : reserves
  QUOTA_POLICIES ||--o{ QUOTA_RESERVATIONS : applies
  QUOTA_WINDOWS ||--o{ QUOTA_RESERVATIONS : counts
```

Provider pricing versions have a primary key and a uniqueness constraint but no foreign key in the current migrations. Integration events and their per-consumer delivery state are defined in migration 003.

## API surface

- `GET /healthz` — health and active storage mode
- `GET /v1/usage` — authenticated tenant budget and usage overview
- `POST /v1/chat/completions` — budgeted model request; supports streaming
- `/v1/admin/*` — tenant, member, key, routing, quota, pricing, audit, reconciliation, and provider-health operations

## Run locally

Start the frontend fixture preview:

```sh
cd frontend
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). Fixture mode uses synthetic data. For the full local API walkthrough and PostgreSQL setup, see [Step 8: Integration handoff](docs/STEP8_INTEGRATION_HANDOFF.md) and [Step 7: Database handoff](docs/STEP7_DATABASE_HANDOFF.md).

## Scope and verification notes

The login, registration, team, and API-key screens include frontend previews; a production identity service and browser account system are not connected. The backend API-key authentication is separate from those preview screens.

The repository does not currently have a deployed demo. Provider adapters and production-oriented database flows have implementation and CI coverage, but live provider credentials and a production deployment have not been verified. See the [feature completion audit](docs/FEATURE_COMPLETION_AUDIT.md) for detailed status.

## Repository layout

- `frontend/` — browser console, fixture data, API adapter, and local static server
- `backend/` — gateway, control plane, provider adapters, storage, and migrations
- `observability/` — OpenTelemetry collector, Prometheus, and Grafana configuration
- `docs/` — architecture, database and integration handoffs, and feature audit
