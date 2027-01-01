import { useState } from 'react'
import { formatPrice } from '../utils/money'

// Size of the drawing; the SVG scales to the width of its box.
const WIDTH = 1200
const HEIGHT = 340
const PAD = { top: 16, right: 16, bottom: 30, left: 64 }
const PLOT_W = WIDTH - PAD.left - PAD.right
const PLOT_H = HEIGHT - PAD.top - PAD.bottom

const SHORT_DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const LONG_DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const dayLabel = (day, format = SHORT_DAY) => format.format(new Date(`${day}T00:00:00Z`))

/** A round step for about `count` gridlines between min and max: 1, 2 or 5 times a power of ten. */
function niceStep(min, max, count = 4) {
  const raw = (max - min) / count || 1
  const power = 10 ** Math.floor(Math.log10(raw))
  const fraction = raw / power
  return (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10) * power
}

/** 1500 -> "$1.5k", -200 -> "-$200". */
function compactMoney(value) {
  const sign = value < 0 ? '-' : ''
  const size = Math.abs(value)
  return size >= 1000 ? `${sign}$${(size / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })}k` : `${sign}$${size}`
}

/**
 * Revenue (bars) and profit (line) per day, on one money axis that includes 0, so a loss shows
 * under the zero line (SCRUM-67). Hovering or focusing a day shows all its figures.
 * days: [{ date, revenue, refunds, cost, profit }]
 */
export default function SalesChart({ days }) {
  const [active, setActive] = useState(null)
  const revenue = days.map((d) => Number(d.revenue))
  const profit = days.map((d) => Number(d.profit))

  const step = niceStep(Math.min(0, ...profit), Math.max(0, ...revenue, ...profit))
  const yMin = Math.floor(Math.min(0, ...profit) / step) * step
  const yMax = Math.max(Math.ceil(Math.max(0, ...revenue, ...profit) / step) * step, step)
  const y = (value) => PAD.top + PLOT_H - ((value - yMin) / (yMax - yMin)) * PLOT_H
  const band = PLOT_W / days.length
  const x = (i) => PAD.left + band * i + band / 2
  const barWidth = Math.max(2, Math.min(28, band - 2))
  const ticks = []
  for (let value = yMin; value <= yMax + step / 2; value += step) ticks.push(Math.round(value * 100) / 100)
  // About 7 day labels, whatever the length of the range.
  const labelEvery = Math.max(1, Math.ceil(days.length / 7))
  const line = days.map((_, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(profit[i]).toFixed(1)}`).join(' ')

  const day = active === null ? null : days[active]
  const tipLeft = active === null ? 0 : (x(active) / WIDTH) * 100

  return (
    <figure className="sales-chart">
      <ul className="chart-legend" aria-hidden="true">
        <li>
          <span className="chart-key chart-key-revenue" /> Revenue
        </li>
        <li>
          <span className="chart-key chart-key-profit" /> Profit
        </li>
      </ul>
      <div className="chart-box" onMouseLeave={() => setActive(null)}>
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Revenue and profit per day">
          {ticks.map((value) => (
            <g key={value} className={value === 0 ? 'chart-zero' : 'chart-grid'}>
              <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(value)} y2={y(value)} />
              <text x={PAD.left - 8} y={y(value)} dy="0.32em" textAnchor="end">
                {compactMoney(value)}
              </text>
            </g>
          ))}
          {active !== null && <line className="chart-guide" x1={x(active)} x2={x(active)} y1={PAD.top} y2={PAD.top + PLOT_H} />}
          {days.map((d, i) => {
            const top = y(Math.max(0, revenue[i]))
            const height = Math.abs(y(0) - y(revenue[i]))
            return height > 0 ? (
              <rect
                key={d.date}
                className="chart-bar"
                x={x(i) - barWidth / 2}
                y={top}
                width={barWidth}
                height={height}
                rx={Math.min(4, barWidth / 2)}
              />
            ) : null
          })}
          <path className="chart-line" d={line} />
          {days.length <= 45 &&
            days.map((d, i) => <circle key={d.date} className="chart-dot" cx={x(i)} cy={y(profit[i])} r={active === i ? 5 : 3.5} />)}
          {days.map((d, i) =>
            i % labelEvery === 0 ? (
              <text key={d.date} className="chart-day" x={x(i)} y={HEIGHT - 8} textAnchor="middle">
                {dayLabel(d.date)}
              </text>
            ) : null,
          )}
          {/* Hover targets: the whole height of each day, wider than its bar. */}
          {days.map((d, i) => (
            <rect
              key={d.date}
              className="chart-hit"
              x={PAD.left + band * i}
              y={PAD.top}
              width={band}
              height={PLOT_H}
              onMouseEnter={() => setActive(i)}
            />
          ))}
        </svg>
        {day && (
          <div className="chart-tip" style={{ left: `${tipLeft}%` }} role="presentation">
            <strong>{dayLabel(day.date, LONG_DAY)}</strong>
            <dl>
              <dt>Revenue</dt>
              <dd>{formatPrice(day.revenue)}</dd>
              <dt>Refunds</dt>
              <dd>{formatPrice(day.refunds)}</dd>
              <dt>Cost</dt>
              <dd>{formatPrice(day.cost)}</dd>
              <dt>{Number(day.profit) < 0 ? 'Loss' : 'Profit'}</dt>
              <dd>{formatPrice(day.profit)}</dd>
            </dl>
          </div>
        )}
      </div>
    </figure>
  )
}
