import { NavLink, Outlet } from 'react-router-dom'
import './admin.css'

/**
 * The product manager's area. Each job is a tab with its own address, so a page can be
 * linked to and the browser's back button works:
 *   /admin/products/comments    comment approval (SCRUM-43)
 *   /admin/products/deliveries  delivery list and order status (SCRUM-40)
 *   /admin/products/catalog     add and remove products (SCRUM-65)
 *   /admin/products/categories  add and remove categories (SCRUM-65)
 *   /admin/products/stock       stock of each size and colour (SCRUM-70)
 *   /admin/products/invoices    read-only invoices, the sales manager's pages reused (SCRUM-80)
 */
export default function ProductAdminPage() {
  return (
    <section className="admin-area">
      <h1>Product management</h1>
      <nav className="admin-tabs" aria-label="Product management">
        <NavLink to="comments">Comments</NavLink>
        <NavLink to="deliveries">Deliveries</NavLink>
        <NavLink to="catalog">Products</NavLink>
        <NavLink to="categories">Categories</NavLink>
        <NavLink to="stock">Stock</NavLink>
        <NavLink to="invoices">Invoices</NavLink>
      </nav>
      <Outlet />
    </section>
  )
}
