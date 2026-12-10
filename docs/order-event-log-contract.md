# Order handoff event log API contract

## Repository boundary

This checkout is the Nuxt 4 frontend. The configured production API is a separate Django/DRF service (`NUXT_PUBLIC_API_BASE_URL`, default `https://api.printy.ke`); there are no backend apps, ORM models, migration directory, action views, or backend test suite in this repository. The matching backend change now exists in the `printy_api` repository (PR #18): append-only `jobs.OrderEvent` / `jobs.OrderEventReceipt` models, migration `jobs/0011`, the four endpoints below, and hooks on the quote, artwork, payment, production and dispatch actions. Deploy that API with or before this UI so receipts resolve end to end.

## Persistence and transaction requirements for the API service

Add an append-only `OrderEvent` model/table with a nullable FK to the order or quote, `event_type`, nullable actor FK, role snapshot, UTC `created_at`, and nullable JSON payload. Add `OrderEventReceipt` with event FK, recipient FK, nullable `delivered_at` and `seen_at`, and a unique constraint on `(event_id, recipient_user_id)`. Do not update/delete events. Create one receipt per intended recipient in the same `transaction.atomic()` as the domain action. The hooks must be confined to these handoffs:

| Event | Actor -> recipients |
| --- | --- |
| `quote_sent` | vendor/manager -> buyer |
| `artwork_uploaded` | buyer -> manager |
| `artwork_approved`, `artwork_rejected` | manager -> buyer |
| `payment_confirmed` | system -> vendor and manager |
| `production_update`, `dispatched` | vendor -> buyer |

Preserve the current quote, payment, and artwork business rules. Emit an event only after the existing action succeeds; do not generate receipts for unrelated status changes.

## API contract consumed by this frontend

- `GET /api/managed-jobs/<id>/timeline/`
- `POST /api/managed-jobs/<id>/timeline/mark-seen/`
- `GET /api/quote-requests/<id>/timeline/`
- `POST /api/quote-requests/<id>/timeline/mark-seen/`

Timeline GET returns ascending events (`created_at` oldest first) with actor details, payload, `is_sender` for the authenticated viewer, and that viewer's relevant receipt rows only when the viewer is the event sender. On the first authenticated recipient fetch, set `delivered_at` only if null; delivery is not seen. `mark-seen` sets `seen_at` only for unseen receipts belonging to the current user and events on that authorized order/quote, using `COALESCE`/conditional update semantics. Return 404/403 without leaking data if the viewer is not a member. These operations must be idempotent.

Event response shape expected by `app/shared/order-events.ts`:

```json
{
  "events": [{
    "id": 123,
    "event_type": "quote_sent",
    "actor_user_id": 17,
    "actor_role": "manager",
    "actor_name": "Amina",
    "created_at": "2026-12-10T08:19:00Z",
    "payload": {},
    "is_sender": true,
    "receipts": [{
      "recipient_user_id": 42,
      "recipient_name": "Buyer",
      "delivered_at": "2026-12-10T08:20:00Z",
      "seen_at": null
    }]
  }]
}
```

## Service-side tests (implemented in `printy_api` PR #18)

1. Create a handoff and assert event plus one row per intended recipient commit atomically.
2. Sender sees one grey tick before recipient fetch; a recipient GET sets `delivered_at` and sender then sees two grey ticks; opening the order invokes mark-seen, and sender then sees blue ticks.
3. A different user's GET cannot read the event or any receipt.
4. Repeated GET/mark-seen calls preserve the first non-null delivery/seen timestamps.
5. Failed existing actions produce no event; existing quote, payment, and artwork flow tests remain green.
