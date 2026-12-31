/**
 * Deterministic Audio Graph Intelligence engine for SAARTHI.
 *
 * Analyses structured approved GraphBlock data directly (no LLM guessing, no image inference).
 * Handles discrete plotted data honestly: linear interpolation between adjacent points is
 * explicitly labelled as estimated/piecewise-linear, and out-of-range queries are declined.
 */
import type { Block } from '../types'

export type GraphBlock = Extract<Block, { type: 'graph' }>

export interface GraphPoint {
  x: number
  y: number
}

export interface GraphSegment {
  from: GraphPoint
  to: GraphPoint
  dx: number
  dy: number
  slope: number | null // null => vertical segment (undefined slope)
  trend: 'increasing' | 'decreasing' | 'constant' | 'vertical'
}

export interface GraphExtrema {
  globalMax: GraphPoint[]
  globalMin: GraphPoint[]
  localMax: GraphPoint[]
  localMin: GraphPoint[]
}

export interface GraphAnalysis {
  supported: boolean
  reason?: string
  title: string
  xLabel: string
  xUnit: string
  yLabel: string
  yUnit: string
  shape: string
  interpretation: string[]
  keyPointsText: string[]
  points: GraphPoint[]
  segments: GraphSegment[]
  xRange: [number, number] | null
  yRange: [number, number] | null
  extrema: GraphExtrema | null
  xIntercepts: { x: number; exact: boolean }[]
  increasingIntervals: [number, number][]
  decreasingIntervals: [number, number][]
  constantIntervals: [number, number][]
  verticalX: number[]
  slopeUnit: string
}

const EPS = 1e-9

export function fmtNum(n: number): string {
  const rounded = Math.round(n * 1000) / 1000
  if (Math.abs(rounded) < EPS) return '0'
  return rounded < 0 ? `minus ${Math.abs(rounded)}` : String(rounded)
}

function toFiniteNumber(v: string | number | undefined): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string') {
    const cleaned = v.trim().replace(/−/g, '-').replace(/,/g, '')
    const m = cleaned.match(/^[-+]?\d+(?:\.\d+)?/)
    if (!m) return null
    const parsed = Number(m[0])
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function formatUnitRatio(yUnit: string, xUnit: string): string {
  const y = yUnit.trim()
  const x = xUnit.trim()
  if (!y && !x) return 'units'
  if (!x) return y
  if (!y) return `per ${x}`
  return `${y} per ${x}`
}

function mergeIntervals(intervals: [number, number][]): [number, number][] {
  if (!intervals.length) return []
  const out: [number, number][] = [intervals[0]]
  for (let i = 1; i < intervals.length; i++) {
    const prev = out[out.length - 1]
    const cur = intervals[i]
    if (Math.abs(prev[1] - cur[0]) < EPS) {
      prev[1] = cur[1]
    } else {
      out.push(cur)
    }
  }
  return out
}

