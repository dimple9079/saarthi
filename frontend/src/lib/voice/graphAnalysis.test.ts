import { describe, expect, it } from 'vitest'
import {
  analyzeGraph,
  compareGraphs,
  describeAxes,
  describeExtrema,
  describeIncreasingDecreasing,
  describeIntersections,
  describeInterval,
  describePoint,
  describeSlopeAtIndex,
  describeValueAtX,
  evaluateAtX,
  explainGraphStructured,
  type GraphBlock,
} from './graphAnalysis'
import { parseCommand } from './intents'

const TRAPEZIUM_VT: GraphBlock = {
  type: 'graph',
  title: 'Velocity-time graph of a car',
  x_axis: { label: 'Time', unit: 's' },
  y_axis: { label: 'Velocity', unit: 'm/s' },
  shape: 'Rises straight, stays flat, then falls straight to zero',
  key_points: ['Starts at rest', 'Reaches 10 m/s at 5 s', 'Stops at 15 s'],
  interpretation: ['Area under the velocity-time graph gives displacement.'],
  data_table: {
    columns: ['Time (s)', 'Velocity (m/s)'],
    rows: [
      [0, 0],
      [5, 10],
      [10, 10],
      [15, 0],
    ],
  },
}

const LINEAR_ALT: GraphBlock = {
  type: 'graph',
  title: 'Constant-speed runner',
  x_axis: { label: 'Time', unit: 's' },
  y_axis: { label: 'Velocity', unit: 'm/s' },
  shape: 'Horizontal line',
  key_points: ['Constant 5 m/s'],
  interpretation: ['Zero acceleration.'],
  data_table: {
    columns: ['Time (s)', 'Velocity (m/s)'],
    rows: [
      [0, 5],
      [15, 5],
    ],
  },
}

describe('Audio Graph Intelligence engine', () => {
  it('analyzes axes, points, slopes, intervals, extrema, and intercepts deterministically', () => {
    const a = analyzeGraph(TRAPEZIUM_VT)
    expect(a.supported).toBe(true)
    expect(a.points).toHaveLength(4)
    expect(a.increasingIntervals).toEqual([[0, 5]])
    expect(a.constantIntervals).toEqual([[5, 10]])
    expect(a.decreasingIntervals).toEqual([[10, 15]])
    expect(a.segments[0].slope).toBeCloseTo(2)
    expect(a.segments[1].slope).toBeCloseTo(0)
    expect(a.segments[2].slope).toBeCloseTo(-2)
    expect(a.extrema?.globalMax[0].y).toBe(10)
    expect(a.extrema?.globalMin.map((p) => p.x)).toEqual([0, 15])

    expect(describeAxes(a)).toContain('Horizontal axis (x): Time, measured in s.')
    expect(describePoint(a, 0)).toContain('Point 1 of 4')
    expect(describeSlopeAtIndex(a, 0)).toContain('Slope equals 2 m/s per s')
    expect(describeSlopeAtIndex(a, 1)).toContain('zero slope')
    expect(describeIncreasingDecreasing(a)).toContain('from 0 to 5 s')
    expect(describeExtrema(a)).toContain('global maximum')
  })

  it('evaluates exact, linearly interpolated, and out-of-range x-coordinates honestly', () => {
    const a = analyzeGraph(TRAPEZIUM_VT)
    expect(evaluateAtX(a, 5)).toEqual({ y: 10, exact: true })
    expect(evaluateAtX(a, 2.5)).toEqual({ y: 5, exact: false })
    expect(evaluateAtX(a, 20)).toBeNull()
    expect(describeValueAtX(a, 2.5)).toContain('linearly interpolated')
    expect(describeValueAtX(a, 20)).toContain('outside the plotted range')
    expect(describeInterval(a, 0, 5)).toContain('average slope of 2 m/s per s')
  })

  it('compares two compatible graphs and detects intersections', () => {
    const a = analyzeGraph(TRAPEZIUM_VT)
    const b = analyzeGraph(LINEAR_ALT)
    const cmp = compareGraphs(a, b)
    expect(cmp).toContain('2.5')
    expect(cmp).toContain('12.5')
    expect(describeIntersections(a, b)).toContain('2.5')
  })

  it('handles vertical segments and unsupported graphs without fabricating values', () => {
    const vert: GraphBlock = {
      ...TRAPEZIUM_VT,
      data_table: { columns: ['x', 'y'], rows: [[2, 0], [2, 10]] },
    }
    const va = analyzeGraph(vert)
    expect(va.segments[0].slope).toBeNull()
    expect(describeSlopeAtIndex(va, 0)).toContain('undefined')

    const noTable: GraphBlock = { ...TRAPEZIUM_VT, data_table: undefined }
    const ua = analyzeGraph(noTable)
    expect(ua.supported).toBe(false)
    expect(explainGraphStructured(ua)).toContain('does not include numeric plotted data points')
  })

  it('reports multi-valued vertical discontinuities, excludes vertical jumps from local extrema, and detects coincident overlaps', () => {
    const step: GraphBlock = {
      ...TRAPEZIUM_VT,
      data_table: { columns: ['x', 'y'], rows: [[0, 0], [2, 0], [2, 10], [4, 5]] },
    }
    const sa = analyzeGraph(step)
    expect(evaluateAtX(sa, 2)?.multiValues).toEqual([0, 10])
    expect(describeValueAtX(sa, 2)).toContain('multiple plotted values')
    expect(sa.extrema?.localMax).toEqual([])

    const same = compareGraphs(analyzeGraph(TRAPEZIUM_VT), analyzeGraph(TRAPEZIUM_VT), true)
    expect(same).toContain('coincide over')

    const diffAxis: GraphBlock = { ...LINEAR_ALT, x_axis: { label: 'Distance', unit: 's' } }
    expect(compareGraphs(analyzeGraph(TRAPEZIUM_VT), analyzeGraph(diffAxis), true)).toContain('different axes or units')
  })

  it('produces 7-part structured and simple explanations', () => {
    const a = analyzeGraph(TRAPEZIUM_VT)
    const full = explainGraphStructured(a, 'full')
    expect(full).toContain('1. What it represents:')
    expect(full).toContain('7. Quick check:')
    expect(explainGraphStructured(a, 'simple')).toContain('In simple words:')
  })

  it('parses natural voice commands for graph exploration', () => {
    expect(parseCommand('Explain this graph.')).toEqual({ type: 'explain_graph' })
    expect(parseCommand('Describe the axes.')).toEqual({ type: 'graph_axes' })
    expect(parseCommand('Read the next point.')).toEqual({ type: 'graph_next_point' })
    expect(parseCommand('Go to the previous point.')).toEqual({ type: 'graph_prev_point' })
    expect(parseCommand('What happens between x equals 2 and 5?')).toEqual({ type: 'graph_interval', x1: 2, x2: 5 })
    expect(parseCommand('Where is the graph increasing?')).toEqual({ type: 'graph_increasing' })
    expect(parseCommand('Find the maximum.')).toEqual({ type: 'graph_extrema' })
    expect(parseCommand('Explain the intersection.')).toEqual({ type: 'graph_intersection' })
    expect(parseCommand('What is the slope here?')).toEqual({ type: 'graph_slope' })
    expect(parseCommand('Explain it more simply.')).toEqual({ type: 'graph_simple' })
    expect(parseCommand('Compare both graphs.')).toEqual({ type: 'graph_compare' })
    expect(parseCommand('Go back to the starting point.')).toEqual({ type: 'graph_start_point' })
  })
})
