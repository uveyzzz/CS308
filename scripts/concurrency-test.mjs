#!/usr/bin/env node
// Concurrency test (SCRUM-81, requirement 18): sends real requests at the same time to a running
// backend and checks that the stock never goes wrong. See docs/TESTING.md, "Concurrency".
//
//   node scripts/concurrency-test.mjs                    # backend on http://localhost:8080
//   API=http://localhost:8081 node scripts/concurrency-test.mjs
//
// It registers throwaway customers and places real orders, so it changes the data: run it only on
// a local database (it refuses any other address unless you add --allow-remote). Reset the local
// database afterwards if you want the demo stock back.
// A local backend can still use the shared Supabase database (backend/.env): check the "Database:"
// line in its log before you run this.
//
// Needs Node 18 or newer (built-in fetch). No packages to install.

const API = (process.env.API ?? 'http://localhost:8080').replace(/\/$/, '')
const MANY_BUYERS_EXTRA = 5 // customers who should get "sold out" in the many-buyers test
const MANY_BUYERS_STOCK = 10 // stock the many-buyers test starts from
const CARD = '4111111111111111' // approved by the mock bank
const TAX_ID = '1234567890'
const RUN = Date.now().toString(36)

if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(API) && !process.argv.includes('--allow-remote')) {
  console.error(`Refusing to run against ${API}: this test places real orders. Use a local backend.`)
  process.exit(2)
}

// ---------- HTTP helpers ----------

async function call(method, path, { token, body } = {}) {
  const response = await fetch(API + path, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await response.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = text
  }
  return { status: response.status, data }
}

async function must(method, path, options) {
  const result = await call(method, path, options)
  if (result.status >= 400) {
    throw new Error(`${method} ${path} answered ${result.status}: ${JSON.stringify(result.data)}`)
  }
  return result.data
}

let customerCount = 0
/** Registers a new customer and returns their token. */
async function newCustomer() {
  customerCount += 1
  const email = `concurrency-${RUN}-${customerCount}@test.local`
  const data = await must('POST', '/api/auth/register', {
    body: { fullName: `Concurrency Test ${customerCount}`, email, password: 'Concurrency-Test-1' },
  })
  return data.token
}

/** n customers, registered a few at a time (BCrypt is slow on purpose). */
async function newCustomers(n) {
  const tokens = []
  while (tokens.length < n) {
    const batch = Math.min(5, n - tokens.length)
    tokens.push(...(await Promise.all(Array.from({ length: batch }, newCustomer))))
  }
  return tokens
}

function order(token, variantId, quantity = 1) {
  return call('POST', '/api/orders', {
    token,
    body: {
      items: [{ variantId, quantity }],
      shippingAddress: 'Concurrency test, Istanbul',
      billingAddress: 'Concurrency test, Istanbul',
      cardNumber: CARD,
      taxId: TAX_ID,
    },
  })
}

/** Current stock of one variant and the product's sales count, read through the public API. */
async function snapshot(slug, variantId) {
  const product = await must('GET', `/api/products/${slug}`)
  const variant = product.variants.find((v) => v.id === variantId)
  return { stock: variant.stock, sold: product.salesCount }
}

/** Variants with stock, one per product, from the catalog. */
async function variantsWithStock() {
  const list = await must('GET', '/api/products?page=0&size=48')
  const found = []
  for (const summary of list.content) {
    if (summary.stock <= 0) continue
    const product = await must('GET', `/api/products/${summary.slug}`)
    const variant = [...product.variants].sort((a, b) => b.stock - a.stock)[0]
    if (variant && variant.stock > 0) found.push({ slug: product.slug, name: product.name, variant })
  }
  return found
}

/** Buys until exactly `target` items are left (one big order by a helper customer). */
async function bringStockTo(slug, variantId, target) {
  let { stock } = await snapshot(slug, variantId)
  const helper = stock > target ? await newCustomer() : null
  while (stock > target) {
    // An order line can hold at most 99 items.
    const result = await order(helper, variantId, Math.min(99, stock - target))
    if (result.status !== 201) {
      throw new Error(`Could not prepare the stock: ${result.status} ${JSON.stringify(result.data)}`)
    }
    stock = (await snapshot(slug, variantId)).stock
  }
  return stock
}