export function analyzeGraph(block: GraphBlock): GraphAnalysis {
  const xLabel = block.x_axis.label
  const xUnit = block.x_axis.unit
  const yLabel = block.y_axis.label
  const yUnit = block.y_axis.unit
  const slopeUnit = formatUnitRatio(yUnit, xUnit)

  const base: GraphAnalysis = {
    supported: false,
    title: block.title,
    xLabel,
    xUnit,
    yLabel,
    yUnit,
    shape: block.shape,
    interpretation: block.interpretation ?? [],
    keyPointsText: block.key_points ?? [],
    points: [],
    segments: [],
    xRange: null,
    yRange: null,
    extrema: null,
    xIntercepts: [],
    increasingIntervals: [],
    decreasingIntervals: [],
    constantIntervals: [],
    verticalX: [],
    slopeUnit,
  }

  const rows = block.data_table?.rows
  if (!rows || rows.length === 0) {
    return {
      ...base,
      reason: 'This graph does not include numeric plotted data points, so exact coordinates, slopes, and extrema cannot be computed. You can still hear its axes, shape, and approved interpretation.',
    }
  }

  const parsed: GraphPoint[] = []
  for (const r of rows) {
    const x = toFiniteNumber(r[0])
    const y = toFiniteNumber(r[1])
    if (x !== null && y !== null) parsed.push({ x, y })
  }

  if (parsed.length === 0) {
    return {
      ...base,
      reason: 'The table for this graph does not contain numeric coordinate pairs, so deterministic slope and interval calculations are not supported.',
    }
  }

  // Sort by x (preserving row order for vertical segments at the same x).
  const points = [...parsed].sort((a, b) => a.x - b.x)
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const xRange: [number, number] = [Math.min(...xs), Math.max(...xs)]
  const yRange: [number, number] = [Math.min(...ys), Math.max(...ys)]

  const segments: GraphSegment[] = []
  const inc: [number, number][] = []
  const dec: [number, number][] = []
  const con: [number, number][] = []
  const verticalX: number[] = []
  const xIntercepts: { x: number; exact: boolean }[] = []

  for (const p of points) {
    if (Math.abs(p.y) < EPS && !xIntercepts.some((it) => Math.abs(it.x - p.x) < EPS)) {
      xIntercepts.push({ x: p.x, exact: true })
    }
  }

  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i]
    const to = points[i + 1]
    const dx = to.x - from.x
    const dy = to.y - from.y

    if (Math.abs(dx) < EPS) {
      segments.push({ from, to, dx: 0, dy, slope: null, trend: 'vertical' })
      if (!verticalX.some((vx) => Math.abs(vx - from.x) < EPS)) verticalX.push(from.x)
      continue
    }

    const slope = dy / dx
    const trend = Math.abs(slope) < EPS ? 'constant' : slope > 0 ? 'increasing' : 'decreasing'
    segments.push({ from, to, dx, dy, slope, trend })

    if (trend === 'increasing') inc.push([from.x, to.x])
    else if (trend === 'decreasing') dec.push([from.x, to.x])
    else con.push([from.x, to.x])

    // Sign change strictly between two plotted points => linear-segment crossing estimate.
    if (from.y * to.y < 0) {
      const t = -from.y / dy
      const crossX = from.x + t * dx
      if (!xIntercepts.some((it) => Math.abs(it.x - crossX) < EPS)) {
        xIntercepts.push({ x: crossX, exact: false })
      }
    }
  }

  xIntercepts.sort((a, b) => a.x - b.x)

  const maxY = Math.max(...ys)
  const minY = Math.min(...ys)
  const globalMax = points.filter((p) => Math.abs(p.y - maxY) < EPS)
  const globalMin = points.filter((p) => Math.abs(p.y - minY) < EPS)
  const localMax: GraphPoint[] = []
  const localMin: GraphPoint[] = []
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1]
    const cur = points[i]
    const next = points[i + 1]
    // Skip vertical jumps (duplicate x values), which are discontinuities rather than smooth turning points.
    if (Math.abs(cur.x - prev.x) < EPS || Math.abs(next.x - cur.x) < EPS) continue
    if (cur.y > prev.y + EPS && cur.y > next.y + EPS) localMax.push(cur)
    if (cur.y < prev.y - EPS && cur.y < next.y - EPS) localMin.push(cur)
  }

  return {
    ...base,
    supported: true,
    points,
    segments,
    xRange,
    yRange,
    extrema: { globalMax, globalMin, localMax, localMin },
    xIntercepts,
    increasingIntervals: mergeIntervals(inc),
    decreasingIntervals: mergeIntervals(dec),
    constantIntervals: mergeIntervals(con),
    verticalX,
  }
}

export function describeAxes(a: GraphAnalysis): string {
  const parts = [
    `Horizontal axis (x): ${a.xLabel}, measured in ${a.xUnit}.`,
    `Vertical axis (y): ${a.yLabel}, measured in ${a.yUnit}.`,
  ]
  if (a.xRange && a.yRange) {
    parts.push(`The plotted ${a.xLabel} values range from ${fmtNum(a.xRange[0])} to ${fmtNum(a.xRange[1])} ${a.xUnit}.`)
    parts.push(`The plotted ${a.yLabel} values range from ${fmtNum(a.yRange[0])} to ${fmtNum(a.yRange[1])} ${a.yUnit}.`)
  }
  return parts.join(' ')
}

