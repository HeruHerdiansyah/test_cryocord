# Architecture Design Document — Layer 1

## Why Custom CRM Approach

### Decision: Custom CRM (NestJS) + ERPNext as ERP/Accounting Backend

We chose to build a custom CRM service that integrates with ERPNext via REST API rather than building on top of ERPNext/Frappe CRM. This decision was made for the following reasons:

| Aspect | Custom CRM (NestJS) | ERPNext Built-in CRM |
|--------|---------------------|----------------------|
| **Pros** | Full control over API design, modern TypeScript stack, native Swagger, easy unit testing, clean separation of concerns | Zero CRM code to write, built-in UI, pre-built reports |
| **Cons** | Must build from scratch | Limited customization, Frappe learning curve, tight coupling to Frappe framework |
| **Verdict** | ✅ **Chosen** | ❌ Not chosen |

**Key reasons:**
1. Demonstrates full-stack engineering capability (building from scratch)
2. Clean API boundaries between CRM and ERP systems
3. Modern tooling (NestJS, TypeORM, Swagger) for rapid development
4. Easy to test with mocked dependencies
5. CRM can be swapped independently of ERP system

## ERPNext CRM vs Custom CRM — Pros & Cons

### ERPNext CRM (Frappe)
**Pros:**
- Zero CRM code — leads, opportunities, quotations built-in
- Built-in dashboard and reports
- Tight integration with ERPNext accounting
- Active community and plugins

**Cons:**
- Frappe framework has a steep learning curve
- Custom business logic requires Frappe hooks and patches
- API design is constrained by Frappe conventions
- Difficult to test in isolation
- Tight coupling — changing CRM requires changing ERP

### Custom CRM (NestJS)
**Pros:**
- Full control over data model, API design, and business logic
- Modern TypeScript with strong typing throughout
- Native Swagger/OpenAPI support
- Easy to unit test with dependency injection
- Clean separation — CRM can evolve independently
- Can integrate with any ERP (not just ERPNext)

**Cons:**
- Must build from scratch (more initial work)
- Must maintain integration layer
- No built-in UI (must build separately)

## What ERPNext Owns vs What CRM Owns

### CRM-Owned State (PostgreSQL)
| State | Description |
|-------|-------------|
| Lead stage | Pipeline progression: NEW → CONTACTED → QUALIFIED → NEGOTIATION |
| Contract lifecycle | Status: DRAFT → SIGNED → INVOICED → PAID |
| Signature status | UNSIGNED → PENDING → SIGNED |
| Salesperson assignment | `leads.assigned_to` field |
| Pipeline metadata | Source, contact info, timestamps |

### ERPNext-Owned State (ERPNext MariaDB)
| State | Description |
|-------|-------------|
| Sales Invoice | Full invoice document with line items |
| Customer | Auto-created when contract is signed |
| Accounting records | GL entries, tax calculations |
| Company configuration | Chart of accounts, fiscal year |

### Shared State (Synced)
| State | CRM Field | ERPNext Field |
|-------|-----------|---------------|
| Invoice reference | `contracts.erpnext_invoice_id` | `Sales Invoice.name` |
| Invoice status | `contracts.invoice_status` | Derived from invoice existence |
| Payment status | `contracts.payment_status` | Payment entries in ERPNext |

### Payment Provider State
| State | Owner | Description |
|-------|-------|-------------|
| Payment confirmation | Payment Gateway → CRM | Webhook updates `payment_status` |
| Payment reference | CRM | `payment_provider_event_id` for idempotency |

## CRM Data Model

### Lead Entity
```
leads
├── id              UUID (PK)
├── name            VARCHAR (required)
├── email           VARCHAR (required, unique)
├── phone           VARCHAR (required)
├── source          VARCHAR (required)
├── assigned_to     VARCHAR (required — salesperson ID)
├── stage           ENUM: NEW|CONTACTED|QUALIFIED|NEGOTIATION|CONTRACT_CREATED|SIGNED|INVOICED|PAID
├── created_at      TIMESTAMP
└── updated_at      TIMESTAMP
```

