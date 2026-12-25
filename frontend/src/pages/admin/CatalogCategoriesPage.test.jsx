import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setToken } from '../../api/client'
import { USER, mockApi, renderApp } from '../../test/renderApp'

const MANAGER = { ...USER, role: 'PRODUCT_MANAGER' }
const CATEGORIES = 'GET /api/admin/products/categories'

const ROWS = [
  { id: 3, name: 'Tops', slug: 'women-tops', parentId: 1, active: true },
  { id: 1, name: 'Women', slug: 'women', parentId: null, active: true },
  { id: 4, name: 'Hats', slug: 'hats', parentId: null, active: false },
]

function open(routes = {}) {
  setToken('abc')
  const fetchSpy = mockApi({ 'GET /api/me': [200, MANAGER], [CATEGORIES]: [200, ROWS], ...routes })
  renderApp('/admin/products/categories')
  return fetchSpy
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('CatalogCategoriesPage (SCRUM-65)', () => {
  it('lists categories with their full path, a subcategory right after its parent', async () => {
    open()

    const tabs = await screen.findByRole('navigation', { name: 'Product management' })
    expect(within(tabs).getByRole('link', { name: 'Categories' })).toHaveClass('active')
    await screen.findByRole('row', { name: 'Women › Tops' })
    const names = screen.getAllByRole('row').slice(1).map((row) => row.getAttribute('aria-label'))
    expect(names).toEqual(['Hats', 'Women', 'Women › Tops'])
    expect(within(screen.getByRole('row', { name: 'Hats' })).getByText('Removed')).toBeInTheDocument()
    expect(within(screen.getByRole('row', { name: 'Hats' })).queryByRole('button')).not.toBeInTheDocument()
  })

  it('adds a subcategory under the chosen parent', async () => {
    const fetchSpy = open({ 'POST /api/admin/products/categories': [201, { id: 9, slug: 'women-skirts' }] })
    const user = userEvent.setup()

    const form = await screen.findByRole('form', { name: 'Add category' })
    await screen.findByRole('row', { name: 'Women' })
    expect(within(form).queryByRole('option', { name: 'Hats' })).not.toBeInTheDocument()
    await user.type(within(form).getByLabelText('Name'), 'Skirts')
    await user.selectOptions(within(form).getByLabelText('Under'), 'Women')
    await user.click(within(form).getByRole('button', { name: 'Add category' }))

    expect(await screen.findByText('"Skirts" was added.')).toBeInTheDocument()
    const call = fetchSpy.mock.calls.find(([p, o]) => p === '/api/admin/products/categories' && o.method === 'POST')
    expect(JSON.parse(call[1].body)).toEqual({ name: 'Skirts', description: '', parentId: 1 })
    expect(within(form).getByLabelText('Name')).toHaveValue('')
  })

  it('shows why a category that still has products cannot be removed', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    open({
      'DELETE /api/admin/products/categories/3': [409, {
        status: 409, message: 'This category still has products. Remove them first',
      }],
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Remove Women › Tops' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '"Women › Tops" could not be removed: This category still has products. Remove them first',
    )
  })

  it('shows the duplicate-name message under the name field', async () => {
    open({
      'POST /api/admin/products/categories': [400, {
        status: 400, message: 'Validation failed', fieldErrors: { name: 'A category with this name already exists here' },
      }],
    })
    const user = userEvent.setup()

    const form = await screen.findByRole('form', { name: 'Add category' })
    await user.type(within(form).getByLabelText('Name'), 'Women')
    await user.click(within(form).getByRole('button', { name: 'Add category' }))

    expect(await within(form).findByText('A category with this name already exists here')).toBeInTheDocument()
  })
})