const count = (results, ...statuses) => results.filter((r) => statuses.includes(r.status)).length
const results = []
function check(test, ok, detail) {
  results.push({ test, result: ok ? 'PASS' : 'FAIL', detail })
}

// ---------- The three tests from SCRUM-81 ----------

async function lastItem({ slug, name, variant }) {
  const start = await bringStockTo(slug, variant.id, 1)
  const [a, b] = await newCustomers(2)
  const before = await snapshot(slug, variant.id)
  // Both requests leave before either answer comes back.
  const answers = await Promise.all([order(a, variant.id), order(b, variant.id)])
  const after = await snapshot(slug, variant.id)
  const placed = count(answers, 201)
  const refused = count(answers, 409)
  check('Two customers buy the last item together', placed === 1 && refused === 1 && after.stock === 0,
    `${name} (${variant.size}/${variant.color}): stock ${start} → ${after.stock}; ` +
      `answers ${answers.map((r) => r.status).join(', ')}; sold +${after.sold - before.sold}`)
}

async function manyBuyers({ slug, name, variant }) {
  const start = await bringStockTo(slug, variant.id, Math.min(variant.stock, MANY_BUYERS_STOCK))
  const buyers = await newCustomers(start + MANY_BUYERS_EXTRA)
  const before = await snapshot(slug, variant.id)
  const answers = await Promise.all(buyers.map((token) => order(token, variant.id)))
  const after = await snapshot(slug, variant.id)
  const placed = count(answers, 201)
  const refused = count(answers, 409)
  const other = answers.length - placed - refused
  check('Many customers buy the same item together',
    placed === start && refused === MANY_BUYERS_EXTRA && other === 0 && after.stock === 0 &&
      placed + after.stock === start && after.sold - before.sold === placed,
    `${name} (${variant.size}/${variant.color}): ${buyers.length} buyers, stock ${start}; ` +
      `${placed} orders placed, ${refused} sold out, ${other} other; stock left ${after.stock}; ` +
      `sold + left = ${placed + after.stock}; sales count +${after.sold - before.sold}`)
}

async function doubleCancel({ slug, name, variant }) {
  const customer = await newCustomer()
  const placed = await order(customer, variant.id)
  if (placed.status !== 201) {
    throw new Error(`Could not place the order to cancel: ${placed.status} ${JSON.stringify(placed.data)}`)
  }
  const orderId = placed.data.id
  const before = await snapshot(slug, variant.id)
  const answers = await Promise.all([
    call('POST', `/api/orders/${orderId}/cancel`, { token: customer }),
    call('POST', `/api/orders/${orderId}/cancel`, { token: customer }),
  ])
  const after = await snapshot(slug, variant.id)
  const ok = count(answers, 200) === 1 && count(answers, 409) === 1 && after.stock === before.stock + 1
  check('The same order is cancelled twice together', ok,
    `${name} (${variant.size}/${variant.color}), order #${orderId}: answers ${answers.map((r) => r.status).join(', ')}; ` +
      `stock ${before.stock} → ${after.stock} (back once = +1)`)
}

// ---------- Run ----------

try {
  await must('GET', '/api/health')
  const candidates = await variantsWithStock()
  if (candidates.length < 3) throw new Error('Need at least 3 products with stock in the catalog.')
  console.log(`Backend ${API}, run ${RUN}. Testing on ${candidates.slice(0, 3).map((c) => c.name).join(', ')}.\n`)

  await lastItem(candidates[0])
  await manyBuyers(candidates[1])
  await doubleCancel(candidates[2])
} catch (error) {
  results.push({ test: 'Setup', result: 'FAIL', detail: error.message })
}

console.table(results)
const failed = results.filter((r) => r.result === 'FAIL').length
console.log(failed === 0 ? '\nAll concurrency checks passed.' : `\n${failed} check(s) failed.`)
process.exit(failed === 0 ? 0 : 1)
