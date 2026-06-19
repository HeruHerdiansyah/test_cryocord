# CRM + ERPNext Integration Prototype

A minimal CRM backend built with **NestJS** that integrates with **ERPNext** for sales invoice management. Demonstrates a complete lead-to-invoice pipeline with transactional outbox pattern for reliable ERPNext integration.

## Tech Stack

| Component | Technology | Why |
|-----------|-----------|-----|
| **Backend** | NestJS (TypeScript) | Type-safe, modular, Swagger native, easy testing |
| **Database** | PostgreSQL via TypeORM | Robust relational DB, strong ORM support |
| **API Docs** | Swagger / OpenAPI | Auto-generated, interactive API documentation |
| **ERP Integration** | ERPNext REST API | Real ERP system via `frappe_docker` |
| **Background Jobs** | `@nestjs/schedule` (cron) | Outbox processor + reconciliation |
| **Containerization** | Docker Compose | One-command deployment |

**Why custom CRM over ERPNext CRM?**
- Full control over API design and data model
- Modern TypeScript stack with native Swagger
- Clean separation: CRM owns pipeline state, ERPNext owns accounting
- Demonstrates engineering skill in building integration layers

## Quick Start

### Prerequisites

- **Node.js** 20+
- **PostgreSQL** 16+ (running locally or via Docker)
- **Docker** (for ERPNext)

### 1. Clone and install

```bash
git clone <repo-url>
cd <repo-directory>
npm install
```

### 2. Set up ERPNext (one-time)

```bash
# Clone frappe_docker outside the CRM project
git clone https://github.com/frappe/frappe_docker.git
cd frappe_docker

# Start ERPNext (takes 2-5 minutes)
docker compose -f pwd.yml up -d

# Wait for site creation
docker compose -f pwd.yml logs -f create-site
# Wait until: "Site frontend created successfully"

# Access ERPNext at http://localhost:8080
# Login: Administrator / admin
```

**In ERPNext browser UI:**
1. Run Setup Wizard: Company = "CRM Demo Company", Country = Malaysia, Currency = MYR
2. Create Item: Stock > Item > Add Item → Code: `SERVICE-001`, Name: "General Service", Group: Services
3. Generate API Keys: Profile > Users > Administrator > Settings > API Access > Generate Keys
4. Copy API Key and API Secret immediately

### 3. Configure environment

```bash
cp .env.example .env
# Edit .env with your PostgreSQL credentials and ERPNext API keys
```

### 4. Create database

```bash
psql -U postgres -c "CREATE DATABASE crm_erpnext;"
```

### 5. Run the application

```bash
# Development mode (with hot-reload)
npm run start:dev

# Production build
npm run build
npm run start:prod
```

The dashboard UI will be available at `http://localhost:3000`.
Swagger UI at `http://localhost:3000/api/docs`.

## Docker Compose (Full Docker Mode)

For reviewers who don't want to install Node.js locally:

```bash
# Terminal 1: Start ERPNext
cd frappe_docker
docker compose -f pwd.yml up -d

# Terminal 2: Start CRM + PostgreSQL
cd <repo-directory>
docker compose up -d
```

> **Note:** When running CRM in Docker, set `DB_HOST=postgres` and `ERPNEXT_BASE_URL=http://host.docker.internal:8080` in your `.env`.

## Running Tests

```bash
# Run all tests (24 tests across 5 suites)
npm run test

# Run with coverage
npm run test:cov

# Run with verbose output
npm run test -- --verbose
```

### Test Coverage

| Suite | Tests | What it validates |
|-------|-------|-------------------|
| `leads.service.spec.ts` | 5 | Lead creation, stage transitions, validation |
| `contracts.service.spec.ts` | 8 | Contract CRUD, signing, idempotency |
| `webhooks.service.spec.ts` | 6 | Payment/esign webhooks, duplicates |
| `outbox.processor.spec.ts` | 3 | Background invoice creation, failure handling |
| `pipeline-flow.spec.ts` | 2 | End-to-end pipeline progression |

## API Response Format

All API responses follow a standardized format:

