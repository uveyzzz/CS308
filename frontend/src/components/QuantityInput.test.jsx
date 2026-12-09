import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { clampQuantity } from '../utils/quantity'
import QuantityInput from './QuantityInput'

// SCRUM-51: the quantity can be typed as well as changed with − and +.

function Harness({ start = 2, max = 5, onChange = () => {} }) {
  const [value, setValue] = useState(start)
  return (
    <QuantityInput
      value={value}
      max={max}
      onChange={(next) => {
        onChange(next)
        setValue(next)
      }}
    />
  )
}

describe('clampQuantity', () => {
  it('corrects a typed number to 1..stock', () => {
    expect(clampQuantity('3', 5)).toBe(3)
    expect(clampQuantity('0', 5)).toBe(1)
    expect(clampQuantity('99', 5)).toBe(5)
    expect(clampQuantity('', 5)).toBeNull()
  })

  it('has no upper limit when the stock is not known', () => {
    expect(clampQuantity('40', undefined)).toBe(40)
  })
})

describe('QuantityInput', () => {
  it('applies a typed number when the field is left', async () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    const field = screen.getByLabelText('Quantity')

    await userEvent.click(field) // selects the number, so typing replaces it
    await userEvent.keyboard('4')
    expect(onChange).not.toHaveBeenCalled()
    await userEvent.tab()

    expect(onChange).toHaveBeenCalledExactlyOnceWith(4)
    expect(field).toHaveValue('4')
  })

  it('applies a typed number on Enter', async () => {
    render(<Harness />)
    const field = screen.getByLabelText('Quantity')

    await userEvent.click(field)
    await userEvent.keyboard('3{Enter}')

    expect(field).toHaveValue('3')
  })

  it('corrects 0 to 1 and more than the stock to the stock', async () => {
    render(<Harness max={5} />)
    const field = screen.getByLabelText('Quantity')

    await userEvent.click(field)
    await userEvent.keyboard('0{Enter}')
    expect(field).toHaveValue('1')

    await userEvent.click(field)
    await userEvent.keyboard('12{Enter}')
    expect(field).toHaveValue('5')
    expect(screen.getByRole('button', { name: 'Increase quantity' })).toBeDisabled()
  })

  it('ignores letters, and goes back to the quantity when emptied or on Escape', async () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    const field = screen.getByLabelText('Quantity')

    await userEvent.click(field)
    await userEvent.keyboard('a')
    expect(field).toHaveValue('')
    await userEvent.tab()
    expect(field).toHaveValue('2')

    await userEvent.click(field)
    await userEvent.keyboard('4{Escape}')
    expect(field).toHaveValue('2')
    await userEvent.tab()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('still works with the − and + buttons', async () => {
    render(<Harness start={1} max={2} />)

    expect(screen.getByRole('button', { name: 'Decrease quantity' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Increase quantity' }))

    expect(screen.getByLabelText('Quantity')).toHaveValue('2')
    expect(screen.getByRole('button', { name: 'Increase quantity' })).toBeDisabled()
  })
})
