import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { setToken } from '../api/client'
import { USER, mockApi, renderApp } from '../test/renderApp'

describe('ProfilePage', () => {
  beforeEach(() => setToken('abc'))

  it('shows the name, email and home address (requirement 14)', async () => {
    mockApi({ 'GET /api/me': [200, USER] })
    renderApp('/account/profile')

    expect(await screen.findByLabelText('Full name')).toHaveValue('Ada Lovelace')
    expect(screen.getByLabelText('Home address')).toHaveValue('Istanbul')
    expect(screen.getByLabelText('Email')).toHaveValue('ada@example.com')
  })

  it('saves changes', async () => {
    const fetchSpy = mockApi({
      'GET /api/me': [200, USER],
      'PATCH /api/me': [200, { ...USER, homeAddress: 'Ankara' }],
    })
    const user = userEvent.setup()
    renderApp('/account/profile')

    const address = await screen.findByLabelText('Home address')
    await user.clear(address)
    await user.type(address, 'Ankara')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Your profile was saved.')
    const [, options] = fetchSpy.mock.calls.find(([, { method }]) => method === 'PATCH')
    // The email is left out while it is unchanged, so no password is needed.
    expect(JSON.parse(options.body)).toEqual({
      fullName: 'Ada Lovelace',
      homeAddress: 'Ankara',
      billingAddress: '',
      taxId: '',
      gender: '',
      birthDate: '',
    })
  })

  it('shows why a change was rejected', async () => {
    mockApi({
      'GET /api/me': [200, USER],
      'PATCH /api/me': [
        400,
        { status: 400, message: 'Validation failed', fieldErrors: { fullName: 'must not be blank' } },
      ],
    })
    const user = userEvent.setup()
    renderApp('/account/profile')

    await user.click(await screen.findByRole('button', { name: 'Save' }))

    expect(await screen.findByText('must not be blank')).toBeInTheDocument()
  })

  it('shows the saved tax ID and sends a new one', async () => {
    const fetchSpy = mockApi({
      'GET /api/me': [200, { ...USER, taxId: '1234567890' }],
      'PATCH /api/me': [200, { ...USER, taxId: '12345678901' }],
    })
    const user = userEvent.setup()
    renderApp('/account/profile')

    const taxId = await screen.findByLabelText('Tax ID')
    expect(taxId).toHaveValue('1234567890')
    await user.clear(taxId)
    await user.type(taxId, '12345678901')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Your profile was saved.')
    const [, options] = fetchSpy.mock.calls.find(([, { method }]) => method === 'PATCH')
    expect(JSON.parse(options.body).taxId).toBe('12345678901')
    expect(screen.getByLabelText('Tax ID')).toHaveValue('12345678901')
  })

  it('shows why a tax ID was rejected', async () => {
    mockApi({
      'GET /api/me': [200, USER],
      'PATCH /api/me': [
        400,
        { status: 400, message: 'Validation failed', fieldErrors: { taxId: 'must be 10 or 11 digits' } },
      ],
    })
    const user = userEvent.setup()
    renderApp('/account/profile')

    await user.type(await screen.findByLabelText('Tax ID'), '123')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('must be 10 or 11 digits')).toBeInTheDocument()
    expect(screen.getByLabelText('Tax ID')).toHaveAttribute('aria-invalid', 'true')
  })

  // The acceptance criterion of SCRUM-27.
  it('still shows the saved changes after logging out and back in', async () => {
    const saved = { ...USER, fullName: 'Ada King', homeAddress: 'Ankara' }
    mockApi({
      'GET /api/me': [200, USER],
      'PATCH /api/me': [200, saved],
      'POST /api/auth/login': [200, { token: 'def', user: saved }],
    })
    const user = userEvent.setup()
    renderApp('/account/profile')

    const name = await screen.findByLabelText('Full name')
    await user.clear(name)
    await user.type(name, 'Ada King')
    await user.clear(screen.getByLabelText('Home address'))
    await user.type(screen.getByLabelText('Home address'), 'Ankara')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByRole('status')

    // Logging out goes to the home page (SCRUM-77), so the profile is opened again after the login.
    await user.click(screen.getByRole('button', { name: 'Log out' }))
    await user.click(await screen.findByRole('link', { name: 'Log in' }))
    await user.type(await screen.findByLabelText('Email'), 'ada@example.com')
    await user.type(screen.getByLabelText('Password'), 'long-enough')
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    await user.click(await screen.findByRole('link', { name: 'My profile' }))

    expect(await screen.findByLabelText('Full name')).toHaveValue('Ada King')
    expect(screen.getByLabelText('Home address')).toHaveValue('Ankara')
  })

  // SCRUM-52: the remaining profile fields.
  it('shows and saves the billing address, gender and birth date', async () => {
    const saved = { ...USER, billingAddress: 'Kadikoy', gender: 'FEMALE', birthDate: '2003-05-14' }
    const fetchSpy = mockApi({ 'GET /api/me': [200, USER], 'PATCH /api/me': [200, saved] })
    const user = userEvent.setup()
    renderApp('/account/profile')

    await user.type(await screen.findByLabelText('Billing address'), 'Kadikoy')
    await user.selectOptions(screen.getByLabelText('Gender'), 'Female')
    await user.type(screen.getByLabelText('Birth date'), '2003-05-14')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Your profile was saved.')
    const [, options] = fetchSpy.mock.calls.find(([, { method }]) => method === 'PATCH')
    expect(JSON.parse(options.body)).toMatchObject({
      billingAddress: 'Kadikoy',
      gender: 'FEMALE',
      birthDate: '2003-05-14',
    })
  })

  it('fills in the saved billing address, gender and birth date', async () => {
    mockApi({
      'GET /api/me': [200, { ...USER, billingAddress: 'Kadikoy', gender: 'OTHER', birthDate: '2003-05-14' }],
    })
    renderApp('/account/profile')

    expect(await screen.findByLabelText('Billing address')).toHaveValue('Kadikoy')
    expect(screen.getByLabelText('Gender')).toHaveValue('OTHER')
    expect(screen.getByLabelText('Birth date')).toHaveValue('2003-05-14')
  })

  it('does not allow a birth date in the future', async () => {
    mockApi({ 'GET /api/me': [200, USER] })
    renderApp('/account/profile')

    const max = (await screen.findByLabelText('Birth date')).getAttribute('max')
    expect(new Date(max) < new Date()).toBe(true)
  })

  it('asks for the current password only when the email changes', async () => {
    const fetchSpy = mockApi({
      'GET /api/me': [200, USER],
      'PATCH /api/me': [200, { ...USER, email: 'ada.king@example.com' }],
    })
    const user = userEvent.setup()
    renderApp('/account/profile')

    const email = await screen.findByLabelText('Email')
    expect(screen.queryByLabelText('Current password')).not.toBeInTheDocument()
    await user.clear(email)
    await user.type(email, 'Ada.King@example.com')
    await user.type(screen.getByLabelText('Current password'), 'long-enough')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Your profile was saved.')
    const [, options] = fetchSpy.mock.calls.find(([, { method }]) => method === 'PATCH')
    expect(JSON.parse(options.body)).toMatchObject({
      email: 'Ada.King@example.com',
      currentPassword: 'long-enough',
    })
    expect(screen.getByLabelText('Email')).toHaveValue('ada.king@example.com')
    expect(screen.queryByLabelText('Current password')).not.toBeInTheDocument()
  })

  it('shows a taken email under the email field', async () => {
    mockApi({
      'GET /api/me': [200, USER],
      'PATCH /api/me': [409, { status: 409, message: 'This email is already registered' }],
    })
    const user = userEvent.setup()
    renderApp('/account/profile')

    const email = await screen.findByLabelText('Email')
    await user.clear(email)
    await user.type(email, 'taken@example.com')
    await user.type(screen.getByLabelText('Current password'), 'long-enough')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('This email is already registered')
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
  })

  it('shows a wrong current password under the password field, without logging out', async () => {
    mockApi({
      'GET /api/me': [200, USER],
      'PATCH /api/me': [
        400,
        {
          status: 400,
          message: 'Validation failed',
          fieldErrors: { currentPassword: 'Current password is incorrect' },
        },
      ],
    })
    const user = userEvent.setup()
    renderApp('/account/profile')

    const email = await screen.findByLabelText('Email')
    await user.clear(email)
    await user.type(email, 'ada.king@example.com')
    await user.type(screen.getByLabelText('Current password'), 'wrong-password')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Current password is incorrect')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'My profile' })).toBeInTheDocument()
  })

  it('links a customer to their orders', async () => {
    mockApi({ 'GET /api/me': [200, USER] })
    renderApp('/account/profile')

    const links = await screen.findAllByRole('link', { name: 'My orders' })
    expect(links.some((link) => link.closest('.form-page'))).toBe(true)
  })

  it('shows no orders link to staff, who have no orders', async () => {
    mockApi({ 'GET /api/me': [200, { ...USER, role: 'SALES_MANAGER' }] })
    renderApp('/account/profile')

    await screen.findByLabelText('Full name')
    expect(screen.queryByRole('link', { name: 'My orders' })).not.toBeInTheDocument()
  })
})