### Contract Entity
```
contracts
├── id                           UUID (PK)
├── lead_id                      UUID (FK → leads)
├── customer_name                VARCHAR (required)
├── contract_title               VARCHAR (required)
├── amount                       DECIMAL (required)
├── currency                     VARCHAR (default: MYR)
├── status                       ENUM: DRAFT|PENDING_SIGNATURE|SIGNED|INVOICED|PAID|CANCELLED
├── signature_status             ENUM: UNSIGNED|PENDING|SIGNED
├── signature_provider_event_id  VARCHAR (nullable, unique — idempotency)
├── invoice_status               ENUM: NONE|PENDING|CREATED|FAILED
├── erpnext_invoice_id           VARCHAR (nullable — from ERPNext)
├── payment_status               ENUM: UNPAID|PAID
├── payment_provider_event_id    VARCHAR (nullable, unique — idempotency)
├── created_at                   TIMESTAMP
└── updated_at                   TIMESTAMP
```

### Outbox Event Entity
```
outbox_events
├── id               UUID (PK)
├── event_type       VARCHAR (e.g. "CREATE_INVOICE")
├── payload          JSONB (full event data)
├── status           ENUM: PENDING|PROCESSING|COMPLETED|FAILED
├── retry_count      INTEGER (default: 0)
├── max_retries      INTEGER (default: 3)
├── last_error       TEXT (nullable)
├── contract_id      UUID (FK → contracts)
├── idempotency_key  VARCHAR (unique — prevents duplicates)
├── created_at       TIMESTAMP
├── processed_at     TIMESTAMP (nullable)
└── next_retry_at    TIMESTAMP (nullable — backoff scheduling)
```

## ERPNext Data Model Touchpoints

| ERPNext Entity | How It's Used | Created By |
|----------------|---------------|------------|
| **Customer** | Auto-created from `contract.customer_name` when contract is signed | Outbox processor via `POST /api/resource/Customer` |
| **Sales Invoice** | Created with contract amount, linked to customer | Outbox processor via `POST /api/resource/Sales Invoice` |
| **Item** | Pre-configured `SERVICE-001` service item | Manual setup in ERPNext |
| **Company** | "CRM Demo Company" — required context for invoices | Manual setup in ERPNext |

## Lead-to-Contract-to-Invoice Flow

```mermaid
flowchart TD
    A["Lead Created (NEW)"] -->|PATCH /leads/:id/stage| B["Contacted (CONTACTED)"]
    B -->|PATCH /leads/:id/stage| C["Qualified (QUALIFIED)"]
    C -->|PATCH /leads/:id/stage| D["Negotiation (NEGOTIATION)"]
    D -->|POST /contracts| E["Contract Created (CONTRACT_CREATED)"]
    E -->|POST /contracts/:id/sign| F["Contract Signed (SIGNED)"]
    F --> G{Outbox Event Created}
    G -->|Background Worker| H["ERPNext: Create Customer"]
    H --> I["ERPNext: Create Sales Invoice"]
    I -->|Success| J["Store Invoice ID (INVOICED)"]
    I -->|Failure| K["Retry with Backoff"]
    K -->|Max retries| L["Mark FAILED"]
    K -->|Retry| I
    J -->|POST /webhooks/payment| M["Payment Received (PAID)"]
```

## How E-Signature Fits Into the Flow

1. **Contract is created** → status: DRAFT, signature_status: UNSIGNED
2. **E-signature provider** sends webhook to `POST /webhooks/esignature`
3. **CRM validates** the webhook (checks for duplicates via `provider_event_id`)
4. **CRM updates** contract: signature_status=SIGNED, status=SIGNED
5. **CRM creates** outbox event for invoice creation
6. **Alternative:** Manual signing via `POST /contracts/:id/sign` (same effect)

