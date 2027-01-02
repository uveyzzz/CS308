# Testing

Every demo needs at least 25 new unit tests, so every story comes with its tests in the same pull request.
CI runs all tests on every pull request and on every push to `main`; a red check blocks the merge.

## Frontend (Vitest + React Testing Library)

Run from the `frontend/` folder:

| Command | What it does |
|---|---|
| `npm test` | Runs all tests once (this is what CI runs) |
| `npm run test:watch` | Re-runs the affected tests on every save |
| `npm run test:coverage` | Runs all tests and writes a coverage report to `frontend/coverage/` (open `coverage/index.html`) |

Tests run in `jsdom`, a simulated browser. `src/test/setup.js` runs before every test file: it adds the
`jest-dom` matchers (`toBeInTheDocument()` and friends), and after each test it unmounts rendered components,
restores mocks and clears `localStorage`, so tests never leak into each other.

### Where tests live

- A test file sits next to the file it tests and has the same name with `.test`:
  `src/api/client.js` → `src/api/client.test.js`, `src/components/ProductCard.jsx` → `src/components/ProductCard.test.jsx`.
- Use `.test.jsx` when the test renders JSX, `.test.js` otherwise.
- Shared test helpers go in `src/test/`. Do not put production code there.
- One `describe` block per module or component; each `it` states one behaviour in plain English:
  `it('shows unreachable when the request fails')`.

### How to write them

- Test behaviour the user can see, not implementation details. Query by role or visible text
  (`getByRole('button', { name: 'Add to cart' })`, `findByText('Backend is up')`), not by CSS class.
- Use `await screen.findBy...` for anything that appears after a request or a state update.
- Never call the real backend. Mock `fetch` with `vi.spyOn(globalThis, 'fetch')`; see
  `src/api/client.test.js` and `src/components/BackendStatus.test.jsx` for examples.
- Components that use routing (`Link`, `useNavigate`) need a router in the test; wrap them in
  `<MemoryRouter initialEntries={['/some/path']}>` as in `src/App.test.jsx`.
- Use `@testing-library/user-event` for clicks and typing: `await userEvent.click(button)`.

## Backend (JUnit 5 + Mockito + MockMvc)

Run from the `backend/` folder: `mvn test` (CI runs `mvn -B verify`).

- Test classes mirror the package of the class they test under `src/test/java` and end in `Test`:
  `common/HealthController.java` → `common/HealthControllerTest.java`.
- Controllers: `@WebMvcTest` with `MockMvc`, mocking the services they call.
- Services: plain JUnit tests with Mockito mocks for repositories.
- Test method names describe the behaviour: `healthIsPublicAndReportsUp()`.

## Counting tests for the demo

We count one new `it(...)` (frontend) or `@Test` method (backend) as one unit test. Each one should check
real behaviour of our own code and be able to fail; a test that only exercises a library adds nothing.

## Concurrency (requirement 18)

Unit tests run one request at a time, so they cannot show what happens when many customers check out
at the same moment. `scripts/concurrency-test.mjs` does that: it sends real requests at the same time
to a running backend and its database and checks the stock afterwards.

### How to run it

1. Start the database and the backend locally (see the README). The script places real orders, so use
   your local database only. It refuses any address other than `localhost` or `127.0.0.1`.
   It cannot see which database the backend uses, so check the `Database:` line in the backend's log first:
   if it is the shared Supabase database, remove the `DB_*` lines from `backend/.env` and restart.
2. From the repository root (Node 18 or newer, nothing to install):

   ```
   node scripts/concurrency-test.mjs
   ```

   For a backend on another port: `API=http://localhost:8081 node scripts/concurrency-test.mjs`.
3. It prints one row per test and exits with 0 if all of them pass, 1 if any fails.

The script registers new customers for every run and picks three products that have stock. Before a test
it buys items with a helper customer until the stock is where the test needs it, so it works on any seed
data. Reset your local database afterwards if you want the demo stock back.

### What it checks

| Test | What happens at the same time | Expected |
|---|---|---|
| Last item | 2 customers order the last item of a variant | exactly 1 order (201), the other gets 409, stock is 0 |
| Many buyers | stock is 10 and 15 customers each order 1 | 10 orders, 5 answers of 409, stock is 0, units sold + stock left = 10, the sales count goes up by 10 |
| Double cancel | the same customer cancels the same order twice | one 200 and one 409, the stock goes back by 1 only once |

### How the locking works

- **Taking stock out.** `ProductVariantRepository.decreaseStock` is a single statement:
  `UPDATE product_variants SET stock_quantity = stock_quantity - :q WHERE id = :id AND stock_quantity >= :q`.
  PostgreSQL locks the row while it updates it. A second transaction that wants the same row waits until
  the first one commits, then checks `stock_quantity >= :q` again on the new value. If there is not
  enough left it updates 0 rows, and `OrderService.place` answers 409 and rolls the whole order back.
  Nobody reads the stock first and writes it later, so two checkouts cannot both see "1 left".
- **The database as the last guard.** `stock_quantity` has `CHECK (stock_quantity >= 0)` (V3), so even a
  bug in the code could not save a negative stock.
- **No deadlocks.** An order with several variants takes them out in ascending variant id order, and the
  sales counts in ascending product id order. Two orders that share variants therefore lock the rows in
  the same order, and one simply waits for the other.
- **Payment after stock.** The card is charged only after all the stock is reserved. A declined payment
  throws and the stock changes are rolled back with the rest of the transaction.
- **Cancelling.** `OrderService.cancel` first reads the order with `SELECT ... FOR UPDATE`
  (`@Lock(PESSIMISTIC_WRITE)` on `findWithLockByIdAndUserId`). A second cancel of the same order waits for
  that lock, then sees the status `CANCELLED` and gets 409, so the stock is given back once.
  A product manager shipping the order at the same moment waits for the same lock.
- **Giving stock back.** `increaseStock` adds to the current value in the database
  (`stock_quantity = stock_quantity + :q`), so a cancel and a new order at the same moment cannot
  overwrite each other.
- **The product manager setting the stock (SCRUM-70).** `setStockIfUnchanged` is also one statement:
  `UPDATE product_variants SET stock_quantity = :new WHERE id = :id AND stock_quantity = :expected`, where
  `:expected` is the value the manager saw on the stock page. If an order or a cancel changed the stock in
  the meantime, 0 rows are updated and the manager gets 409 with the current value, instead of the
  manager's old number silently undoing that order.

### Results

Run on <date>, local backend and PostgreSQL 16:

```
(paste the table the script prints here)
```

We also checked that the script really catches a broken lock: against a fake backend that reads the
stock and writes it back later, all three tests fail (2 orders for the last item, 15 orders for 10
items, stock given back twice).
