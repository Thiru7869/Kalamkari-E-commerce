# API Documentation

Project: Sri Vijaya Lakshmi Fine Kalamkari Arts  Status: Draft
Owner: [TBD: need a named backend lead; from the store owner; blocks review sign-off (Q-03)]  Last updated: 2026-12-03
Update rule: when a route handler or server action is added, removed or changes its access or limit.
Related: [SYSTEM_DESIGN](SYSTEM_DESIGN.md) · [SECURITY_ARCHITECTURE](SECURITY_ARCHITECTURE.md)

Style: internal API for this site only. No public versioning. Writes are server actions; route handlers cover payments, files, streaming and machines. Statements are IMPLEMENTED (code inspection) unless labelled; behaviour is UNVERIFIED.

## Route handlers

| Route | Method | Access | Limit | Notes |
|---|---|---|---|---|
| `/api/auth/[...nextauth]` | GET, POST | Auth.js | `signin` on sign-in POST | [INFERRED] handler file not opened |
| `/api/razorpay` | POST | Session owner, admin or signed order cookie for `create`; signature for `verify` | `payment` | 503 unconfigured; 202 pending; 409 not payable |
| `/api/razorpay/webhook` | POST | HMAC signature over raw body | none, signed | 400, 401, 503; 500 asks for retry |
| `/api/cron/expire-orders` | GET | `Bearer CRON_SECRET` | none, secret | Returns counts |
| `/api/search?q=` | GET | Public | `search` | ≤80 characters, ≤8 hits |
| `/api/quick-view/<slug>` | GET | Public, active pieces | `quickView` | `no-store` |
| `/api/assistant` | POST | Public | `assistant` | Server-sent events; bounded history |
| `/api/client-error` | POST | Public | `clientError` | 4 kB cap, 204 |
| `/api/csp-report` | POST | Public | `cspReport` | 8 kB cap, 204 |
| `/api/health` | GET, HEAD | Public | none | 200 or 503 |
| `/media/product/<id>` | GET | Public | none | ETag, one-day cache |
| `/account/export` | GET | Session | `accountExport` | Private attachment |
| `/admin/newsletter/export` | GET | Admin | `adminWrite` | CSV |
| `/admin/products/<id>/images` | POST | Admin | `adminWrite` | One image; 403, 413, 415, 409, 404 |

## Server actions

| File | Actions | Access |
|---|---|---|
| `cart.ts` | addToCart, updateCartItem, removeCartItem, toggleWishlist | Own cart or session; limited |
| `checkout.ts` | placeOrder | Public; address and email limits |
| `forms.ts` | submitEnquiry, subscribeNewsletter, submitReview | Public with honeypot; review needs a delivered purchase |
| `track-order.ts` | lookupOrder | Number and email; two limits |
| `guest-orders.ts` | cancelGuestOrder, requestGuestReturn | Signed cookie, guest orders only |
| `account.ts` | updateProfile, saveAddress, setDefaultAddress, deleteAddress, cancelOrder, requestReturn, deleteMyAccount | Session, own rows |
| `unsubscribe.ts` | unsubscribeByToken | Signed token |
| `product-view.ts` | recordProductView | Public, limited |
| `admin.ts` | updateOrderStatus, updateShipping, markEnquiryHandled, setProductStatus, setProductStock | `checkAdminWrite`; see ISSUE-001 for `setProductStock` |
| `admin-products.ts` | createProduct, updateProduct, moveProductImageAction, removeProductImageAction, saveProductImageAlt | `checkAdminWrite` |
| `admin-refunds.ts` | startRefund, recordManualRefundAction, retryRefundAction, moveReturnAction | `checkAdminWrite` |

## Conventions

| Topic | Behaviour |
|---|---|
| Errors | Actions return `{ ok, error }` or `{ status, message, errors }`; handlers return JSON with HTTP status |
| Validation | Zod schemas, with gaps noted in SUG-013 |
| Money | Integer paise on the wire; admin refund input is rupees text converted once |
| Pagination | Page-based from the URL: listings, type pages (8), admin lists (25, [DOCUMENTED] `CLAUDE.md`) |
| Idempotency | Checkout token, webhook event id, refund row id, conditional claims |

## Rate limits

The names in the route table refer to limits whose values live only in `src/lib/rate-limit-core.ts`. Upstash is used when configured, with a per-instance fallback.
