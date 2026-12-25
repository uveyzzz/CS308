import { filterParams } from '../utils/filters'
import { apiFetch } from './client'

export const PAGE_SIZE = 12

export function fetchProducts(page = 1, size = PAGE_SIZE, { category, sort, q, ...filters } = {}) {
  const categoryParam = category ? `&category=${encodeURIComponent(category)}` : ''
  const sortParam = sort ? `&sort=${encodeURIComponent(sort)}` : ''
  const searchParam = q ? `&q=${encodeURIComponent(q)}` : ''
  const filterQuery = Object.entries(filterParams(filters))
    .map(([name, value]) => `&${name}=${encodeURIComponent(value)}`)
    .join('')
  return apiFetch(`/api/products?page=${page - 1}&size=${size}${categoryParam}${sortParam}${searchParam}${filterQuery}`)
}

export function fetchProduct(slug) {
  return apiFetch(`/api/products/${encodeURIComponent(slug)}`)
}

export function fetchFilterOptions(category) {
  const query = category ? `?category=${encodeURIComponent(category)}` : ''
  return apiFetch(`/api/products/filters${query}`)
}