export function describePoint(a: GraphAnalysis, index: number): string {
  if (!a.supported || a.points.length === 0) {
    return a.reason ?? 'No plotted points are available for this graph.'
  }
  const idx = Math.max(0, Math.min(index, a.points.length - 1))
  const p = a.points[idx]
  const base = `Point ${idx + 1} of ${a.points.length}: ${a.xLabel} equals ${fmtNum(p.x)} ${a.xUnit}, and ${a.yLabel} equals ${fmtNum(p.y)} ${a.yUnit}.`
  if (idx < a.segments.length) {
    const s = a.segments[idx]
    if (s.trend === 'vertical') return `${base} Next segment is vertical at ${fmtNum(s.from.x)} ${a.xUnit} with undefined slope.`
    if (s.trend === 'constant') return `${base} Going to the next point it stays constant at slope zero.`
    const dir = s.trend === 'increasing' ? 'rises' : 'falls'
    return `${base} Moving to ${a.xLabel} ${fmtNum(s.to.x)} ${a.xUnit}, it ${dir} with slope ${fmtNum(s.slope!)} ${a.slopeUnit}.`
  }
  return `${base} This is the last plotted point.`
}

export function evaluateAtX(a: GraphAnalysis, targetX: number): { y: number; exact: boolean; multiValues?: number[] } | null {
  if (!a.supported || !a.xRange || a.points.length === 0) return null
  if (targetX < a.xRange[0] - EPS || targetX > a.xRange[1] + EPS) return null
  const exactMatches = a.points.filter((p) => Math.abs(p.x - targetX) < EPS)
  if (exactMatches.length > 1) {
    const distinctYs = [...new Set(exactMatches.map((p) => Math.round(p.y * 1e6) / 1e6))]
    if (distinctYs.length > 1) {
      return { y: distinctYs[0], exact: true, multiValues: distinctYs }
    }
    return { y: exactMatches[0].y, exact: true }
  }
  if (exactMatches.length === 1) return { y: exactMatches[0].y, exact: true }
  for (const s of a.segments) {
    if (s.trend === 'vertical') continue
    if (targetX >= s.from.x - EPS && targetX <= s.to.x + EPS) {
      const y = s.from.y + s.slope! * (targetX - s.from.x)
      return { y, exact: false }
    }
  }
  return null
}

export function describeValueAtX(a: GraphAnalysis, x: number): string {
  if (!a.supported || !a.xRange) return a.reason ?? 'Numeric values are not available for this graph.'
  const res = evaluateAtX(a, x)
  if (!res) {
    return `${a.xLabel} equals ${fmtNum(x)} ${a.xUnit} is outside the plotted range from ${fmtNum(a.xRange[0])} to ${fmtNum(a.xRange[1])} ${a.xUnit}. I will not extrapolate beyond the data.`
  }
  if (res.multiValues && res.multiValues.length > 1) {
    return `At ${a.xLabel} equals ${fmtNum(x)} ${a.xUnit}, the graph has a vertical segment with multiple plotted values of ${a.yLabel}: ${res.multiValues.map(fmtNum).join(', ')} ${a.yUnit}. It is not a single-valued function at this point.`
  }
  if (res.exact) {
    return `At ${a.xLabel} equals ${fmtNum(x)} ${a.xUnit}, the plotted value of ${a.yLabel} is ${fmtNum(res.y)} ${a.yUnit}.`
  }
  return `At ${a.xLabel} equals ${fmtNum(x)} ${a.xUnit}, the linearly interpolated value of ${a.yLabel} is ${fmtNum(res.y)} ${a.yUnit}. This is estimated between plotted points, not an exact curved reading.`
}

