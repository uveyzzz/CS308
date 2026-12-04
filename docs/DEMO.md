# Progress demo script (week 11, 7–11 December)

Sıla leads and introduces each part. Every member presents their own code. Target: **15 minutes of flows + 5 minutes of questions**. Fill in the presenter names at the rehearsal.

## Before the demo

- Backend runs against the Supabase demo database (see README, "Connecting to Supabase"). Flyway applies V1–V8 on start, including `V8__seed_catalog.sql`, so the catalog is there without manual steps.
- Frontend: `npm run dev` in `frontend/`. Open <http://localhost:5173>.
- Run the checklist below once on the demo database **before** the rehearsal and again the morning of the demo.
- Staff passwords are shared in the team chat, not in the repo.

## Accounts and cards

| Who | Login | Use |
|---|---|---|
| Customer | register a new one live (e.g. `demo1@example.com`) | browse, cart, order, review |
| Product manager | `product.manager@store.test` | deliveries, approve comments |
| Sales manager | `sales.manager@store.test` | staff area |
| Support agent | `support.agent@store.test` | staff area |

| Card number | Result |
|---|---|
| `4111 1111 1111 1111` | approved |
| `4000 0000 0000 9995` | declined, insufficient funds |
| `4000 0000 0000 0002` | declined by the bank |
| `4111 1111 1111 1112` | invalid number (fails Luhn check) |

## Seed data to show

- Discounted: Stylish Denim Jacket (30%), Linen Summer Dress (20%), Classic White Sneakers (15%), Canvas Tote Bag (10%)
- Out of stock: Canvas Tote Bag
- Low stock ("Only 4 left"): Leather Belt

## Flows

| # | Flow (about) | Presenter | Requirement | Steps |
|---|---|---|---|---|
| 1 | Catalog and categories (2 min) | Sıla | 1 | Home page, open the category menu (Women > Tops), open a category page, show the discounted price. |
| 2 | Search and sort (2 min) | | 7 | Search "jacket", then sort by price and by popularity. |
| 3 | Product details and stock (2 min) | | 9, 3 | Open Wool Overcoat: model, serial number, warranty, distributor. Show Canvas Tote Bag (out of stock) and Leather Belt (low stock); out-of-stock variants cannot be added. |
| 4 | Cart, login, checkout (3 min) | | 4 | As a guest add two items, register, the cart merges. Pay with `4000 0000 0000 9995` (declined), then `4111 1111 1111 1111` (approved). Show the invoice (PDF) and the mail in the test inbox. |
| 5 | Delivery (1 min) | | 4, 5 | Log in as product manager, Deliveries: move the order PROCESSING > IN_TRANSIT > DELIVERED. |
| 6 | Reviews (3 min) | | 5 | Log out: "Log in to review". Log in as the customer, rate 5 stars with a comment: thanks + "will appear after approval", the rating and average update at once. Submit again: "You have already reviewed this product". Show a product that was never delivered: the 403 message. |
| 7 | Comment approval (1 min) | | 5 | As product manager approve the comment; refresh the product page, the comment is visible. |

Order matters: flow 4 creates the order that 5 delivers and 6 reviews. For the 403 case in flow 6 order a second product and review it before delivering it.

## Checklist on the Supabase demo database

- [ ] Backend starts, Flyway log shows V8 applied
- [ ] Home page shows categories and products
- [ ] All three staff accounts can log in
- [ ] Flows 1 to 7 run with a fresh customer
- [ ] Test inbox receives the invoice mail

## Rehearsal

At least two days before the demo, with the whole team, timed. Note the time per flow here and leave time for questions.

| Date | Total time | Notes |
|---|---|---|
| | | |
