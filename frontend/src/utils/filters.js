const list = (value) => (value ?? '').split(',').filter(Boolean)
const price = (value) => (value && Number(value) >= 0 ? value : '')

export function filtersFromParams(params) {
  return {
    sizes: list(params.get('sizes')),
    colors: list(params.get('colors')),
    minPrice: price(params.get('minPrice')),
    maxPrice: price(params.get('maxPrice')),
  }
}

export function filterParams({ sizes = [], colors = [], minPrice, maxPrice } = {}) {
  const params = {}
  if (sizes.length) params.sizes = sizes.join(',')
  if (colors.length) params.colors = colors.join(',')
  if (minPrice) params.minPrice = minPrice
  if (maxPrice) params.maxPrice = maxPrice
  return params
}
