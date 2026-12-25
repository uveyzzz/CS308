import { filterParams } from './filters'

export const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'popular', label: 'Most popular' },
]

export const DEFAULT_SORT = 'newest'

export function sortFromParams(params) {
  const value = params.get('sort')
  return SORT_OPTIONS.some((option) => option.value === value) ? value : DEFAULT_SORT
}


export function apiSort(sort) {
  return sort === DEFAULT_SORT ? undefined : sort
}


export function listParams({ page = 1, sort = DEFAULT_SORT, q, filters } = {}) {
  const params = {}
  if (q) params.q = q
  if (page > 1) params.page = String(page)
  if (sort !== DEFAULT_SORT) params.sort = sort
  return { ...params, ...filterParams(filters) }
}
