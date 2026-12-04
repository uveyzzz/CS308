import { Route, Routes } from 'react-router-dom'
import AuthProvider from './auth/AuthProvider'
import ProtectedRoute from './auth/ProtectedRoute'
import CartProvider from './cart/CartProvider'
import { ADMIN_AREAS } from './auth/adminAreas'
import Layout from './components/Layout'
import AdminPage from './pages/AdminPage'
import CartPage from './pages/CartPage'
import CategoryPage from './pages/CategoryPage'
import CheckoutPage from './pages/CheckoutPage'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import NotFoundPage from './pages/NotFoundPage'
import ProductDetailPage from './pages/ProductDetailPage'
import ProductListPage from './pages/ProductListPage'
import ProductManagerPage from './pages/ProductManagerPage'
import ProfilePage from './pages/ProfilePage'
import RegisterPage from './pages/RegisterPage'
import SearchPage from './pages/SearchPage'

// Admin areas that have their own page. The others still show the placeholder.
const ADMIN_PAGES = { '/admin/products': ProductManagerPage }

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
            {ADMIN_AREAS.map(({ role, path, label }) => {
              const Page = ADMIN_PAGES[path] ?? AdminPage
              return (
                <Route key={path} element={<ProtectedRoute roles={[role]} />}>
                  <Route path={path} element={<Page title={label} />} />
                </Route>
              )
            })}
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </CartProvider>
    </AuthProvider>
  )
}
