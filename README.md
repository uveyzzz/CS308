# CS308 Online Store

The shared GitHub repository for the CS308 Group Project (Sabancı University, Software Engineering).

| Part | Stack |
|---|---|
| Backend | Java 21, Spring Boot 3.5 (Web, JPA, Security, Validation), Flyway |
| Database | PostgreSQL 16 (local Docker for development, Supabase for the shared/demo DB) |
| Frontend | React 19, Vite, React Router |
| Tests | JUnit 5 + Mockito + MockMvc (backend), Vitest + Testing Library (frontend) |

## Project layout

```
backend/    Spring Boot API        (http://localhost:8080, all routes under /api)
frontend/   React app              (http://localhost:5173, proxies /api to the backend)
docker-compose.yml                  local PostgreSQL
.github/    CI, PR and bug templates
```

## Getting started

Requirements: JDK 21, Maven 3.9+, Node 22+, Docker.

```bash
# 1. Database and the test mail inbox (Mailpit)
docker compose up -d

# 2. Backend (first time: copy backend/.env.example to backend/.env and set JWT_SECRET and TAX_ID_KEY)
cd backend
mvn spring-boot:run          # tests: mvn test

# 3. Frontend (new terminal)
cd frontend
npm install
npm run dev                  # tests: npm test
```

Open http://localhost:5173. The home page shows "Backend is up" when everything is connected.
Emails the backend sends (invoices, returns, wishlist discounts) land in Mailpit at http://localhost:8025, never in a real mailbox.

`backend/.env` is gitignored. Never commit it.

## Connecting to Supabase

Local development uses the Docker Postgres from `docker-compose.yml`. The shared/demo environment uses Supabase: project **CS308 Store** in the `cs308-group` organization, region eu-west-2. Ask a teammate for an invite and for the database password; never share the password in the repo or the group chat.

1. In the Supabase dashboard open **Connect** and copy the **Session pooler** connection (port 5432).
2. Add these lines to `backend/.env`:

   ```properties
   DB_URL=jdbc:postgresql://aws-0-eu-west-2.pooler.supabase.com:5432/postgres?sslmode=require
   DB_USERNAME=postgres.njetjmvewckolkkpbruo
   DB_PASSWORD=<database-password>
   DB_POOL_SIZE=3
   ```

3. Start the backend. The log should show `Database: jdbc:postgresql://aws-0-eu-west-2.pooler.supabase.com...`, and Flyway applies any new migrations on startup. Remove the lines to go back to Docker.

The pooler has a small connection limit that the whole team shares, so use Docker for daily work.

## Database migrations

The schema is managed by Flyway; Hibernate only validates it (`ddl-auto: validate`).

- All schema changes are files in `backend/src/main/resources/db/migration/`, named
  `V<next number>__<description>.sql`. Never change the schema by hand in the Supabase dashboard.
- Never edit a migration that is already on `main`; add a new one instead.
- Agree on the next version number in the team chat before opening a PR, so two branches do not both add `V3`.
- Only run migrations that are final against Supabase: once applied there, a file cannot change.
- Every new table needs `ALTER TABLE <name> ENABLE ROW LEVEL SECURITY;` in its migration. Supabase can expose
  the public schema through its Data API; with this line that API sees nothing, and the backend still works.

## Accounts and roles

- The backend needs `JWT_SECRET` in `backend/.env`, at least 32 characters, or it does not start.
- It also needs `TAX_ID_KEY`: 32 random bytes in Base64 (`openssl rand -base64 32`). Customers' tax IDs are stored
  encrypted with it (AES-256-GCM, `common/TaxIdConverter`); the database only ever holds the encrypted value.
  Everyone who connects to the shared Supabase database must use the same key, so ask a teammate for it.
  A lost key makes every stored tax ID and address unreadable. Never commit it, and never log a tax ID.
- The addresses of orders and users are encrypted with the same key (`common/AddressConverter`, SCRUM-83) and start with
  `enc:` in the database. `V17__EncryptAddresses` encrypted the older rows. It is a Java migration, next to the
  converter, because SQL does not know the key. Read addresses through the entities: the `delivery_list` view shows
  them encrypted. Amounts stay readable, because the sales report adds them up in the database.
- The profile (`PATCH /api/me`, requirement 14) changes only the fields it is sent; a left-out field keeps its value.
  - `fullName`, `homeAddress`, `billingAddress` (the checkout default; each order keeps its own copy).
  - `taxId`: 10 or 11 digits.
  - `gender`: `FEMALE`, `MALE`, `OTHER` or `PREFER_NOT_TO_SAY`. Sign-up takes it too, optionally.
  - `birthDate`: `YYYY-MM-DD`, before today and not before 1900.
  - For the optional fields an empty value removes it.
  - `email` needs `currentPassword` as well, so a stolen token alone cannot take over the account. A wrong
    password gives 400 (not 401, which would log the user out); an address someone else uses gives 409.
    The token holds the user id, not the email, so the session keeps working and the next login uses the new email.
- Sign-up always creates a `CUSTOMER`. The staff accounts come from the `V2` migration:
  `sales.manager@store.test`, `product.manager@store.test` and `support.agent@store.test`.
  Their password is shared in the team chat, never in the repo.
- Login tokens carry the user id and role. A role change applies after the next login.
- Admin endpoints live under `/api/admin/products/**` (`PRODUCT_MANAGER`), `/api/admin/sales/**` (`SALES_MANAGER`)
  and `/api/admin/support/**` (`SUPPORT_AGENT`). Put `@PreAuthorize("hasRole('...')")` on each admin controller.
  `SecurityConfig` also guards these paths, so a forgotten annotation cannot open one, and any other
  `/api/admin/**` path is closed until it gets a rule.
