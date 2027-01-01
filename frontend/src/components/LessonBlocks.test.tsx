import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LessonBlock } from './LessonBlocks'
import type { Block } from '../lib/types'

describe('LessonBlock nonvisual representations', () => {
  it('renders an equation with notation, spoken form and variable glossary', () => {
    const block: Block = {
      type: 'equation', label: 'First equation of motion', notation: 'v = u + at', spoken: 'v equals u plus a t.',
      variables: [{ symbol: 'v', spoken: 'v', meaning: 'final velocity', unit: 'm/s' }], explanation: '', conditions: 'Constant acceleration.',
    }
    render(<LessonBlock block={block} id="b0" />)
    expect(screen.getByRole('heading', { name: 'Equation: First equation of motion' })).toBeInTheDocument()
    expect(screen.queryByRole('region')).toBeNull() // lesson blocks are not landmarks (keeps landmark lists short)
    expect(screen.getByText('v equals u plus a t.')).toBeInTheDocument()
    expect(screen.getByText('v is the final velocity, measured in m/s.')).toBeInTheDocument()
    expect(screen.getByText('Constant acceleration.')).toBeInTheDocument()
  })

  it('renders braille_maths representation when provided on an equation block', () => {
    const block: Block = {
      type: 'equation',
      label: "Newton's Second Law",
      notation: 'F_net = m × a',
      spoken: 'F net equals m times a.',
      braille_maths: 'F_net = m*a',
      variables: [],
    }
    render(<LessonBlock block={block} id="b-bm" />)
    expect(screen.getByText('Braille maths:')).toBeInTheDocument()
    expect(screen.getByText('F_net = m*a')).toBeInTheDocument()
  })

  it('renders a graph as axes, shape, interpretation and an accessible data table', () => {
    const block: Block = {
      type: 'graph', title: 'v–t graph', x_axis: { label: 'Time', unit: 'second (s)' }, y_axis: { label: 'Velocity', unit: 'm/s' },
      shape: 'Straight line rising.', key_points: ['Starts at 0.'], interpretation: ['Slope is acceleration.'],
      data_table: { columns: ['Time (s)', 'Velocity (m/s)'], rows: [[0, 0], [1, 2]] },
    }
    render(<LessonBlock block={block} id="b1" />)
    expect(screen.getByText('Time, in second (s)')).toBeInTheDocument()
    expect(screen.getByText('Straight line rising.')).toBeInTheDocument()
    const table = screen.getByRole('table', { name: 'Data points for: v–t graph' })
    expect(table).toBeInTheDocument()
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Time (s)', 'Velocity (m/s)'])
  })

  it('renders a matrix with row and column headers and a spoken reading', () => {
    const block: Block = { type: 'matrix', name: 'P', rows: [[1, 2], [3, 4]], spoken: 'P is a 2 by 2 matrix. Row 1: 1, 2. Row 2: 3, 4.' }
    render(<LessonBlock block={block} id="b2" />)
    expect(screen.getByRole('table', { name: 'Matrix P, 2 by 2' })).toBeInTheDocument()
    expect(screen.getByRole('rowheader', { name: 'Row 2' })).toBeInTheDocument()
    expect(screen.getByText(/Row 1: 1, 2. Row 2: 3, 4./)).toBeInTheDocument()
  })
})
