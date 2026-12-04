import DeliveryList from '../components/DeliveryList'
import './admin.css'

// The product manager's area (/admin/products). Each tool is its own section, so later
// tasks (products, stock, comment approval) can add theirs below the delivery list.
export default function ProductManagerPage({ title }) {
  return (
    <section className="admin-page">
      <h1>{title}</h1>
      <DeliveryList />
    </section>
  )
}
