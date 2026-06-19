# Integration Design Document — Layer 2

## Overview

This document describes the integration design between the custom CRM (NestJS) and ERPNext (accounting/invoicing backend). The key flow is:

**Contract signed → ERPNext Sales Invoice created → Invoice ID stored in CRM → Payment status tracked**

---

## 1. What Event Triggers Invoice Creation

Invoice creation is triggered when a contract's `signature_status` becomes `SIGNED`. This can happen via two paths:

| Path | Endpoint | Description |
|------|----------|-------------|
| Manual signing | `POST /contracts/:id/sign` | Direct API call |
| E-signature webhook | `POST /webhooks/esignature` | External provider callback |

Both paths perform the same actions in a single database transaction:
1. Update `signature_status = SIGNED`
2. Update `contract.status = SIGNED`
3. Update `invoice_status = PENDING`
4. Update lead `stage = SIGNED`
5. Insert outbox event with `event_type = CREATE_INVOICE`

The outbox event is then picked up by the background worker.

---

## 2. What Payload Is Sent to ERPNext

### Customer Creation
```json
{
  "customer_name": "John Tan",
  "customer_type": "Individual",
  "customer_group": "Individual",
  "territory": "All Territories"
}
```
> `customer_group` and `territory` are configurable via `ERPNEXT_CUSTOMER_GROUP` and `ERPNEXT_TERRITORY` env vars.

### Sales Invoice Creation
```json
{
  "customer": "John Tan",
  "company": "CRM Demo Company",
  "items": [
    {
      "item_code": "SERVICE-001",
      "qty": 1,
      "rate": 50000,
      "description": "Service Package A"
    }
  ],
  "currency": "MYR",
  "custom_crm_contract_id": "contract-uuid"
}
```

The `custom_crm_contract_id` field is a custom field added to the Sales Invoice doctype in ERPNext. This allows the reconciliation job to find invoices by CRM contract ID.

---

## 3. Which ERPNext Endpoint Is Used

| Operation | ERPNext Endpoint | HTTP Method |
|-----------|-----------------|-------------|
| Create Customer | `/api/resource/Customer` | POST |
| Create Sales Invoice | `/api/resource/Sales Invoice` | POST |
| Get Invoice | `/api/resource/Sales Invoice/{name}` | GET |
| List Invoices (by filter) | `/api/resource/Sales Invoice` | GET |

All endpoints use ERPNext's REST API which returns:
```json
{
  "data": {
    "name": "ACC-SINV-2026-00001",
    "customer": "John Tan",
    "grand_total": 50000
  }
}
```

---

## 4. How ERPNext Authentication Is Handled

**Method:** Token-based authentication via environment variables.

```typescript
// From environment
const apiKey = process.env.ERPNEXT_API_KEY;
const apiSecret = process.env.ERPNEXT_API_SECRET;

// HTTP header
Authorization: token ${apiKey}:${apiSecret}
```

**Configuration in `.env`:**
```env
ERPNEXT_API_KEY=your_api_key_here
ERPNEXT_API_SECRET=your_api_secret_here
```

**How keys are generated:**
1. Login to ERPNext as Administrator
2. Navigate to Setup > User > Administrator
3. Scroll to "API Access" section
4. Click "Generate Keys"
5. Copy both API Key and API Secret to `.env`

---

## 5. How CRM Stores ERPNext Invoice Reference

After the outbox processor successfully creates a Sales Invoice in ERPNext:

1. ERPNext returns `{ "data": { "name": "ACC-SINV-2026-00001" } }`
2. Processor extracts `data.name` as the invoice ID
3. Processor updates the contract:
   ```typescript
   contract.erpnext_invoice_id = "ACC-SINV-2026-00001";
   contract.invoice_status = InvoiceStatus.CREATED;
   ```
4. Processor updates lead stage to `INVOICED`

The invoice ID is stored in `contracts.erpnext_invoice_id` and can be queried via `GET /contracts/:id`.

---

## 6. How Invoice Creation Status Is Tracked

Status is tracked at **two levels:**

