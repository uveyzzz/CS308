import './product-details.css'

/** Label and value rows. A value the product does not have shows as a dash. */
function DetailRows({ rows }) {
  return (
    <dl className="details-list">
      {rows.map(([label, value]) => (
        <div key={label} className="details-row">
          <dt>{label}</dt>
          <dd>{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * The long details of a product, under the buying area (SCRUM-53). Always open, not in tabs, so
 * the requirement 9 fields (description, model, serial number, warranty, distributor) stay visible.
 */
export default function ProductDetailsSection({ product }) {
  // Clothing details (SCRUM-41) are optional: a product without them has no such row.
  const fabric = [
    ['Material', product.material],
    ['Fit', product.fit],
    ['Care instructions', product.careInstructions],
  ].filter(([, value]) => value)
  const info = [
    ['Model', product.model],
    ['Serial number', product.serialNumber],
    ['Warranty status', product.warrantyStatus],
    ['Distributor', product.distributor],
  ]

  return (
    <section className="product-details" aria-labelledby="product-details-heading">
      <h2 id="product-details-heading">Product details</h2>
      <div className="details-cards">
        {product.description && (
          <div className="details-card">
            <h3>About</h3>
            <p>{product.description}</p>
          </div>
        )}
        {fabric.length > 0 && (
          <div className="details-card">
            <h3>Fabric &amp; care</h3>
            <DetailRows rows={fabric} />
          </div>
        )}
        <div className="details-card">
          <h3>Product info</h3>
          <DetailRows rows={info} />
        </div>
      </div>
    </section>
  )
}
