import { Navigate, Route, Routes } from 'react-router-dom'
import AuthProvider from './auth/AuthProvider'
import ProtectedRoute from './auth/ProtectedRoute'
import CartProvider from './cart/CartProvider'
import { ADMIN_AREAS } from './auth/adminAreas'
import Layout from './components/Layout'
import AdminPage from './pages/AdminPage'
import ProductAdminPage from './pages/admin/ProductAdminPage'
import ReviewModerationPage from './pages/admin/ReviewModerationPage'
import CartPage from './pages/CartPage'
import CategoryPage from './pages/CategoryPage'
import CheckoutPage from './pages/CheckoutPage'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import NotFoundPage from './pages/NotFoundPage'
import ProductDetailPage from './pages/ProductDetailPage'
import ProductListPage from './pages/ProductListPage'
import ProfilePage from './pages/ProfilePage'
import RegisterPage from './pages/RegisterPage'
import SearchPage from './pages/SearchPage'

// Routes live here. Add a page as <Route path="products" element={<ProductListPage />} />
// Pages that need a login go inside the ProtectedRoute block.
export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <Routes>
          <Route element={<Layout />}>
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
            {ADMIN_AREAS.map(({ role, path, label }) => (
              <Route key={path} element={<ProtectedRoute roles={[role]} />}>
                {role === 'PRODUCT_MANAGER' ? (
                  // The product manager's area has one tab per job (see ProductAdminPage).
                  <Route path={path} element={<ProductAdminPage />}>
                    <Route index element={<Navigate to="comments" replace />} />
                    <Route path="comments" element={<ReviewModerationPage />} />
                    {/* SCRUM-40 replaces this placeholder with the delivery list. */}
                    <Route path="deliveries" element={<AdminPage title="Deliveries" />} />
                  </Route>
                ) : (
                  <Route path={path} element={<AdminPage title={label} />} />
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