The e-signature flow is **decoupled** from invoice creation — the webhook only updates contract state and queues an outbox event. The actual ERPNext call happens asynchronously.

## How Payment Gateway Fits Into the Flow

1. **Payment gateway** sends webhook to `POST /webhooks/payment`
2. **CRM validates** the webhook (checks for duplicates, verifies invoice exists)
3. **CRM updates** contract: payment_status=PAID
4. **CRM updates** lead stage: PAID
5. **No invoice creation** — payment webhook only updates payment status

The payment flow is **strictly after** invoice creation — the contract must have `invoice_status=CREATED` before payment can be recorded.

## Failure Handling Strategy

### Transactional Outbox Pattern
- Business write (contract signing) and outbox insert happen in the **same database transaction**
- Background worker polls outbox table every 5 seconds (configurable via `OUTBOX_POLL_INTERVAL_MS`)
- Guarantees at-least-once delivery to ERPNext

### Retry with Exponential Backoff
- Formula: `next_retry_at = now + (5s × 2^retry_count)`
- Maximum 3 retries before marking as FAILED
- Manual retry via `POST /outbox/:id/retry`

### Idempotency Keys
- `provider_event_id` on webhooks prevents duplicate processing
- `contract_id` as `idempotency_key` on outbox prevents duplicate events
- Database unique constraints enforce idempotency at the DB level

### Reconciliation Job
- Cron job runs every 15 minutes (configurable via `RECONCILIATION_CRON`)
- Checks for PROCESSING outbox events that may be stuck
- Queries ERPNext by `custom_crm_contract_id` to find invoices CRM missed

## API Field Validation Rules

All API inputs are validated using `class-validator` decorators in the DTO layer. The following constraints are enforced:

### Leads (`/api/leads`)

| Field | Type | Min Length | Max Length | Pattern | Example |
|-------|------|------------|------------|---------|---------|
| `name` | string | 1 | 255 | - | `"John Tan"` |
| `email` | string | 1 | 320 | valid email format | `"john@example.com"` |
| `phone` | string | 8 | 20 | `^[\+]?[0-9\s\-\(\)]+$` | `"+6285123123123"` |
| `source` | string | 1 | 100 | - | `"website"` |
| `assigned_to` | string | 1 | 100 | - | `"salesperson_1"` |
| `stage` | enum | - | - | `NEW\|CONTACTED\|QUALIFIED\|NEGOTIATION\|CONTRACT_CREATED\|SIGNED\|INVOICED\|PAID` | `"NEW"` |

### Contracts (`/api/contracts`)

| Field | Type | Min Length | Max Length | Pattern | Example |
|-------|------|------------|------------|---------|---------|
| `lead_id` | string (UUID) | 36 | 36 | UUID v4 format | `"550e8400-..."` |
| `customer_name` | string | 1 | 255 | - | `"John Tan"` |
| `contract_title` | string | 1 | 500 | - | `"Service Package A"` |
| `amount` | number | 0.01 min | - | - | `50000` |
| `currency` | string | 3 | 3 | `^[A-Z]{3}$` (ISO 4217) | `"MYR"` |
| `provider_event_id` | string | 1 | 255 | - | `"esign_event_001"` |

### Webhooks (`/api/webhooks`)

| Field | Type | Min Length | Max Length | Pattern | Example |
|-------|------|------------|------------|---------|---------|
| `contract_id` | string (UUID) | 36 | 36 | UUID v4 format | `"550e8400-..."` |
| `provider_event_id` | string (UUID) | 36 | 36 | UUID v4 format | `"550e8400-..."` |
| `currency` | string | 3 | 3 | `^[A-Z]{3}$` (ISO 4217) | `"MYR"` |
| `amount` | number | 0.01 min | - | - | `50000` |

### Phone Number Validation

