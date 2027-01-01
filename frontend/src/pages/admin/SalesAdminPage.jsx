import { NavLink, Outlet } from 'react-router-dom'
import './admin.css'

/**
 * The sales manager's area. Like product management, each job is a tab with its own address:
 *   /admin/sales/invoices     invoices in a date range (SCRUM-63)
 *   /admin/sales/invoices/3   one invoice, its PDF and printing (SCRUM-68)
 *   /admin/sales/prices       prices and discounts (SCRUM-62)
 *   /admin/sales/returns      return requests and refunds (SCRUM-66)
 *   /admin/sales/report       revenue and profit/loss with a chart (SCRUM-67)
 */
export default function SalesAdminPage() {
  return (
    <section className="admin-area">
      <h1>Sales management</h1>
      <nav className="admin-tabs" aria-label="Sales management">
        <NavLink to="invoices">Invoices</NavLink>
        <NavLink to="prices">Prices</NavLink>
        <NavLink to="returns">Returns</NavLink>
        <NavLink to="report">Revenue</NavLink>
      </nav>
      <Outlet />
    </section>
  )
}