### Contract Level (`contracts.invoice_status`)
| Status | Meaning |
|--------|---------|
| `NONE` | No invoice needed yet (contract not signed) |
| `PENDING` | Contract signed, invoice creation queued |
| `CREATED` | Invoice successfully created in ERPNext |
| `FAILED` | Invoice creation failed after max retries |

### Outbox Level (`outbox_events.status`)
| Status | Meaning |
|--------|---------|
| `PENDING` | Waiting to be processed |
| `PROCESSING` | Currently being processed |
| `COMPLETED` | Successfully processed |
| `FAILED` | Failed after max retries |

---

## 7. What Happens If ERPNext Is Down

**Scenario:** Outbox processor calls ERPNext but gets a network error or timeout.

**Handling:**
1. Processor catches the error
2. Calls `outboxService.markFailed(event.id, error.message, event.retry_count)`
3. `markFailed` increments `retry_count` and sets `next_retry_at`:
   ```
   next_retry_at = now + (5s × 2^retry_count)
   ```
4. If `retry_count < max_retries` (3), status stays `PENDING`
5. On next poll (configurable, default 5 seconds later), processor skips events where `next_retry_at > now`
6. After `next_retry_at`, the event becomes eligible for processing again

**Result:** The contract signing succeeds immediately. Invoice creation is deferred until ERPNext recovers.

---

## 8. What Happens If ERPNext Returns an Error

**Scenario:** ERPNext returns 400/500 (e.g., invalid payload, missing configuration).

**Handling:**
Same as network error — the error message is captured in `last_error`:
```json
{
  "status": "PENDING",
  "retry_count": 1,
  "last_error": "Failed to create Sales Invoice in ERPNext: Invalid Customer",
  "next_retry_at": "2026-06-18 03:29:35"
}
```

After 3 retries, status becomes `FAILED` and the event must be manually retried via `POST /outbox/:id/retry`.

---

## 9. What Happens If the Same Event Is Delivered Twice

**Three layers of idempotency protection:**

### Layer 1: Contract Signing
- Check `signature_status === SIGNED` → 409 Conflict
- Check `signature_provider_event_id === dto.provider_event_id` → 409 Conflict

### Layer 2: Outbox Events
- `idempotency_key` has a unique constraint in the database
- If a duplicate outbox event is inserted, the database rejects it

### Layer 3: ERPNext Invoice
- Before creating, check `contract.invoice_status === CREATED` → skip
- The outbox processor checks this before making the ERPNext API call

---

## 10. What Happens If ERPNext Creates Invoice But CRM Doesn't Get Response

**Scenario:** ERPNext creates the invoice (200 OK) but the network drops before CRM receives the response.

**Handling:**
1. Outbox event stays `PROCESSING` (CRM never marked it `COMPLETED`)
2. On next poll, the event is skipped (status is not `PENDING`)
3. **Reconciliation job** (configurable, default every 15 minutes) finds PROCESSING events:
   ```typescript
   const invoiceId = await erpNextService.findInvoiceByContractId(contractId);
   if (invoiceId) {
     // Sync invoice ID to CRM
     contract.erpnext_invoice_id = invoiceId;
     contract.invoice_status = InvoiceStatus.CREATED;
   }
   ```
4. Reconciliation queries ERPNext by `custom_crm_contract_id` to find the invoice
5. If found, updates CRM and marks outbox event as `COMPLETED`

---

## 11. How Retries Work

### Retry Mechanism
```
next_retry_at = now + (5s × 2^retry_count)
```

| Retry # | Backoff | Cumulative Wait |
|---------|---------|-----------------|
| 0 | 5s | 5s |
| 1 | 10s | 15s |
| 2 | 20s | 35s |

### Retry Flow
1. Outbox processor polls every 5 seconds (configurable via `OUTBOX_POLL_INTERVAL_MS`)
2. Query: `SELECT * FROM outbox_events WHERE status = 'PENDING' AND next_retry_at <= NOW() FOR UPDATE SKIP LOCKED`
3. Events with `next_retry_at > now` are skipped
4. After 3 retries → status = `FAILED`

### Manual Retry
```bash
POST /outbox/:id/retry
```
Resets `retry_count = 0`, `status = PENDING`, `next_retry_at = NOW()`.

---

## 12. How Failed Events Are Handled

