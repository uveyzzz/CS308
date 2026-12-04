import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatPrice } from '../utils/money'

// Each slide gives the colour panel its own colour, in this order.
const TONES = ['sun', 'cobalt', 'ink', 'red']
const SLIDE_MS = 6000

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

const pad = (n) => String(n).padStart(2, '0')

/**
 * Top of the home page: one featured product at a time on the left, the welcome text on a colour
 * panel on the right. Slides move on by themselves every few seconds, stop while the pointer or
 * keyboard focus is inside, and never move on their own for people who ask for reduced motion.
 * While products load (null) or when there are none ([]) only the welcome panel is shown.
 */
export default function HeroShowcase({ products }) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const slides = products ?? []
  const count = slides.length
  const current = count > 0 ? slides[index % count] : null
  const next = count > 1 ? slides[(index + 1) % count] : null
  const tone = TONES[index % TONES.length]

  useEffect(() => {
    if (count < 2 || paused || prefersReducedMotion()) return undefined
    const timer = setTimeout(() => setIndex((i) => (i + 1) % count), SLIDE_MS)
    return () => clearTimeout(timer)
  }, [index, count, paused])

  const go = (step) => setIndex((i) => (i + step + count) % count)

  return (
    <section
      className={`hero hero-tone-${tone}${current ? '' : ' hero-solo'}`}
      aria-labelledby="hero-title"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {current && (
        <div className="hero-feature">
          <p className="hero-count" aria-live="polite">
            <span className="visually-hidden">Featured product </span>
            {pad((index % count) + 1)} <span aria-hidden="true">/</span>
            <span className="visually-hidden"> of </span> {pad(count)}
          </p>

          <FeaturedProduct key={current.id} product={current} />

          {count > 1 && (
            <>
              <button type="button" className="hero-arrow hero-arrow-prev" aria-label="Previous product" onClick={() => go(-1)} />
              <button type="button" className="hero-arrow hero-arrow-next" aria-label="Next product" onClick={() => go(1)} />
              <div className="hero-ruler" role="group" aria-label="Choose a featured product">
                {slides.map((product, i) => (
                  <button
                    key={product.id}
                    type="button"
                    className="hero-tick"
                    aria-label={`Show ${product.name}`}
                    aria-current={i === index % count ? 'true' : undefined}
                    onClick={() => setIndex(i)}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <div className="hero-panel">
        <h1 id="hero-title">Welcome</h1>
        <p>Everyday clothing for women, men and kids.</p>
        <Link to="/products" className="primary-button hero-cta">
          Shop all products
        </Link>

        {next && (
          <button type="button" className="hero-next" onClick={() => go(1)}>
            <span className="hero-next-image">
              {next.imageUrl && <img src={next.imageUrl} alt="" />}
            </span>
            <span className="hero-next-text">
              <span>Up next</span>
              <strong>{next.name}</strong>
            </span>
          </button>
        )}
      </div>
    </section>
  )
}

function FeaturedProduct({ product }) {
  const { slug, name, price, discountedPrice, imageUrl } = product
  const hasDiscount = discountedPrice != null && discountedPrice < price
  const percentOff = hasDiscount ? Math.round((1 - discountedPrice / price) * 100) : 0

  return (
    <article className="hero-product">
      <p className="hero-product-name">
        <Link to={`/product/${slug}`}>{name}</Link>
        <span className="sticker">{hasDiscount ? `${percentOff}% off` : 'Best seller'}</span>
      </p>
      <div className="hero-product-image">{imageUrl && <img src={imageUrl} alt="" />}</div>
      <div className="hero-product-buy">
        <p className="price-ticket">
          {hasDiscount && <s aria-label="Original price">{formatPrice(price)}</s>}
          <strong>{formatPrice(hasDiscount ? discountedPrice : price)}</strong>
        </p>
        <Link to={`/product/${slug}`} className="dark-button" aria-label={`View ${name}`}>
          View product
        </Link>
      </div>
    </article>
  )
}
