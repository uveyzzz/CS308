import { Navigate, Route, Routes } from 'react-router-dom'
import AuthProvider from './auth/AuthProvider'
import ProtectedRoute from './auth/ProtectedRoute'
import CartProvider from './cart/CartProvider'
import { ADMIN_AREAS } from './auth/adminAreas'
import Layout from './components/Layout'
import CatalogCategoriesPage from './pages/admin/CatalogCategoriesPage'
import CatalogProductsPage from './pages/admin/CatalogProductsPage'
import StockPage from './pages/admin/StockPage'
import DeliveryListPage from './pages/admin/DeliveryListPage'
import InvoiceDetailPage from './pages/admin/InvoiceDetailPage'
import InvoiceListPage from './pages/admin/InvoiceListPage'
import PricingPage from './pages/admin/PricingPage'
import ProductAdminPage from './pages/admin/ProductAdminPage'
import ReturnsPage from './pages/admin/ReturnsPage'
import ReportPage from './pages/admin/ReportPage'
import ReviewModerationPage from './pages/admin/ReviewModerationPage'
import SalesAdminPage from './pages/admin/SalesAdminPage'
import SupportPage from './pages/admin/SupportPage'
import CartPage from './pages/CartPage'
import CategoryPage from './pages/CategoryPage'
import CheckoutPage from './pages/CheckoutPage'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import NotFoundPage from './pages/NotFoundPage'
import OrderHistoryPage from './pages/OrderHistoryPage'
import ProductDetailPage from './pages/ProductDetailPage'
import ProductListPage from './pages/ProductListPage'
import ProfilePage from './pages/ProfilePage'
import RegisterPage from './pages/RegisterPage'
import SearchPage from './pages/SearchPage'
import WishlistPage from './pages/WishlistPage'
import WishlistProvider from './wishlist/WishlistProvider'

// Routes live here. Add a page as <Route path="products" element={<ProductListPage />} />
// Pages that need a login go inside the ProtectedRoute block.
export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <Routes>
          <Route element={<WishlistProvider><Layout /></WishlistProvider>}>
            <Route index element={<HomePage />} />
            <Route path="products" element={<ProductListPage />} />
            <Route path="product/:slug" element={<ProductDetailPage />} />
            <Route path="category/:slug" element={<CategoryPage />} />
            <Route path="search" element={<SearchPage />} />
            <Route path="cart" element={<CartPage />} />
            <Route path="login" element={<LoginPage />} />
            <Route path="register" element={<RegisterPage />} />
            <Route element={<ProtectedRoute />}>
              <Route path="account/profile" element={<ProfilePage />} />
              <Route path="checkout" element={<CheckoutPage />} />
            </Route>
            {/* Only customers have orders and a wishlist; staff accounts cannot buy (SCRUM-39, SCRUM-64). */}
            <Route element={<ProtectedRoute roles={['CUSTOMER']} />}>
              <Route path="account/orders" element={<OrderHistoryPage />} />
              <Route path="account/wishlist" element={<WishlistPage />} />
            </Route>
            {ADMIN_AREAS.map(({ role, path }) => (
              <Route key={path} element={<ProtectedRoute roles={[role]} />}>
                {role === 'PRODUCT_MANAGER' ? (
                  // The product manager's area has one tab per job (see ProductAdminPage).
                  <Route path={path} element={<ProductAdminPage />}>
                    <Route index element={<Navigate to="comments" replace />} />
                    <Route path="comments" element={<ReviewModerationPage />} />
                    <Route path="deliveries" element={<DeliveryListPage />} />
                    <Route path="catalog" element={<CatalogProductsPage />} />
                    <Route path="categories" element={<CatalogCategoriesPage />} />
                    <Route path="stock" element={<StockPage />} />
                    <Route path="invoices" element={<InvoiceListPage area="products" />} />
                    <Route path="invoices/:invoiceId" element={<InvoiceDetailPage area="products" />} />
                  </Route>
                ) : role === 'SALES_MANAGER' ? (
                  // The sales manager's area, also one tab per job (see SalesAdminPage).
                  <Route path={path} element={<SalesAdminPage />}>
                    <Route index element={<Navigate to="invoices" replace />} />
                    <Route path="invoices" element={<InvoiceListPage />} />
                    <Route path="invoices/:invoiceId" element={<InvoiceDetailPage />} />
                    <Route path="prices" element={<PricingPage />} />
                    <Route path="returns" element={<ReturnsPage />} />
                    <Route path="report" element={<ReportPage />} />
                  </Route>
                ) : (
                  // The support agent's live chats (SCRUM-74).
                  <Route path={path} element={<SupportPage />} />
                )}
              </Route>
            ))}
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </CartProvider>
    </AuthProvider>
  )
}
