import { describe, expect, it } from 'vitest'
import {
  DEFAULT_MAX_HZ,
  DEFAULT_MIN_HZ,
  compareIntervalStats,
  computeIntervalStats,
  computeZeroReferenceHz,
  describeSonificationMapping,
  findCriticalPointsAndExtrema,
  findZeroCrossings,
  mapValueToFrequency,
  waveformForValue,
} from './audioSonify'

describe('audioSonify mapping & safety', () => {
  it('maps minimum to minHz and maximum to maxHz symmetrically on octave scale', () => {
    expect(mapValueToFrequency(0, 0, 10)).toBe(DEFAULT_MIN_HZ)
    expect(mapValueToFrequency(10, 0, 10)).toBe(DEFAULT_MAX_HZ)
    // Midpoint on log-pitch scale is geometric mean sqrt(220 * 880) = 440 Hz (A4)
    expect(mapValueToFrequency(5, 0, 10)).toBe(440)
  })

  it('handles constant / zero-range series cleanly without division by zero', () => {
    expect(mapValueToFrequency(7, 7, 7)).toBe(440)
    expect(mapValueToFrequency(0, 0, 0)).toBe(440)
  })

  it('clamps extreme out-of-range values and non-finite inputs safely', () => {
    expect(mapValueToFrequency(1e9, 0, 10)).toBe(DEFAULT_MAX_HZ)
    expect(mapValueToFrequency(-1e9, 0, 10)).toBe(DEFAULT_MIN_HZ)
    expect(mapValueToFrequency(Number.NaN, 0, 10)).toBe(440)
  })

  it('uses distinct polarity waveforms for negative vs non-negative values', () => {
    expect(waveformForValue(-5)).toBe('triangle')
    expect(waveformForValue(0)).toBe('sine')
    expect(waveformForValue(5)).toBe('sine')
  })

  it('describes units, scales, and polarity clearly before playback', () => {
    const desc = describeSonificationMapping('Time', 's', 'Velocity', 'm/s', -10, 20)
    expect(desc).toMatch(/Time \(s\)/i)
    expect(desc).toMatch(/Velocity from -10 to 20 \(m\/s\)/i)
    expect(desc).toMatch(/triangle/i)
    expect(desc).toMatch(/sine/i)
    const constDesc = describeSonificationMapping('Time', 's', 'Acceleration', 'm/s²', 2, 2)
    expect(constDesc).toMatch(/Constant value 2/i)
    expect(computeZeroReferenceHz(-10, 10)).toBe(440)
    expect(computeZeroReferenceHz(0, 10)).toBeNull()
    expect(desc).toMatch(/Zero reference \(y = 0\)/i)
  })

  it('computes deterministic secant slope, Physics labels, trapezoidal area, and interval comparison', () => {
    const posPts = [{ x: 0, y: 0 }, { x: 2, y: 10 }, { x: 4, y: 10 }, { x: 6, y: 4 }]
    const s1 = computeIntervalStats(posPts, 0, 1, 'Time', 's', 'Position', 'm')!
    expect(s1.dx).toBe(2)
    expect(s1.dy).toBe(10)
    expect(s1.slope).toBe(5)
    expect(s1.physicalLabel).toBe('average velocity')
    expect(s1.summary).toMatch(/average \(secant\) slope/i)
    expect(s1.summary).not.toMatch(/instantaneous derivative/i)

    const velPts = [{ x: 0, y: 0 }, { x: 4, y: 8 }]
    const sv = computeIntervalStats(velPts, 0, 1, 'Time', 's', 'Velocity', 'm/s')!
    expect(sv.physicalLabel).toBe('average acceleration')
    expect(sv.slope).toBe(2)
    expect(sv.trapezoidArea).toBe(16)
    expect(sv.areaUnit).toBe('m')

    // Arbitrary math graph must NOT receive Physics labels
    const mathPts = [{ x: 0, y: 1 }, { x: 2, y: 5 }]
    const sm = computeIntervalStats(mathPts, 0, 1, 'x', '', 'y', '')!
    expect(sm.physicalLabel).toBeNull()
    expect(sm.trapezoidArea).toBeNull()

    // Vertical segment -> null slope
    const vert = computeIntervalStats([{ x: 3, y: 0 }, { x: 3, y: 5 }], 0, 1, 'x', '', 'y', '')!
    expect(vert.slope).toBeNull()
    expect(vert.trend).toBe('vertical')

    // Same point -> null
    expect(computeIntervalStats(posPts, 1, 1, 'Time', 's', 'Position', 'm')).toBeNull()

    // Comparison
    const s2 = computeIntervalStats(posPts, 2, 3, 'Time', 's', 'Position', 'm')!
    const cmp = compareIntervalStats(s1, s2)
    expect(cmp).toMatch(/interval 1.*steeper/i)
    expect(cmp).toMatch(/opposite directions/i)
  })

  it('detects exact and interpolated zero crossings and sampled turning points honestly', () => {
    const pts = [{ x: -2, y: 4 }, { x: -1, y: 0 }, { x: 0, y: -2 }, { x: 2, y: 2 }, { x: 3, y: 2 }]
    const zeros = findZeroCrossings(pts)
    expect(zeros).toEqual([
      { x: -1, exact: true },
      { x: 1, exact: false },
    ])

    const ex = findCriticalPointsAndExtrema(
      [{ x: 0, y: 0 }, { x: 1, y: 3 }, { x: 2, y: 1 }, { x: 3, y: 4 }, { x: 4, y: 4 }],
      'x', '', 'f(x)', '',
    )
    expect(ex.localMaxima).toEqual([{ x: 1, y: 3 }])
    expect(ex.localMinima).toEqual([{ x: 2, y: 1 }])
    expect(ex.flatRegions).toHaveLength(1)
    expect(ex.summary).toMatch(/not exact symbolic proof/i)
  })
})
