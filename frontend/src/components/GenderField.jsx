import FormField from './FormField'

// The values the backend accepts (users.gender). The empty option means "not given".
const GENDERS = [
  ['FEMALE', 'Female'],
  ['MALE', 'Male'],
  ['OTHER', 'Other'],
  ['PREFER_NOT_TO_SAY', 'Prefer not to say'],
]

export default function GenderField({ label = 'Gender', ...props }) {
  return (
    <FormField as="select" label={label} {...props}>
      <option value="">Not given</option>
      {GENDERS.map(([value, text]) => (
        <option key={value} value={value}>
          {text}
        </option>
      ))}
    </FormField>
  )
}
