import { describe, expect, it } from 'vitest'
import { compareKinematics, computeKinematics, toGraphAnalysis } from './kinematicsSim'

describe('1D kinematics simulation model', () => {
  it('computes exact position, velocity, and displacement for uniform acceleration', () => {
    const res = computeKinematics({ x0: 2, u: 0, a: 4, tMax: 5, samples: 5 })
    expect(res.finalVelocity).toBe(20)
    expect(res.finalPosition).toBe(52) // 2 + 0 + 0.5*4*25
    expect(res.displacement).toBe(50)
    expect(res.reversal).toBeNull()
    expect(res.motionType).toBe('accelerating_forward')
  })

  it('detects direction reversal (v = 0) when initial velocity and acceleration oppose', () => {
    const res = computeKinematics({ x0: 0, u: 10, a: -2, tMax: 8, samples: 8 })
    expect(res.reversal).toEqual({ t: 5, x: 25 })
    expect(res.motionType).toBe('reversing')
    expect(res.summary).toMatch(/reverses.*t = 5 s.*x = 25 m/i)
  })

  it('handles uniform velocity and at-rest edge cases', () => {
    expect(computeKinematics({ x0: 0, u: 6, a: 0, tMax: 4 }).motionType).toBe('uniform_velocity')
    expect(computeKinematics({ x0: 5, u: 0, a: 0, tMax: 4 }).motionType).toBe('at_rest')
  })

  it('rejects invalid duration and non-finite inputs', () => {
    expect(() => computeKinematics({ x0: 0, u: 0, a: 2, tMax: 0 })).toThrow()
    expect(() => computeKinematics({ x0: Number.NaN, u: 0, a: 2, tMax: 5 })).toThrow()
  })

  it('produces accurate before/after comparisons and AudioGraph analyses', () => {
    const prev = computeKinematics({ x0: 0, u: 0, a: 2, tMax: 5 })
    const cur = computeKinematics({ x0: 0, u: 0, a: 4, tMax: 5 })
    const cmp = compareKinematics(prev, cur)
    expect(cmp).toMatch(/25 m to 50 m.*Δx = \+25 m/i)
    expect(cmp).toMatch(/10 m\/s to 20 m\/s.*Δv = \+10 m\/s/i)

    const posGraph = toGraphAnalysis(cur, 'position')
    expect(posGraph.yLabel).toBe('Position')
    expect(posGraph.yUnit).toBe('m')
    const velGraph = toGraphAnalysis(cur, 'velocity')
    expect(velGraph.yLabel).toBe('Velocity')
    expect(velGraph.yUnit).toBe('m/s')
  })
})