### Success Response (Single Resource)
```json
{
  "success": true,
  "message": "Resource created successfully",
  "data": { ... }
}
```

### Success Response (Paginated List)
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

### Error Response (Validation - 422)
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

### Error Response (Business Logic - 400/404/409)
```json
{
  "success": false,
  "message": "Lead with email john@example.com already exists",
  "errors": null
}
```

### Error Response (Internal Server Error - 500)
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

## API Endpoints

### Leads

| Method | Endpoint | Description | Query Params |
|--------|----------|-------------|--------------|
| `POST` | `/api/leads` | Create a new lead | - |
| `GET` | `/api/leads` | List all leads (paginated, sortable, searchable) | `?search=john&sortBy=name&sortDir=ASC&page=1&limit=10` |
| `GET` | `/api/leads/:id` | Get lead by ID | - |
| `PATCH` | `/api/leads/:id/stage` | Update pipeline stage | - |

### Contracts

| Method | Endpoint | Description | Query Params |
|--------|----------|-------------|--------------|
| `POST` | `/api/contracts` | Create a new contract | - |
| `GET` | `/api/contracts` | List all contracts (paginated, sortable, searchable) | `?search=service&sortBy=amount&sortDir=DESC&page=1&limit=10` |
| `GET` | `/api/contracts/:id` | Get contract by ID | - |
| `POST` | `/api/contracts/:id/sign` | Sign a contract | - |

### Webhooks

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/webhooks/esignature` | E-signature webhook |
| `POST` | `/api/webhooks/payment` | Payment webhook |

### Outbox

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/outbox/:id` | Get outbox event |
| `POST` | `/api/outbox/:id/retry` | Retry a failed event |

### Query Parameters (Paginated Endpoints)

List endpoints (`GET /api/leads`, `GET /api/contracts`) support search, sorting, and pagination:

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `search` | string | - | Search keyword (max 100 chars) |
| `sortBy` | enum | `created_at` | Field to sort by (see sortable fields below) |
| `sortDir` | enum | `DESC` | Sort direction: `ASC` or `DESC` |
| `page` | integer | 1 | Page number (min: 1) |
| `limit` | integer | 10 | Records per page (min: 1, max: 100) |

**Search fields:**
- Leads: `name`, `email`, `phone`
- Contracts: `customer_name`, `contract_title`

**Sortable fields:**
- Leads: `name`, `email`, `source`, `assigned_to`, `stage`, `created_at`, `updated_at`
- Contracts: `customer_name`, `contract_title`, `amount`, `currency`, `status`, `payment_status`, `invoice_status`, `created_at`, `updated_at`

## Example API Requests

### Create Lead

```bash
curl -X POST http://localhost:3000/api/leads \
  -H "Content-Type: application/json" \
  -d '{
    "name": "John Tan",
    "email": "john@example.com",
    "phone": "+60123456789",
    "source": "website",
    "assigned_to": "salesperson_1"
  }'
```

**Response (201):**
```json
{
  "success": true,
  "message": "Resource created successfully",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "John Tan",
    "email": "john@example.com",
    "phone": "+60123456789",
    "source": "website",
    "assigned_to": "salesperson_1",
    "stage": "NEW",
    "created_at": "2026-06-18 03:29:15",
    "updated_at": "2026-06-18 03:29:15"
  }
}
```

### List Leads (Paginated)

```bash
# Basic pagination
curl "http://localhost:3000/api/leads?page=1&limit=10"

# With search, sort, and pagination
curl "http://localhost:3000/api/leads?search=john&sortBy=name&sortDir=ASC&page=1&limit=10"
```

**Response (200):**
```json
{
  "success": true,
  "message": "Data retrieved successfully",
  "data": [...],
  "meta": {
    "total": 50,
    "page": 1,
    "limit": 10,
    "totalPages": 5,
    "sortBy": "name",
    "sortDir": "ASC",
    "search": "john"
  }
}
```

### Advance Lead Stages

