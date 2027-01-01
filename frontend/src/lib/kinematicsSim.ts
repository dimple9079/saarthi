/**
 * Pure deterministic 1D constant-acceleration kinematics simulation model
 * for approved Physics XI Chapter 2 (Motion in a Straight Line).
 *
 * Equations:
 *   x(t) = x0 + u*t + 0.5*a*t^2
 *   v(t) = u + a*t
 *   a(t) = a (constant)
 *
 * Strictly 1D — never models 2D projectile motion.
 */
import type { GraphAnalysis } from './voice/graphAnalysis'

export interface KinematicsParams {
  x0: number // initial position (m)
  u: number // initial velocity (m/s)
  a: number // constant acceleration (m/s^2)
  tMax: number // total simulation duration (s)
  samples?: number // number of intervals (default 6)
}

export interface KinematicsSample {
  t: number
  x: number
  v: number
  a: number
}

export interface KinematicsReversal {
  t: number
  x: number
}

export interface KinematicsResult {
  params: KinematicsParams
  samples: KinematicsSample[]
  finalPosition: number
  finalVelocity: number
  displacement: number
  motionType: 'uniform_velocity' | 'accelerating_forward' | 'decelerating' | 'reversing' | 'at_rest'
  reversal: KinematicsReversal | null
  summary: string
  assumptions: string[]
}

const r3 = (n: number) => {
  const v = Math.round(n * 1000) / 1000
  return Math.abs(v) < 1e-9 ? 0 : v
}

export function validateKinematicsParams(p: KinematicsParams): string | null {
  if (![p.x0, p.u, p.a, p.tMax].every(Number.isFinite)) {
    return 'All parameters (x0, u, a, t_max) must be finite numbers.'
  }
  if (p.tMax <= 0 || p.tMax > 120) {
    return 'Simulation duration t_max must be between 0 and 120 seconds.'
  }
  if (Math.abs(p.x0) > 1e5 || Math.abs(p.u) > 1e4 || Math.abs(p.a) > 1e3) {
    return 'Parameters exceed lab bounds (|x0| <= 100000 m, |u| <= 10000 m/s, |a| <= 1000 m/s²).'
  }
  return null
}

export function computeKinematics(params: KinematicsParams): KinematicsResult {
  const err = validateKinematicsParams(params)
  if (err) throw new Error(err)
  const n = Math.max(2, Math.min(20, Math.round(params.samples ?? 6)))
  const samples: KinematicsSample[] = []
  for (let i = 0; i <= n; i++) {
    const t = r3((params.tMax * i) / n)
    const v = r3(params.u + params.a * t)
    const x = r3(params.x0 + params.u * t + 0.5 * params.a * t * t)
    samples.push({ t, x, v, a: r3(params.a) })
  }

  let reversal: KinematicsReversal | null = null
  if (Math.abs(params.a) > 1e-12) {
    const tRev = -params.u / params.a
    if (tRev > 1e-9 && tRev <= params.tMax + 1e-9) {
      const xRev = params.x0 + params.u * tRev + 0.5 * params.a * tRev * tRev
      reversal = { t: r3(tRev), x: r3(xRev) }
    }
  }

  const final = samples[samples.length - 1]
  const displacement = r3(final.x - params.x0)
  let motionType: KinematicsResult['motionType']
  if (Math.abs(params.u) < 1e-12 && Math.abs(params.a) < 1e-12) {
    motionType = 'at_rest'
  } else if (Math.abs(params.a) < 1e-12) {
    motionType = 'uniform_velocity'
  } else if (reversal !== null) {
    motionType = 'reversing'
  } else if (params.u * params.a >= 0) {
    motionType = 'accelerating_forward'
  } else {
    motionType = 'decelerating'
  }

  const revTxt = reversal
    ? ` Direction reverses (v = 0 m/s) at t = ${reversal.t} s, x = ${reversal.x} m.`
    : ''
  const summary =
    `1D motion from t = 0 to ${r3(params.tMax)} s (x0 = ${r3(params.x0)} m, u = ${r3(params.u)} m/s, a = ${r3(params.a)} m/s²): ` +
    `final position x = ${final.x} m, displacement = ${displacement} m, final velocity v = ${final.v} m/s (${motionType.replace(/_/g, ' ')}).${revTxt}`

  return {
    params,
    samples,
    finalPosition: final.x,
    finalVelocity: final.v,
    displacement,
    motionType,
    reversal,
    summary,
    assumptions: [
      'Strictly 1D motion along a straight line (not 2D projectile motion)',
      'Constant uniform acceleration over the entire duration',
      'Air resistance and rotational effects neglected',
    ],
  }
}

export function compareKinematics(prev: KinematicsResult, cur: KinematicsResult): string {
  const dx = r3(cur.finalPosition - prev.finalPosition)
  const dv = r3(cur.finalVelocity - prev.finalVelocity)
  return (
    `Comparison vs previous simulation: ` +
    `final position changed from ${prev.finalPosition} m to ${cur.finalPosition} m (Δx = ${dx >= 0 ? '+' : ''}${dx} m); ` +
    `final velocity changed from ${prev.finalVelocity} m/s to ${cur.finalVelocity} m/s (Δv = ${dv >= 0 ? '+' : ''}${dv} m/s).`
  )
}

export function toGraphAnalysis(res: KinematicsResult, kind: 'position' | 'velocity'): GraphAnalysis {
  const isPos = kind === 'position'
  const points = res.samples.map((s) => ({ x: s.t, y: isPos ? s.x : s.v }))
  const ys = points.map((p) => p.y)
  const yMin = Math.min(...ys)
  const yMax = Math.max(...ys)
  const yLabel = isPos ? 'Position' : 'Velocity'
  const yUnit = isPos ? 'm' : 'm/s'
  return {
    supported: true,
    title: isPos ? 'Position–time graph x(t)' : 'Velocity–time graph v(t)',
    xLabel: 'Time',
    xUnit: 's',
    yLabel,
    yUnit,
    shape: isPos ? 'quadratic or linear 1D position curve' : 'linear 1D velocity line',
    interpretation: [res.summary],
    keyPointsText: [],
    points,
    segments: [],
    xRange: [0, res.params.tMax],
    yRange: [yMin, yMax],
    extrema: null,
    xIntercepts: [],
    increasingIntervals: [],
    decreasingIntervals: [],
    constantIntervals: [],
    verticalX: [],
    slopeUnit: isPos ? 'm per s' : 'm/s per s',
  }
}