export function describeInterval(a: GraphAnalysis, x1: number, x2: number): string {
  if (!a.supported || !a.xRange) return a.reason ?? 'Numeric interval analysis is not available for this graph.'
  const lo = Math.min(x1, x2)
  const hi = Math.max(x1, x2)
  if (Math.abs(hi - lo) < EPS) return describeValueAtX(a, lo)
  const v1 = evaluateAtX(a, lo)
  const v2 = evaluateAtX(a, hi)
  if (!v1 || !v2) {
    return `The interval from ${fmtNum(lo)} to ${fmtNum(hi)} ${a.xUnit} goes outside the plotted range of ${fmtNum(a.xRange[0])} to ${fmtNum(a.xRange[1])} ${a.xUnit}. Please ask within that range.`
  }
  const dy = v2.y - v1.y
  const avgSlope = dy / (hi - lo)
  const direction = Math.abs(dy) < EPS ? 'stays constant overall' : dy > 0 ? 'increases overall' : 'decreases overall'
  const approxNote = (!v1.exact || !v2.exact) ? ' Endpoints use linear interpolation between plotted points.' : ''
  return `Between ${a.xLabel} ${fmtNum(lo)} and ${fmtNum(hi)} ${a.xUnit}, ${a.yLabel} goes from ${fmtNum(v1.y)} to ${fmtNum(v2.y)} ${a.yUnit}. It ${direction}, with a net change of ${fmtNum(dy)} ${a.yUnit} and an average slope of ${fmtNum(avgSlope)} ${a.slopeUnit}.${approxNote}`
}

export function describeSlopeAtIndex(a: GraphAnalysis, index: number): string {
  if (!a.supported || a.segments.length === 0) {
    return a.reason ?? 'At least two plotted points are needed to calculate a slope.'
  }
  const segIdx = Math.max(0, Math.min(index, a.segments.length - 1))
  const s = a.segments[segIdx]
  if (s.trend === 'vertical') {
    return `Between the two points at ${a.xLabel} ${fmtNum(s.from.x)} ${a.xUnit}, the segment is vertical. Its slope is undefined because change in ${a.xLabel} is zero.`
  }
  const meaning = s.trend === 'constant'
    ? 'A zero slope means the value is constant and flat.'
    : s.trend === 'increasing'
      ? 'A positive slope means the graph is rising as you move right.'
      : 'A negative slope means the graph is falling as you move right.'
  return `From ${a.xLabel} ${fmtNum(s.from.x)} to ${fmtNum(s.to.x)} ${a.xUnit}, ${a.yLabel} changes by ${fmtNum(s.dy)} ${a.yUnit} over ${fmtNum(s.dx)} ${a.xUnit}. Slope equals ${fmtNum(s.slope!)} ${a.slopeUnit}. ${meaning}`
}

function fmtIntervals(list: [number, number][], unit: string): string {
  return list.map(([lo, hi]) => `from ${fmtNum(lo)} to ${fmtNum(hi)} ${unit}`).join(', ')
}

export function describeIncreasingDecreasing(a: GraphAnalysis): string {
  if (!a.supported) return a.reason ?? 'Interval trends cannot be calculated without numeric data.'
  const parts: string[] = []
  parts.push(a.increasingIntervals.length ? `Increasing: ${fmtIntervals(a.increasingIntervals, a.xUnit)}.` : 'It has no increasing intervals in the plotted data.')
  parts.push(a.decreasingIntervals.length ? `Decreasing: ${fmtIntervals(a.decreasingIntervals, a.xUnit)}.` : 'It has no decreasing intervals in the plotted data.')
  if (a.constantIntervals.length) parts.push(`Constant (horizontal, zero slope): ${fmtIntervals(a.constantIntervals, a.xUnit)}.`)
  if (a.verticalX.length) parts.push(`Vertical segments at ${a.xLabel}: ${a.verticalX.map(fmtNum).join(', ')} ${a.xUnit}.`)
  return parts.join(' ')
}

export function describeExtrema(a: GraphAnalysis): string {
  if (!a.supported || !a.extrema) return a.reason ?? 'Extrema cannot be computed without numeric data.'
  const fmtPts = (pts: GraphPoint[]) => pts.map((p) => `${fmtNum(p.y)} ${a.yUnit} at ${a.xLabel} ${fmtNum(p.x)} ${a.xUnit}`).join(' and ')
  const parts = [
    `Across the plotted points, the highest value (global maximum) is ${fmtPts(a.extrema.globalMax)}.`,
    `The lowest value (global minimum) is ${fmtPts(a.extrema.globalMin)}.`,
  ]
  if (a.extrema.localMax.length) parts.push(`Local maximum at ${fmtPts(a.extrema.localMax)}.`)
  if (a.extrema.localMin.length) parts.push(`Local minimum at ${fmtPts(a.extrema.localMin)}.`)
  parts.push('Note: these extrema are based on the plotted points, not unplotted values in between.')
  return parts.join(' ')
}

