import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/authContext'
import FormField from '../components/FormField'
import GenderField from '../components/GenderField'

const sameEmail = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** Yesterday as YYYY-MM-DD in local time: the latest birth date the backend accepts. */
function yesterday() {
  const date = new Date()
  date.setDate(date.getDate() - 1)
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// Requirement 14 (SCRUM-52): the customer sees and edits every profile field. The tax ID is
// stored encrypted by the backend and printed on new invoices; the billing address fills in
// checkout. A new email needs the current password, so a stolen session cannot take the account.
export default function ProfilePage() {
  const { user, saveProfile } = useAuth()
  const [form, setForm] = useState({
    fullName: user.fullName,
    email: user.email,
    currentPassword: '',
    homeAddress: user.homeAddress ?? '',
    billingAddress: user.billingAddress ?? '',
    taxId: user.taxId ?? '',
    gender: user.gender ?? '',
    birthDate: user.birthDate ?? '',
  })
  const [status, setStatus] = useState(null)
  const [error, setError] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})

  const emailChanged = !sameEmail(form.email, user.email)

  const fieldProps = (name) => ({
    value: form[name],
    error: fieldErrors[name],
    onChange: (event) => setForm({ ...form, [name]: event.target.value }),
  })

  async function handleSubmit(event) {
    event.preventDefault()
    setStatus(null)
    setError(null)
    setFieldErrors({})
    const { email, currentPassword, ...profile } = form
    const changes = emailChanged ? { ...profile, email: email.trim(), currentPassword } : profile
    try {
      const saved = await saveProfile(changes)
      setForm({ ...form, email: saved.email, currentPassword: '' })
      setStatus('Your profile was saved.')
    } catch (err) {
      setError(err.message)
      if (err instanceof ApiError) {
        // A taken email (409) has no field list; show it under the email field anyway.
        setFieldErrors(err.status === 409 ? { email: err.message } : err.fieldErrors)
      }
    }
  }

  return (
    <section className="form-page">
      <h1>My profile</h1>
      <form onSubmit={handleSubmit}>
        <FormField label="Full name" autoComplete="name" required {...fieldProps('fullName')} />
        <FormField label="Email" type="email" autoComplete="email" required {...fieldProps('email')} />
        {emailChanged && (
          <FormField
            label="Current password"
            type="password"
            autoComplete="current-password"
            required
            {...fieldProps('currentPassword')}
          />
        )}
        <FormField label="Home address" autoComplete="street-address" {...fieldProps('homeAddress')} />
        <FormField
          label="Billing address"
          autoComplete="billing street-address"
          placeholder="Used at checkout"
          {...fieldProps('billingAddress')}
        />
        <FormField
          label="Tax ID"
          inputMode="numeric"
          maxLength={11}
          placeholder="10 or 11 digits"
          {...fieldProps('taxId')}
        />
        <GenderField {...fieldProps('gender')} />
        <FormField label="Birth date" type="date" max={yesterday()} {...fieldProps('birthDate')} />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {status && (
          <p className="form-success" role="status">
            {status}
          </p>
        )}
        <button type="submit">Save</button>
      </form>
      {user.role === 'CUSTOMER' && (
        <p>
          <Link to="/account/orders">My orders</Link>
        </p>
      )}
    </section>
  )
}
