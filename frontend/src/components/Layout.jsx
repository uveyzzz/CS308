import { startTransition, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { ADMIN_AREAS } from '../auth/adminAreas'
import { useAuth } from '../auth/authContext'
import CartLink from './CartLink'
import CartToast from './CartToast'
import CategoryMenu from './CategoryMenu'
import ChatWidget from './chat/ChatWidget'
import SearchBar from './SearchBar'

export default function Layout() {
  const { user, loading, logout } = useAuth()
  const navigate = useNavigate()
  const adminArea = ADMIN_AREAS.find(({ role }) => role === user?.role)
  // On narrow screens the links fold behind a Menu button (SCRUM-28). On wider screens
  // CSS always shows them and hides the button.
  const [menuOpen, setMenuOpen] = useState(false)

  // Following any link in the menu closes it.
  function closeMenuOnLink(event) {
    if (event.target.closest('a')) setMenuOpen(false)
  }

  // Logging out always ends on the home page, so the next user does not start on the page of the
  // previous one (SCRUM-77). Both changes belong to one transition and show together: otherwise a
  // protected page would see "no user" first and send the browser to the login page, with a note
  // to come back. replace: the page of the previous user is not one "Back" away.
  function handleLogout() {
    setMenuOpen(false)
    startTransition(() => {
      logout()
      navigate('/', { replace: true })
    })
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-bar">
          <Link to="/" className="brand">
            <span className="brand-mark">CS308</span> Store
          </Link>
          <button
            type="button"
            className="menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="site-menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            Menu
          </button>
          <div id="site-menu" className={`header-menu${menuOpen ? ' header-menu-open' : ''}`} onClick={closeMenuOnLink}>
            <nav>
              <NavLink to="/" end>
                Home
              </NavLink>
              <NavLink to="/products">Products</NavLink>
            </nav>
            <SearchBar onSearch={() => setMenuOpen(false)} />
            {!loading && (
              <nav className="app-header-account" aria-label="Account">
                {user ? (
                  <>
                    {adminArea && <NavLink to={adminArea.path}>{adminArea.label}</NavLink>}
                    {user.role === 'CUSTOMER' && <NavLink to="/account/orders">My orders</NavLink>}
                    {user.role === 'CUSTOMER' && <NavLink to="/account/wishlist">Wishlist</NavLink>}
                    <NavLink to="/account/profile" className="account-link">
                      My profile
                    </NavLink>
                    <button type="button" className="link-button" onClick={handleLogout}>
                      Log out
                    </button>
                  </>
                ) : (
                  <>
                    <NavLink to="/login" className="account-link">
                      Log in
                    </NavLink>
                    <NavLink to="/register">Create account</NavLink>
                  </>
                )}
              </nav>
            )}
          </div>
          {/* Outside the folding menu, so the cart stays in view on phones too. */}
          <CartLink />
        </div>
        {/* Categories as a row of chips under the header; on phones the row scrolls sideways. */}
        <div className="category-bar">
          <CategoryMenu />
        </div>
      </header>

      <main className="app-main">
        <Outlet />
      </main>

      <footer className="app-footer">CS308 Online Store Project</footer>

      <CartToast />
      <ChatWidget />
    </div>
  )
}
