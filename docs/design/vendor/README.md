# Vendor specs

Third-party API specs kept as downloaded, for reference when coding adapters. Do not edit them; replace the file when the vendor publishes a new version.

| File | Vendor | Source | Licence | Used by |
|---|---|---|---|---|
| [zalopay-openapi.yaml](zalopay-openapi.yaml) | ZaloPay Open API v2 (OpenAPI 3) | [zalopay-oss/zalopay-nodejs `specs/zlp.yaml`](https://github.com/zalopay-oss/zalopay-nodejs/blob/main/specs/zlp.yaml), last updated 2023-07-20, downloaded 2026-12-12 | Apache-2.0 | `backend/src/modules/payment/zalopay-payment.gateway.ts` (UC-31, UC-33) |

## ZaloPay: what the adapter uses

| Call | Endpoint (sandbox `https://sb-openapi.zalopay.vn`) | MAC (HMAC-SHA256) | Notes |
|---|---|---|---|
| Create order | `POST /v2/create` | key1 over `app_id\|app_trans_id\|app_user\|amount\|app_time\|embed_data\|item` | `app_trans_id` = `payment_attempts.reference`: `yyMMdd` (giờ Việt Nam) + chữ số mã đơn + 2 chữ số lần thanh toán. `redirect_url` và `embed_data.redirecturl` đưa Buyer về trang kết quả |
| Callback | `POST /api/v1/payments/webhooks/zalopay` (ours) | key2 over `data` | Body `{ data, mac, type }`; only for successful payments. Answer `{ return_code: 1 }`, or `-1` when the MAC is wrong |
| Query order | `POST /v2/query` | key1 over `app_id\|app_trans_id\|key1` | `return_code` 1 success, 2 fail (`sub_return_code` -322 or -54 expired), 3 processing |
| Refund | `POST /v2/refund` | key1 over `app_id\|zp_trans_id\|amount\|description\|timestamp` | `m_refund_id` = `yyMMdd_appid_xxx`; `zp_trans_id` comes from a query first. `return_code` 1 only means the request was received |
| Query refund | `POST /v2/query_refund` | key1 over `app_id\|m_refund_id\|timestamp` | Final refund result: `return_code` 1 success, 2 fail, 3 processing. Called right after an accepted refund and before every retry |

## Not covered by the spec

| Item | What we do | Check |
|---|---|---|
| Callback payload and key | Not in the yaml. Taken from [docs.zalopay.vn callback page](https://docs.zalopay.vn/docs/specs/callback/) ("callback key") and ZaloPay's sample code (key2) | Confirm with the first real sandbox payment |
| Sandbox credentials | Not in the yaml. Use the shared demo app `app_id` 554 listed on ZaloPay's [start page](https://docs.zalopay.vn/en/start/) (its key1 passed `/create` and `/query` on 2026-12-14; the 2553 sample keys in the v2 overview are rejected with `-402`); an own app comes from the sandbox merchant portal <https://sbmc.zalopay.vn> (App integrated management). Keys go only in `backend/.env`, never in the repo | See [setup.md](../../setup.md) |
| Paying in sandbox | App 554 only shows a QR code: scan it with the ZaloPay sandbox app from [Test wallets](https://docs.zalopay.vn/docs/developer-tools/test-instructions/test-wallets). The gateway page says test cards are not available for this app | Tried on 2026-12-28 |
| Refund blocked in sandbox | `POST /v2/refund` answers HTTP 403 from nginx before reading the request, for any key. `ZALOPAY_REFUND_MODE=mock` simulates this step only: the payment is still checked with `/v2/query`, and the refund id starts with `MOCK-REFUND-`. Set `live` when ZaloPay opens the API | Tried on 2026-12-28 |
| Order expiry at ZaloPay | No expiry field in the spec, so none is sent. Our own 15-minute rule cancels the order; a payment that arrives later is refunded (UC-33 Alt-09) | |