- Anyone can read `/api/products/**` and `/api/categories/**`, but every other method there needs `PRODUCT_MANAGER`.
  The one exception is `POST /api/products/{id}/reviews`, which only a `CUSTOMER` may call; its rule sits above
  the product manager rule in `SecurityConfig`. Other customer actions need their own path, for example `/api/orders`.

## How we work

- **Jira:** every change belongs to a Jira issue (key like `SCRUM-14`).
- **Branches:** `main` is protected. Work on `feature/SCRUM-14-product-search` or `bugfix/SCRUM-20-cart-total`.
- **Commits:** start with the issue key: `SCRUM-14: add product search endpoint`. This links the commit to Jira.
- **Pull requests:** at least one review from a teammate working on a *different* feature, and green CI.
- **Tests:** every story comes with unit tests.
- **Bugs:** report them as Jira bugs (or GitHub issues with the bug template).
- **AI use:** allowed, but you must be able to explain every line you commit; demos include individual technical questions.

## API conventions

- All endpoints live under `/api`. Public: `/api/health`, `/api/auth/**`, `GET /api/products/**`, `GET /api/categories/**`.
  Everything else requires authentication.
- Errors always have the shape `{ "status", "message", "fieldErrors", "timestamp" }`.
- Paged lists always have the shape `{ "content", "page", "size", "totalElements", "totalPages" }`
  (`common/PageResponse`). `page` is zero-based, as in Spring.
- Catalog: `GET /api/products?page=0&size=12` returns product cards (products table only, newest first,
  max 48 per page); `GET /api/products/{slug}` returns one product with its details and variants.
- Wishlist (customers only): `GET /api/wishlist` returns the saved products as product cards, last added first;
  `PUT /api/wishlist/{productId}` saves one and `DELETE /api/wishlist/{productId}` removes it (both 204, both safe to repeat).
  When the sales manager gives a product a new or bigger discount, every customer who saved it gets an email
  (`wishlist/WishlistDiscountMailListener`), after the discount is saved and in the background, like the invoice email.
- Frontend code calls the backend through `frontend/src/api/client.js` (`apiFetch`), never `fetch` directly.
  For a file such as an invoice PDF use `apiFetchFile`, which sends the token the same way and returns a Blob.

## Orders and invoices

- `POST /api/orders` (customers only) places the order, charges the card and creates its invoice in one transaction.
  The response carries `invoiceId` and `invoiceNumber` (e.g. `INV-2026-000123`).
- Once that transaction has committed, the invoice PDF is emailed to the customer in the background
  (`order/InvoiceMailListener`). A rolled-back order sends nothing. If the mail fails, the order still stands,
  the error is logged and `invoices.emailed_at` stays empty; it is set when the mail is sent.
  Locally the mail goes to Mailpit; for another SMTP server set the `MAIL_*` values in `backend/.env` (see `.env.example`).
- `GET /api/orders/{id}/invoice` returns the invoice as JSON; `GET /api/orders/{id}/invoice/pdf` returns it as a PDF.
  Only the customer who placed the order can read them; another customer gets 404, and staff accounts get 403.
- Invoice amounts come from `order_items`, which keep the prices paid at purchase time.
- The invoice keeps a copy of the customer's tax ID from when it was issued (`invoices.customer_tax_id`, encrypted),
  and the PDF prints it. A later profile change does not alter an issued invoice. Without a tax ID, the line is left out.
- `GET /api/orders/mine?page=0&size=10` returns the logged-in customer's order history, newest first (max 50 per page):
  status, total, dates, lines and `invoiceNumber`. The customer comes from the token; there is no user id parameter.
  Every `GET /api/orders/**` endpoint is for customers only (403 for staff). The page is `/account/orders` ("My orders").
- `POST /api/orders/{id}/cancel` cancels the customer's own order while it is `PROCESSING`. The stock goes back, the
  sales count goes down and the card is refunded in full, in the same transaction: if the refund fails, the order is not
  cancelled. 409 once it is in transit, delivered or cancelled; 404 for another customer's order. The invoice stays as a record.
- `POST /api/orders/{id}/returns` with `{ "orderItemId", "quantity", "reason" }` asks to return products of the customer's
  own delivered order, up to 30 days after the purchase. The refund is the price paid on the order line.
- `GET /api/admin/sales/returns?open=true` lists the returns for the sales manager (oldest first, `open` is optional).
  `PATCH /api/admin/sales/returns/{id}` with `{ "status" }` moves one: `REQUESTED` to `APPROVED` or `REJECTED`, then
  `APPROVED` to `REFUNDED` when the product is back in the store. The refund gives the stock back and calls the mock bank
  in one transaction. The customer gets an email after each step.
- A refund creates a return invoice (`RET-2026-000003`) in the `invoices` table, with `return_request_id` set. It has the
  same PDF, email, print and detail page as a sales invoice. `GET /api/admin/sales/invoices` lists both kinds, or one
  with `type=SALE` or `type=RETURN`. The amount is positive on both kinds, so a report must subtract the returns.
  The customer downloads it from `GET /api/orders/{id}/returns/{returnId}/invoice/pdf`.

## Test cards (mock bank)

`POST /api/orders` charges the card through a pretend bank (`payment/MockBankPaymentGateway`). No real money moves.

| Card number | Result |
| --- | --- |
| `4111 1111 1111 1111` (or any other number that passes the Luhn check) | Approved |
| `4000 0000 0000 9995` | Declined: `Insufficient funds` |
| `4000 0000 0000 0002` | Declined: `Payment declined by the bank` |
| A number that fails the Luhn check, e.g. `4111 1111 1111 1112` | Declined: `Invalid card number` |

Send the number without spaces. A declined payment returns **402** with the reason in `message`,
and nothing is saved: no order and no stock change. Only the last 4 digits are ever stored.