The `phone` field supports the following formats:
- International with parentheses: `+1 (556) 534-5827`
- International: `+6285123123123`
- Local: `085123123123`

Regex pattern: `/^[\+]?[0-9\s\-\(\)]+$/`

### Database Column Lengths

All `varchar` columns in PostgreSQL have explicit length constraints matching the DTO validation:

| Entity | Column | DB Length |
|--------|--------|-----------|
| Lead | `name` | 255 |
| Lead | `email` | 320 |
| Lead | `phone` | 20 |
| Lead | `source` | 100 |
| Lead | `assigned_to` | 100 |
| Contract | `customer_name` | 255 |
| Contract | `contract_title` | 500 |
| Contract | `currency` | 3 |
| Contract | `signature_provider_event_id` | 255 |
| Contract | `erpnext_invoice_id` | 50 |
| Contract | `payment_provider_event_id` | 255 |
| OutboxEvent | `event_type` | 100 |
| OutboxEvent | `idempotency_key` | 255 |
| OutboxEvent | `last_error` | text (unlimited) |

## API Response Format

All API endpoints return responses in a standardized format following industry best practices.

### Implementation

The response standardization is implemented using:

1. **`ResponseInterceptor`** (global NestJS interceptor) — automatically wraps all successful responses in the standard envelope
2. **`HttpExceptionFilter`** (global exception filter) — formats all errors into the standard error envelope
3. **Response DTOs** — provide Swagger/OpenAPI schema definitions for all response types

### Success Response Envelope

```typescript
{
  success: true,           // Always true for successful responses
  message: string,         // Human-readable success message
  data: T,                 // Response payload (entity or array)
  meta?: {                 // Only present for paginated responses
    total: number,         // Total number of records
    page: number,          // Current page number
    limit: number,         // Records per page
    totalPages: number     // Total number of pages
  }
}
```

**Example — Single Resource (GET /leads/:id):**
```json
{
  "success": true,
  "message": "Data retrieved successfully",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "John Tan",
    "email": "john@example.com",
    "stage": "NEW",
    ...
  }
}
```

**Example — Paginated List (GET /leads?page=1&limit=10):**
```json
{
  "success": true,
  "message": "Data retrieved successfully",
  "data": [...],
  "meta": {
    "total": 100,
    "page": 1,
    "limit": 10,
    "totalPages": 10
  }
}
```

### Error Response Envelope

```typescript
{
  success: false,          // Always false for error responses
  message: string,         // Human-readable error message
  errors?: [               // Present for validation errors (422)
    {
      field?: string,      // Field name that failed validation
      message: string      // Validation error message
    }
  ] | null
}
```

