import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { fetchCategoryTree } from '../api/categories'

/**
 * Left column of the catalog pages (all products, a category, search results): every
 * category with its subcategories, the current one highlighted. It is the natural place
 * for the size, colour and price filters of SCRUM-21 later.
 * Left out when the categories cannot be loaded; the page then uses the full width.
 */
export default function CatalogSidebar({ children }) {
  const [tree, setTree] = useState([])

  useEffect(() => {
    let cancelled = false
    fetchCategoryTree()
      .then((categories) => {
        if (!cancelled) setTree(Array.isArray(categories) ? categories : [])
      })
      .catch(() => {
        if (!cancelled) setTree([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (tree.length === 0 && !children) return null

  return (
    <aside className="catalog-sidebar" aria-label="Browse categories">
      {children}
      {tree.length > 0 && <section className="sidebar-card">
        <h2>Categories</h2>
        <ul className="sidebar-tree">
          <li>
            <NavLink to="/products" end>
              All products
            </NavLink>
          </li>
          {tree.map((category) => (
            <li key={category.id}>
              <NavLink to={`/category/${category.slug}`}>{category.name}</NavLink>
              {category.children.length > 0 && (
                <ul>
                  {category.children.map((child) => (
                    <li key={child.id}>
                      <NavLink to={`/category/${child.slug}`}>{child.name}</NavLink>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </section>}
    </aside>
  )
}
