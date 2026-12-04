import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchCategoryTree } from '../api/categories'
import { fetchProducts } from '../api/products'
import BackendStatus from '../components/BackendStatus'
import HeroShowcase from '../components/HeroShowcase'
import ProductCard from '../components/ProductCard'
import ProductCardSkeleton from '../components/ProductCardSkeleton'
import './home.css'
import './products.css'

const ROW_SIZE = 4

/** Loads one row of products; null while loading, [] if it fails. */
function useProductRow(sort) {
  const [products, setProducts] = useState(null)

  useEffect(() => {
    let cancelled = false
    fetchProducts(1, ROW_SIZE, { sort })
      .then((page) => {
        if (!cancelled) setProducts(Array.isArray(page?.content) ? page.content : [])
      })
      .catch(() => {
        if (!cancelled) setProducts([])
      })
    return () => {
      cancelled = true
    }
  }, [sort])

  return products
}

// Colour of each category tile, in menu order.
const TILE_TONES = ['sun', 'cobalt', 'red', 'ink']

/**
 * Home page (SCRUM-28): featured best sellers, category tiles, new arrivals and best sellers.
 * Best sellers use the popularity sort from SCRUM-20: most sold first, rating breaks ties.
 * If a section cannot load or has nothing to show, it is left out and the rest still works.
 */
export default function HomePage() {
  const [categories, setCategories] = useState([])
  const newArrivals = useProductRow('newest')
  const bestSellers = useProductRow('popular')

  useEffect(() => {
    let cancelled = false
    fetchCategoryTree()
      .then((tree) => {
        if (!cancelled) setCategories(Array.isArray(tree) ? tree : [])
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="home">
      <HeroShowcase products={bestSellers} />

      {categories.length > 0 && (
        <section className="home-section" aria-labelledby="home-categories">
          <h2 id="home-categories">Shop by category</h2>
          <ul className="home-categories">
            {categories.map((category, i) => (
              <li key={category.id} className={`home-category tone-${TILE_TONES[i % TILE_TONES.length]}`}>
                <Link to={`/category/${category.slug}`}>{category.name}</Link>
                {category.children?.length > 0 && (
                  <p className="home-category-children">{category.children.map((child) => child.name).join(', ')}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <ProductRow id="home-new" title="New arrivals" products={newArrivals} seeAll="/products" dark />
      <ProductRow id="home-best" title="Best sellers" products={bestSellers} seeAll="/products?sort=popular" />

      <BackendStatus />
    </div>
  )
}

function ProductRow({ id, title, products, seeAll, dark = false }) {
  if (products?.length === 0) return null

  return (
    <section className={dark ? 'home-section home-band' : 'home-section'} aria-labelledby={id}>
      <div className="home-section-title">
        <h2 id={id}>{title}</h2>
        <Link to={seeAll}>See all</Link>
      </div>
      <div className="product-grid">
        {products === null
          ? Array.from({ length: ROW_SIZE }, (_, i) => <ProductCardSkeleton key={i} />)
          : products.map((product) => <ProductCard key={product.id} product={product} />)}
      </div>
    </section>
  )
}