**Example — Validation Error (422):**
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    { "field": "name", "messages": ["should not be empty"] },
    { "field": "email", "messages": ["must be an email"] },
    { "field": "phone", "messages": [
      "should not be empty",
      "must be longer than or equal to 8 characters",
      "must be a valid phone number (e.g., +1 (556) 534-5827, +6285123123123, 085123123123)"
    ]}
  ]
}
```

**Example — Business Logic Error (409):**
```json
{
  "success": false,
  "message": "Lead with email john@example.com already exists",
  "errors": null
}
```

**Example — Internal Server Error (500):**
```json
{
  "success": false,
  "message": "Internal server error"
}
```

### HTTP Status Codes

| Code | Meaning | When Used |
|------|---------|-----------|
| 200 | OK | Successful GET, PATCH, POST (sign/webhook) |
| 201 | Created | Successful POST (create lead/contract) |
| 400 | Bad Request | Business rule violation (invalid stage transition) |
| 404 | Not Found | Resource not found by ID |
| 409 | Conflict | Duplicate resource (email, webhook event_id) |
| 422 | Unprocessable Entity | Validation errors (class-validator) |
| 500 | Internal Server Error | Unhandled exceptions |

### Pagination, Sorting & Search

List endpoints (`GET /leads`, `GET /contracts`) support pagination, sorting, and search via query parameters:

| Parameter | Type | Default | Validation | Description |
|-----------|------|---------|------------|-------------|
| `search` | string | - | maxLength: 100 | Search keyword across key text fields |
| `sortBy` | enum | `created_at` | module-specific enum | Field to sort by |
| `sortDir` | enum | `DESC` | `ASC` \| `DESC` | Sort direction |
| `page` | integer | 1 | min: 1 | Page number |
| `limit` | integer | 10 | min: 1, max: 100 | Records per page |

#### Search Fields per Module

| Module | Searchable Fields |
|--------|-------------------|
| Leads | `name`, `email`, `phone` |
| Contracts | `customer_name`, `contract_title` |

#### Sortable Fields per Module

| Module | Sortable Fields |
|--------|-----------------|
| Leads | `name`, `email`, `source`, `assigned_to`, `stage`, `created_at`, `updated_at` |
| Contracts | `customer_name`, `contract_title`, `amount`, `currency`, `status`, `payment_status`, `invoice_status`, `created_at`, `updated_at` |

### Swagger/OpenAPI Schemas

All response types are documented in Swagger with dedicated schema classes:

| Schema | Description |
|--------|-------------|
| `LeadResponseDto` | Single lead response wrapper |
| `LeadPaginatedResponseDto` | Paginated lead list response |
| `LeadQueryDto` | Leads list query params (search, sortBy, sortDir, page, limit) |
| `ContractResponseDto` | Single contract response wrapper |
| `ContractPaginatedResponseDto` | Paginated contract list response |
| `ContractQueryDto` | Contracts list query params (search, sortBy, sortDir, page, limit) |
| `WebhookResponseDto` | Webhook processing response |
| `OutboxEventResponseDto` | Outbox event response |
| `PaginationQueryDto` | Base pagination query parameters |
| `LeadNotFoundResponseDto` | 404 — Lead not found |
| `ContractNotFoundResponseDto` | 404 — Contract not found |
| `OutboxEventNotFoundResponseDto` | 404 — Outbox event not found |
| `LeadInvalidStageResponseDto` | 400 — Invalid stage transition |
| `ContractLeadNotReadyResponseDto` | 400 — Lead not in NEGOTIATION stage |
| `PaymentNoInvoiceResponseDto` | 400 — Invoice not created yet |
| `OutboxNotFailedResponseDto` | 400 — Event not in FAILED status |
| `ContractDuplicateProviderResponseDto` | 400 — Duplicate provider_event_id |
| `LeadEmailConflictResponseDto` | 409 — Duplicate lead email |
| `ContractAlreadySignedResponseDto` | 409 — Contract already signed |
| `WebhookDuplicateResponseDto` | 409 — Duplicate webhook event |
| `LeadCreateValidationResponseDto` | 422 — Lead creation validation |
| `LeadStageValidationResponseDto` | 422 — Stage update validation |
| `ContractCreateValidationResponseDto` | 422 — Contract creation validation |
| `EsignatureWebhookValidationResponseDto` | 422 — E-signature webhook validation |
| `PaymentWebhookValidationResponseDto` | 422 — Payment webhook validation |
| `InternalServerErrorResponseDto` | 500 — Internal server error |

## What to Build First vs. Defer

### Build First (Core)
1. Lead CRUD + stage management
2. Contract creation with lead validation
3. Contract signing with outbox event
4. ERPNext invoice creation (outbox processor)
5. Contract status endpoint
6. Basic failure handling (retry, idempotency)

### Build Second (Important)
7. E-signature webhook
8. Payment webhook
9. Reconciliation job
10. Tests (9 test cases)
11. Docker Compose

### Defer (Nice-to-Have)
12. Real payment gateway integration
13. Real e-signature provider
14. Full CRM frontend
15. Authentication/authorization
16. Rate limiting
17. Message queue (RabbitMQ/Kafka)
18. Multi-tenancy
