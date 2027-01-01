import { describe, expect, it } from 'vitest'
import { computeAtwoodFbd, computeInclinedFbd } from './fbdModel'

describe('Deterministic Free-Body Diagram model (review-only)', () => {
  it('computes inclined plane sliding regime with exact vector components and forces', () => {
    const res = computeInclinedFbd(10, 30, 0.2, 10)
    expect(res.reviewStatus).toBe('review_required')
    expect(res.status).toBe('sliding_down')
    // Weight=100, mg sin30=50, N=mg cos30=86.603, f=0.2*86.603=17.321, F_net=32.679
    expect(res.forces.find((f) => f.id === 'gravity')?.magnitudeN).toBe(100)
    expect(res.forces.find((f) => f.id === 'normal')?.magnitudeN).toBeCloseTo(86.603, 2)
    expect(res.forces.find((f) => f.id === 'friction')?.magnitudeN).toBeCloseTo(17.321, 2)
    expect(res.netParallelN).toBeCloseTo(32.679, 2)
    expect(res.accelerationMs2).toBeCloseTo(3.268, 2)
    expect(res.assumptions.some((a) => /μ_s = μ_k/i.test(a))).toBe(true)
  })

  it('computes static friction equilibrium when down-slope gravity <= μN', () => {
    const res = computeInclinedFbd(10, 30, 0.8, 10)
    expect(res.status).toBe('stationary')
    expect(res.netParallelN).toBe(0)
    expect(res.accelerationMs2).toBe(0)
    expect(res.forces.find((f) => f.id === 'friction')?.magnitudeN).toBeCloseTo(50, 2)
  })

  it('rejects invalid mass, angle, or negative friction coefficient', () => {
    expect(() => computeInclinedFbd(0, 30, 0.2)).toThrow()
    expect(() => computeInclinedFbd(10, 90, 0.2)).toThrow()
    expect(() => computeInclinedFbd(10, 30, -0.1)).toThrow()
  })

  it('computes Atwood connected-body forces for equal and unequal masses', () => {
    const eq = computeAtwoodFbd(5, 5, 9.8)
    expect(eq.accelerationMs2).toBe(0)
    expect(eq.tensionN).toBe(49)
    expect(eq.reviewStatus).toBe('review_required')

    const uneq = computeAtwoodFbd(6, 4, 10)
    expect(uneq.accelerationMs2).toBe(2)
    expect(uneq.tensionN).toBe(48)
    expect(uneq.g).toBe(10)
    expect(uneq.summary).toContain('g = 10 m/s²')
    expect(uneq.assumptions.some((a) => /g = 10 m\/s²/.test(a))).toBe(true)
    expect(uneq.forces).toHaveLength(4)
  })

  it('rejects non-positive or unrealistic gravity values', () => {
    expect(() => computeAtwoodFbd(6, 4, 0)).toThrow()
    expect(() => computeAtwoodFbd(6, 4, 35)).toThrow()
  })
})