export function describeIntersections(a: GraphAnalysis, other?: GraphAnalysis): string {
  if (!a.supported) return a.reason ?? 'Intersections cannot be computed without numeric data.'
  if (other && other.supported) {
    return compareGraphs(a, other, true)
  }
  if (!a.xIntercepts.length) {
    return `The plotted data does not cross the horizontal axis (${a.yLabel} equals 0).`
  }
  const items = a.xIntercepts.map((it) =>
    `${a.xLabel} equals ${fmtNum(it.x)} ${a.xUnit}${it.exact ? ' (exact plotted point)' : ' (estimated by linear segment crossing)'}`,
  )
  return `Axis crossings where ${a.yLabel} equals 0: ${items.join('; ')}.`
}

export function compareGraphs(a: GraphAnalysis, b: GraphAnalysis, intersectionsOnly = false): string {
  if (!a.supported || !b.supported || !a.xRange || !b.xRange) {
    return 'Both graphs need numeric plotted data to compare them reliably.'
  }
  const sameUnits = a.xUnit.toLowerCase() === b.xUnit.toLowerCase() && a.yUnit.toLowerCase() === b.yUnit.toLowerCase()
  const sameAxes = sameUnits && a.xLabel.toLowerCase() === b.xLabel.toLowerCase()
  const overlapLo = Math.max(a.xRange[0], b.xRange[0])
  const overlapHi = Math.min(a.xRange[1], b.xRange[1])
  if (!sameAxes && intersectionsOnly) {
    return `The two graphs use different axes or units (${a.xLabel} in ${a.xUnit}, ${a.yLabel} in ${a.yUnit} vs ${b.xLabel} in ${b.xUnit}, ${b.yLabel} in ${b.yUnit}), so intersections are not physically comparable.`
  }
  if (overlapHi < overlapLo) {
    return `${a.title} and ${b.title} do not share an overlapping ${a.xLabel} range, so they cannot be compared pointwise.`
  }

  const crossings: number[] = []
  const overlapIntervals: [number, number][] = []
  const sampleXs = [...new Set([...a.points.map((p) => p.x), ...b.points.map((p) => p.x)])]
    .filter((x) => x >= overlapLo - EPS && x <= overlapHi + EPS)
    .sort((u, v) => u - v)

  for (let i = 0; i < sampleXs.length - 1; i++) {
    const x1 = sampleXs[i]
    const x2 = sampleXs[i + 1]
    const va1 = evaluateAtX(a, x1)
    const vb1 = evaluateAtX(b, x1)
    const va2 = evaluateAtX(a, x2)
    const vb2 = evaluateAtX(b, x2)
    if (!va1 || !vb1 || !va2 || !vb2) continue
    const d1 = va1.y - vb1.y
    const d2 = va2.y - vb2.y
    if (Math.abs(d1) < EPS && Math.abs(d2) < EPS) {
      overlapIntervals.push([x1, x2])
      continue
    }
    if (Math.abs(d1) < EPS) {
      if (!crossings.some((c) => Math.abs(c - x1) < EPS)) crossings.push(x1)
    } else if (d1 * d2 < 0) {
      const cx = x1 + (-d1 / (d2 - d1)) * (x2 - x1)
      if (!crossings.some((c) => Math.abs(c - cx) < EPS)) crossings.push(cx)
    }
  }
  const mergedOverlap = mergeIntervals(overlapIntervals)
  const lastX = sampleXs[sampleXs.length - 1]
  if (lastX !== undefined) {
    const valA = evaluateAtX(a, lastX)
    const valB = evaluateAtX(b, lastX)
    if (valA && valB && Math.abs(valA.y - valB.y) < EPS && !crossings.some((c) => Math.abs(c - lastX) < EPS)) {
      crossings.push(lastX)
    }
  }

  if (intersectionsOnly) {
    if (!crossings.length && !mergedOverlap.length) {
      return `No intersections were found between ${a.title} and ${b.title} over the shared range ${fmtNum(overlapLo)} to ${fmtNum(overlapHi)} ${a.xUnit}.`
    }
    const parts: string[] = []
    if (crossings.length) parts.push(`meet at ${a.xLabel} equals ${crossings.map(fmtNum).join(', ')} ${a.xUnit}`)
    if (mergedOverlap.length) parts.push(`coincide over ${fmtIntervals(mergedOverlap, a.xUnit)}`)
    return `Over the shared range, ${a.title} and ${b.title} ${parts.join(' and ')} (computed from linear segments between plotted points).`
  }

  const maxA = a.extrema!.globalMax[0].y
  const maxB = b.extrema!.globalMax[0].y
  const unitNote = sameAxes ? '' : ` Note: axes or units differ (${a.yUnit} vs ${b.yUnit}), so compare trends rather than raw heights.`
  const crossNote = sameAxes && (crossings.length || mergedOverlap.length)
    ? ` They ${crossings.length ? `intersect at ${a.xLabel} equals ${crossings.map(fmtNum).join(', ')} ${a.xUnit}` : ''}${crossings.length && mergedOverlap.length ? ' and ' : ''}${mergedOverlap.length ? `coincide over ${fmtIntervals(mergedOverlap, a.xUnit)}` : ''}.`
    : ''
  return `Comparing ${a.title} and ${b.title} over ${fmtNum(overlapLo)} to ${fmtNum(overlapHi)} ${a.xUnit}. ${a.title} reaches a maximum of ${fmtNum(maxA)} ${a.yUnit}; ${b.title} reaches ${fmtNum(maxB)} ${b.yUnit}.${crossNote}${unitNote}`
}

