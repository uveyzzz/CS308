import { useEffect, useState } from 'react'
import { fetchFilterOptions } from '../api/products'
import { filterParams } from '../utils/filters'


export default function ProductFilters({ category, value, onChange }) {
  const [options, setOptions] = useState({ sizes: [], colors: [] })

  useEffect(() => {
    let cancelled = false
    fetchFilterOptions(category)
      .then((data) => {
        if (!cancelled) setOptions({ sizes: data?.sizes ?? [], colors: data?.colors ?? [] })
      })
      .catch(() => {
        if (!cancelled) setOptions({ sizes: [], colors: [] })
      })
    return () => {
      cancelled = true
    }
  }, [category])

  function applyPrice(event) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    onChange({ ...value, minPrice: data.get('minPrice'), maxPrice: data.get('maxPrice') })
  }

  function checkboxes(name, legend) {
    const all = [...new Set([...options[name], ...value[name]])]
    if (all.length === 0) return null
    return (
      <fieldset>
        <legend>{legend}</legend>
        {all.map((option) => (
          <label key={option}>
            <input
              type="checkbox"
              checked={value[name].includes(option)}
              onChange={(event) =>
                onChange({
                  ...value,
                  [name]: event.target.checked
                    ? [...value[name], option]
                    : value[name].filter((item) => item !== option),
                })
              }
            />
            {option}
          </label>
        ))}
      </fieldset>
    )
  }

  return (
    <section className="sidebar-card product-filters">
      <h2>Filters</h2>
      {checkboxes('sizes', 'Size')}
      {checkboxes('colors', 'Color')}
      {}
      <form key={`${value.minPrice}-${value.maxPrice}`} onSubmit={applyPrice}>
        <fieldset>
          <legend>Price</legend>
          <input name="minPrice" type="number" min="0" step="any" placeholder="Min" aria-label="Minimum price" defaultValue={value.minPrice} />
          <input name="maxPrice" type="number" min="0" step="any" placeholder="Max" aria-label="Maximum price" defaultValue={value.maxPrice} />
          <button type="submit">Apply</button>
        </fieldset>
      </form>
      {Object.keys(filterParams(value)).length > 0 && (
        <button type="button" onClick={() => onChange({ sizes: [], colors: [], minPrice: '', maxPrice: '' })}>
          Clear filters
        </button>
      )}
    </section>
  )
}
