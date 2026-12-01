# Debug: "An unexpected server error occurred."

Date: 2026-12-01 · Branch: `arena/ada88eb4-printy-ui` · Backend repo audited: `WillieIlus/printy_api` (main @ `06f0a17`)

## Summary

The string **is not produced by this frontend**. It is the response body of the Django
backend's `handler500` for any *unhandled* exception on an `/api/*` path:

- `printy_api/common/views.py:19` — `api_server_error()` (wired at `config/urls.py:19`)
- Body (HTTP 500):

  ```json
  {"code":"SERVER_ERROR","message":"An unexpected server error occurred.","reason":"Please try again later.","field_errors":{},"suggestions":[]}
  ```

The UI surfaces that `message` verbatim:

1. **Toasts / inline errors** — `app/shared/api.ts:208` `getApiErrorMessage()` extracts
   `payload.message` from the 500 body (112 call sites across pages/stores).
2. **Error page** — `app/shared/api.ts:368` throws `createError({ statusCode, message })`
   and `app/error.vue` displayed it (see *UI hardening* below).

Three distinct backend bugs reproduce the exact 500 (four endpoints). All were confirmed
live against `manage.py runserver --settings=config.test_settings` (SQLite).

## Reproduced root causes (backend)

### Bug 1 — `GET|POST /api/shops/<id>/products/` and `/api/shops/<id>/products/<pk>/`

```
django.core.exceptions.FieldError: Cannot resolve keyword 'shop' into field.
  api/views.py:1869 ShopProductViewSet
  api/views.py:1883 get_queryset → Product.objects.filter(shop=shop)
```

`catalog/models.py:91` — `Product` is a **global catalog entry** ("Canonical product
catalog entry. Shop-specific pricing lives in rate tables.") and has **no `shop` FK**
(only `category` → `ProductCategory`, which itself may be global with `shop=null`).
The viewset was written against a `Product.shop` relation that does not exist, so
*every* list/retrieve raises `FieldError` → 500. `perform_create` (`serializer.save(shop=…)`),
`_get_product` (`api/views.py:1926`) and the product-image routes are equally broken.

Repro: `curl -H "Authorization: Bearer $T" $API/api/shops/<id>/products/` → 500.

**Fix (printy_api):** either add the missing `Product.shop` FK (+ migration) so the
API contract holds, or rewire `ShopProductViewSet` to the real relation
(e.g. scope by `category__shop`) and drop `shop=` from `perform_create`.

### Bug 2 — `POST /api/machines/<id>/printing-rates/` (duplicate row)

```
sqlite3.IntegrityError: UNIQUE constraint failed:
  pricing_printingrate.machine_id, pricing_printingrate.sheet_size, pricing_printingrate.color_mode
  api/views.py:1789 perform_create → pricing/models.py save
```

Unique constraint: `pricing/models.py:470-479` (`PrintingRate.Meta`).
`api/serializers.py:1206 PrintingRateSerializer` has **no duplicate pre-check**, so a
second create for the same machine/sheet/color (empty body is enough — both rows default
to `A4`/`BW`) hits the constraint uncaught → 500. First create returns 201, the second 500.

**Fix (printy_api):** pre-validate in `PrintingRateSerializer.validate()` the way
`PaperSerializer` already does (`api/serializers.py:1132` — "This shop already has paper
with this sheet size, GSM, and paper type.") → 400 instead of 500.

### Bug 3 — `POST /api/shops/<id>/finishing-rates/` (duplicate row)

```
sqlite3.IntegrityError: UNIQUE constraint failed: index 'unique_finishing_rate_identity'
  api/views.py:1804 ShopFinishingRateViewSet
  api/views.py:1824 perform_create → pricing/models.py:837 save
```

Constraint: `pricing/models.py:728-743` — Coalesce-extended unique over
`(shop, slug, charge_unit, billing_basis, side_mode, thickness_microns, is_single_sided_only, min_qty)`.
`api/serializers.py:1262 FinishingRateSerializer.validate()` only normalizes lamination
defaults — **no uniqueness check** — so posting the same rate twice → 500 (first 201).

**Fix (printy_api):** same pattern — pre-check the identity tuple in `validate()` → 400.

## Reachability from this UI: none (verified)

| Sweep | Coverage | 500s |
|---|---|---|
| UI registry × GET/POST × auth/anon | 187 resolved paths (all of `app/shared/api-paths.ts`, templates expanded) | 1 (Bug 2 — path exists in registry but **no call site**) |
| UI registry × GET/POST/PATCH/PUT/DELETE + auth | 89 literal paths → 445 requests | 0 |
| Realistic payloads / real DB objects | calculator drafts, quote CTA, intake, notifications, dashboards, auth, profile, mpesa stk-push, query-param variants (`quantity`, `filter`, `cursor`, `search`, `page_size`) | 0 on UI-reachable endpoints |
| Backend test suite | 1999 passed, 1 skipped | does not cover these three cases |

Static checks agree: `shop.createPaper / createFinishing / createMachine`
(`app/stores/shop.ts:93/167/221`) and `API.shop.printingRates` / `API.rateCard.*` have
**zero call sites** in `app/`; `GET …/products/` is not in the API registry at all;
the backend access log for this session contains **no browser traffic**.

**Conclusion:** with the current `printy_ui` code a user cannot trigger the message.
The sighting came from an environment that calls those endpoints directly (production
backend data, another client such as the mobile app, or an older/different build).
The message itself is the backend's generic 500 envelope — *any* new unhandled backend
exception will emit the same string, so the three fixes above should land in
`printy_api` (they are out of scope for this repository/branch).

## UI hardening shipped with this debug

`app/error.vue` previously read **only** `error.statusMessage`, but API failures are
thrown as `createError({ statusCode, message })` (`app/shared/api.ts:368`) — `message`
is set, `statusMessage` stays empty — so a 500 reaching the error page rendered a bare
`Error 500` under the heading *"We couldn't find that page."* with no explanation.

Now:

- the displayed message falls back to `error.message`, so the backend's text
  ("An unexpected server error occurred.") is actually shown;
- non-404 errors get honest copy ("Something went wrong." + retry guidance) instead of
  the 404 wording.

## Verification

- `yarn build` ✅ · `yarn typecheck` ✅ · `yarn test` ✅ (no active unit tests; suite is archived)
- Backend repro script: `/tmp/repro500.py` (run against `printy_api` with `config.test_settings`).
