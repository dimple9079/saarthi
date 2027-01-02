import { describe, expect, it } from 'vitest'
import { buildWalkthroughSegments } from './AudioGraphSonifyControls'
import type { GraphAnalysis } from '../lib/voice/graphAnalysis'

describe('buildWalkthroughSegments', () => {
  it('generates sequential start, rising/falling/flat slope, and end segments', () => {
    const analysis: GraphAnalysis = {
      supported: true,
      title: 'Velocity vs Time',
      xLabel: 'Time',
      xUnit: 's',
      yLabel: 'Velocity',
      yUnit: 'm/s',
      shape: 'Trapezoid',
      interpretation: [],
      keyPointsText: [],
      points: [{ x: 0, y: 0 }, { x: 2, y: 10 }, { x: 4, y: 10 }, { x: 6, y: 0 }],
      segments: [],
      xRange: [0, 6],
      yRange: [0, 10],
      extrema: null,
      xIntercepts: [],
      increasingIntervals: [],
      decreasingIntervals: [],
      constantIntervals: [],
      verticalX: [],
      slopeUnit: 'm/s²',
    }
    const segs = buildWalkthroughSegments(analysis)
    expect(segs).toHaveLength(5)
    expect(segs[0].text).toContain('Starting at Time 0 s')
    expect(segs[1].text).toContain('rising steadily, positive slope')
    expect(segs[2].text).toContain('flat constant')
    expect(segs[3].text).toContain('falling, negative slope')
    expect(segs[4].text).toContain('Ending at Time 6 s')
  })
})
