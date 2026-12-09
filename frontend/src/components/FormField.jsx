import { useId } from 'react'

// A labelled input with room for the backend's validation message.
// as="select" (with <option> children) or as="textarea" renders that element instead.
export default function FormField({ label, error, as: Element = 'input', ...inputProps }) {
  const id = useId()
  const errorId = `${id}-error`

  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <Element
        id={id}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? errorId : undefined}
        {...inputProps}
      />
      {error && (
        <p id={errorId} className="form-error">
          {error}
        </p>
      )}
    </div>
  )
}