```bash
# NEW → CONTACTED
curl -X PATCH http://localhost:3000/api/leads/<lead-id>/stage \
  -H "Content-Type: application/json" \
  -d '{"stage": "CONTACTED"}'

# CONTACTED → QUALIFIED
curl -X PATCH http://localhost:3000/api/leads/<lead-id>/stage \
  -H "Content-Type: application/json" \
  -d '{"stage": "QUALIFIED"}'

# QUALIFIED → NEGOTIATION
curl -X PATCH http://localhost:3000/api/leads/<lead-id>/stage \
  -H "Content-Type: application/json" \
  -d '{"stage": "NEGOTIATION"}'
```

### Create Contract

```bash
curl -X POST http://localhost:3000/api/contracts \
  -H "Content-Type: application/json" \
  -d '{
    "lead_id": "<lead-id>",
    "customer_name": "John Tan",
    "contract_title": "Service Package A",
    "amount": 50000,
    "currency": "MYR"
  }'
```

### Sign Contract

```bash
curl -X POST http://localhost:3000/api/contracts/<contract-id>/sign \
  -H "Content-Type: application/json" \
  -d '{}'
```

### Check Contract Status

```bash
curl http://localhost:3000/api/contracts/<contract-id>
```

### Mock E-Signature Webhook

```bash
curl -X POST http://localhost:3000/api/webhooks/esignature \
  -H "Content-Type: application/json" \
  -d '{
    "contract_id": "<contract-id>",
    "signature_status": "SIGNED",
    "provider_event_id": "550e8400-e29b-41d4-a716-446655440002"
  }'
```

### Mock Payment Webhook

```bash
curl -X POST http://localhost:3000/api/webhooks/payment \
  -H "Content-Type: application/json" \
  -d '{
    "contract_id": "<contract-id>",
    "payment_status": "PAID",
    "amount": 50000,
    "currency": "MYR",
    "provider_event_id": "550e8400-e29b-41d4-a716-446655440003"
  }'
```

## Further Documentation

For detailed technical reference, see the `docs/` directory:

| Document | Description |
|----------|-------------|
| [`docs/architecture-design.md`](docs/architecture-design.md) | Architecture decisions, data model, API response format, field validation rules, pipeline flow, failure handling, state ownership |
| [`docs/integration-design.md`](docs/integration-design.md) | ERPNext integration detail, outbox pattern, webhook flows, reconciliation |

## Assumptions, Limitations & Trade-offs

### Assumptions
- Single-tenant prototype — no multi-tenancy or user authentication
- Currency is always MYR (configurable via DTO)
- E-signature and payment providers are mocked via webhook endpoints
- ERPNext instance is pre-configured with company and service item
- `synchronize: true` in TypeORM for development (auto-create tables)

### Limitations
- No authentication/authorization on API endpoints
- No rate limiting
- No message queue (RabbitMQ/Kafka) — uses database-backed outbox
- No real payment gateway integration
- Reconciliation is basic (checks PROCESSING outbox events only)

### Trade-offs
- **Outbox pattern vs. message queue:** Chose outbox for simplicity and reliability without external dependencies
- **Cron polling vs. event-driven:** Simpler to implement and debug; would upgrade to event-driven in production
- **Direct ERPNext calls vs. abstraction:** Service layer abstracts ERPNext; could swap to other ERPs with minimal changes
- **TypeORM synchronize vs. migrations:** Using sync for prototype speed; would use migrations in production

## What I Would Improve With More Time

1. **Authentication & Authorization** — JWT-based auth with role-based access control
2. **Message Queue** — Replace outbox polling with RabbitMQ/Kafka for true async processing
3. **Rate Limiting** — Protect endpoints from abuse
4. **Database Migrations** — Proper migration files instead of `synchronize: true`
5. **Real Payment Gateway** — Stripe/PayPal sandbox integration
6. **Real E-Signature** — DocuSign/HelloSign sandbox integration
7. **Monitoring** — Prometheus metrics, health checks, structured logging
8. **Caching** — Redis cache for frequently accessed contracts
9. **Full CRM Frontend** — React/Vue dashboard with pipeline visualization
10. **Multi-tenancy** — Support multiple organizations