/** 7-part structured teaching explanation (or concise simple mode). */
export function explainGraphStructured(a: GraphAnalysis, mode: 'full' | 'simple' = 'full'): string {
  if (!a.supported) {
    const parts = [
      `Graph: ${a.title}. Shape: ${a.shape}.`,
      describeAxes(a),
      a.reason ?? '',
      a.interpretation.length ? `From your approved lesson: ${a.interpretation.join(' ')}` : '',
    ]
    return parts.filter(Boolean).join(' ')
  }

  if (mode === 'simple') {
    const trend = a.increasingIntervals.length && !a.decreasingIntervals.length
      ? 'goes up'
      : a.decreasingIntervals.length && !a.increasingIntervals.length
        ? 'goes down'
        : 'changes direction'
    return `In simple words: this graph shows how ${a.yLabel} changes with ${a.xLabel}. From ${fmtNum(a.xRange![0])} to ${fmtNum(a.xRange![1])} ${a.xUnit}, it ${trend}, between ${fmtNum(a.yRange![0])} and ${fmtNum(a.yRange![1])} ${a.yUnit}. ${a.interpretation[0] ?? ''}`.trim()
  }

  const first = a.points[0]
  const last = a.points[a.points.length - 1]
  const checkQ = a.points.length >= 2
    ? `Quick check: what is the ${a.yLabel} when ${a.xLabel} is ${fmtNum(a.points[Math.min(1, a.points.length - 1)].x)} ${a.xUnit}? Say value at ${fmtNum(a.points[Math.min(1, a.points.length - 1)].x)} to check.`
    : ''

  return [
    `1. What it represents: ${a.title}. Shape: ${a.shape}.`,
    `2. Axes and units: ${describeAxes(a)}`,
    `3. Key plotted points: starts at (${fmtNum(first.x)} ${a.xUnit}, ${fmtNum(first.y)} ${a.yUnit}) and ends at (${fmtNum(last.x)} ${a.xUnit}, ${fmtNum(last.y)} ${a.yUnit}), with ${a.points.length} plotted points total.`,
    `4. How it changes: ${describeIncreasingDecreasing(a)}`,
    `5. Mathematical properties: ${describeExtrema(a)}`,
    a.interpretation.length ? `6. What to understand: ${a.interpretation.join(' ')}` : '',
    checkQ ? `7. ${checkQ}` : '',
  ].filter(Boolean).join(' ')
}