**After max retries (3):**
- `outbox_events.status = FAILED`
- `outbox_events.last_error` contains the error message
- `contracts.invoice_status = PENDING` (unchanged — invoice not created)

**Manual intervention:**
1. Check `GET /outbox/:id` to see error details
2. Fix the root cause (e.g., fix ERPNext config, restart ERPNext)
3. Call `POST /outbox/:id/retry` to reset and retry

**Contract remains in SIGNED state** — the signing operation is not rolled back. Only invoice creation is deferred.

---

## 13. How Payment Webhook Events Update the CRM

**Endpoint:** `POST /webhooks/payment`

**Request:**
```json
{
  "contract_id": "contract-uuid",
  "payment_status": "PAID",
  "amount": 50000,
  "currency": "MYR",
  "provider_event_id": "payment_event_001"
}
```

**Success Response (200):**
```json
{
  "success": true,
  "message": "Webhook processed successfully",
  "data": {
    "message": "Payment status updated to PAID"
  }
}
```

**Error Response (409 - Duplicate):**
```json
{
  "success": false,
  "message": "Duplicate provider_event_id — webhook already processed",
  "errors": null
}
```

**Error Response (400 - No Invoice):**
```json
{
  "success": false,
  "message": "Contract must have invoice_status=CREATED before payment. Current: PENDING",
  "errors": null
}
```

**Processing:**
1. Find contract by `contract_id` → 404 if not found
2. Check `provider_event_id` uniqueness → 409 if duplicate
3. Check `payment_status` not already `PAID` → 409 if already paid
4. Verify `invoice_status === CREATED` → 400 if no invoice
5. Update `payment_status = PAID`
6. Store `payment_provider_event_id`
7. Update lead stage → `PAID`
8. **No invoice creation** — payment only updates status

---

## 14. How E-Signature Webhook Events Update the CRM

**Endpoint:** `POST /webhooks/esignature`

**Request:**
```json
{
  "contract_id": "contract-uuid",
  "signature_status": "SIGNED",
  "provider_event_id": "esign_event_001"
}
```

**Success Response (200):**
```json
{
  "success": true,
  "message": "Webhook processed successfully",
  "data": {
    "message": "Contract signed and invoice creation queued"
  }
}
```

**Error Response (409 - Duplicate):**
```json
{
  "success": false,
  "message": "Duplicate provider_event_id — webhook already processed",
  "errors": null
}
```

**Error Response (409 - Already Signed):**
```json
{
  "success": false,
  "message": "Contract is already signed",
  "errors": null
}
```

**Processing:**
1. Find contract by `contract_id` → 404 if not found
2. Check `provider_event_id` uniqueness → 409 if duplicate
3. Check `signature_status` not already `SIGNED` → 409 if already signed
4. **Begin transaction:**
   - Update `signature_status = SIGNED`
   - Update `status = SIGNED`
   - Update `invoice_status = PENDING`
   - Store `signature_provider_event_id`
   - Update lead stage → `SIGNED`
   - Insert outbox event `CREATE_INVOICE`
5. **Commit transaction**
6. Return 200 OK

The outbox event triggers invoice creation asynchronously (see flow diagram below).

---

## 15. How Reconciliation Works Between CRM and ERPNext

**Schedule:** Configurable via `RECONCILIATION_CRON` env var (default: every 15 minutes)

**Process:**
1. Query all outbox events with `status = PROCESSING`
2. For each event:
   - Check if contract already has `invoice_status = CREATED` → mark event `COMPLETED`
   - Query ERPNext: `GET /api/resource/Sales Invoice?filters=[["custom_crm_contract_id","=","contract-uuid"]]`
   - If invoice found → update contract with invoice ID, mark event `COMPLETED`
   - If not found → leave as `PROCESSING` (will be checked again)

**Purpose:** Handles the edge case where ERPNext creates the invoice but the CRM doesn't receive the response.

---

## Sequence Diagrams

### ERPNext Integration Sequence

```mermaid
sequenceDiagram
    participant U as API Client
    participant CRM as CRM NestJS
    participant DB as PostgreSQL
    participant OBX as Outbox Processor
    participant ERP as ERPNext

    U->>CRM: POST /contracts/:id/sign
    CRM->>DB: BEGIN TRANSACTION
    CRM->>DB: Update contract status=SIGNED
    CRM->>DB: Insert outbox_event CREATE_INVOICE
    CRM->>DB: COMMIT
    CRM-->>U: 200 OK contract signed

    loop Every 5 seconds
        OBX->>DB: SELECT pending events FOR UPDATE SKIP LOCKED
        OBX->>DB: Update status=PROCESSING
        OBX->>ERP: POST /api/resource/Sales Invoice
        alt Success
            ERP-->>OBX: 200 name ACC-SINV-2026-00001
            OBX->>DB: Update contract erpnext_invoice_id + invoice_status=CREATED
            OBX->>DB: Update outbox status=COMPLETED
            OBX->>DB: Update lead stage=INVOICED
        else ERPNext Down or Error
            OBX->>DB: Increment retry_count + set next_retry_at + log error
            Note over OBX: Backoff 5s then 10s then 20s
        end
    end
```

### E-Signature Webhook Flow

```mermaid
sequenceDiagram
    participant ESP as E-Sign Provider
    participant CRM as CRM NestJS
    participant DB as PostgreSQL

    ESP->>CRM: POST /webhooks/esignature
    CRM->>DB: Check provider_event_id exists
    alt Duplicate Event
        CRM-->>ESP: 409 Conflict already processed
    else New Event
        CRM->>DB: BEGIN TRANSACTION
        CRM->>DB: Update contract signature_status=SIGNED
        CRM->>DB: Store provider_event_id
        CRM->>DB: Insert outbox_event CREATE_INVOICE
        CRM->>DB: COMMIT
        CRM-->>ESP: 200 OK
    end
```

### Payment Webhook Flow

```mermaid
sequenceDiagram
    participant PG as Payment Gateway
    participant CRM as CRM NestJS
    participant DB as PostgreSQL

    PG->>CRM: POST /webhooks/payment
    CRM->>DB: Check provider_event_id exists
    alt Duplicate
        CRM-->>PG: 409 Conflict
    else New Event
        CRM->>DB: Verify contract has invoice_status=CREATED
        CRM->>DB: Update payment_status=PAID
        CRM->>DB: Update lead stage=PAID
        CRM->>DB: Store provider_event_id
        CRM-->>PG: 200 OK
        Note over CRM: NO invoice creation here
    end
```

### System Architecture

```mermaid
graph LR
    subgraph "Docker Compose Stack"
        subgraph "CRM"
            API["NestJS API :3000"]
            PG[("PostgreSQL :5432")]
        end
        subgraph "ERPNext"
            ERPFE["Nginx Frontend :8080"]
            ERPBE["Backend Gunicorn"]
            MDB[("MariaDB")]
            RD[("Redis x2")]
            WS["Websocket"]
            WK["Workers + Scheduler"]
        end
    end
    CLIENT["Swagger UI / curl"] --> API
    API --> PG
    API -->|"REST API token auth"| ERPFE
    ERPFE --> ERPBE
    ERPBE --> MDB
    ERPBE --> RD
```

---

## Failure Handling Summary

| Scenario | Mechanism | Result | HTTP Status |
|----------|-----------|--------|-------------|
| ERPNext unavailable | Outbox retry with backoff | Invoice created when ERPNext recovers | N/A |
| ERPNext error | Outbox retry + `last_error` logged | Manual retry after fixing root cause | N/A |
| Duplicate contract sign | Check `signature_status` | 409 Conflict | 409 |
| Duplicate e-signature webhook | Check `provider_event_id` | 409 Conflict | 409 |
| Duplicate payment webhook | Check `provider_event_id` | 409 Conflict | 409 |
| Invoice already created | Check `invoice_status` | Skip duplicate creation | N/A |
| Network drop after ERPNext success | Reconciliation job | Invoice ID synced within 15 min | N/A |
| Missing required fields | `class-validator` | 422 with field-level errors | 422 |
| Invalid stage transition | Business rule validation | 400 Bad Request | 400 |
| Resource not found | Entity lookup failed | 404 Not Found | 404 |
| Secrets exposure | `.env` + `@nestjs/config` | Never hardcoded | N/A |
