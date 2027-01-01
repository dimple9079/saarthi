/**
 * Deterministic Free-Body Diagram (FBD) model for Newton's Laws (Class XI).
 *
 * Mirrors backend/app/stem/solvers.py `solve_inclined_plane` and `solve_atwood_machine`.
 * REVIEW-ONLY: Not mounted in normal student TopicPage until Laws of Motion is approved.
 */

export interface FbdForce {
  id: string
  name: string
  magnitudeN: number
  direction: string
  parallelComponentN: number // + = down the incline (or downward for m1)
  perpendicularComponentN: number // + = outward normal (or upward)
  explanation: string
}

export interface InclinedFbdResult {
  system: 'inclined_plane'
  reviewStatus: 'review_required'
  status: 'sliding_down' | 'stationary'
  massKg: number
  angleDeg: number
  mu: number
  g: number
  forces: FbdForce[]
  netParallelN: number
  accelerationMs2: number
  summary: string
  assumptions: string[]
}

const r3 = (n: number) => {
  const v = Math.round(n * 1000) / 1000
  return Math.abs(v) < 1e-9 ? 0 : v
}

export function computeInclinedFbd(
  massKg: number,
  angleDeg: number,
  mu: number = 0.0,
  g: number = 9.8,
): InclinedFbdResult {
  if (![massKg, angleDeg, mu, g].every(Number.isFinite)) {
    throw new Error('All parameters (mass, angle, mu, g) must be finite numbers.')
  }
  if (massKg <= 0 || massKg > 1e5) throw new Error('Mass must be strictly positive (<= 100000 kg).')
  if (angleDeg <= 0 || angleDeg >= 90) throw new Error('Incline angle must be strictly between 0 and 90 degrees.')
  if (mu < 0 || mu > 5) throw new Error('Friction coefficient mu must be between 0 and 5.')
  if (g <= 0) throw new Error('Gravity g must be strictly positive.')

  const rad = (angleDeg * Math.PI) / 180
  const weight = massKg * g
  const normal = weight * Math.cos(rad)
  const fPar = weight * Math.sin(rad)
  const fFricMax = mu * normal

  const sliding = fPar > fFricMax + 1e-9
  const friction = sliding ? fFricMax : fPar
  const netParallel = sliding ? fPar - friction : 0
  const accel = sliding ? netParallel / massKg : 0

  const forces: FbdForce[] = [
    {
      id: 'gravity',
      name: 'Gravitational force (Weight, mg)',
      magnitudeN: r3(weight),
      direction: 'Vertically downward',
      parallelComponentN: r3(fPar),
      perpendicularComponentN: r3(-normal),
      explanation: `Weight mg = ${r3(weight)} N resolves into ${r3(fPar)} N down the incline and ${r3(normal)} N into the surface.`,
    },
    {
      id: 'normal',
      name: 'Normal reaction (N)',
      magnitudeN: r3(normal),
      direction: 'Perpendicular outward from the inclined surface',
      parallelComponentN: 0,
      perpendicularComponentN: r3(normal),
      explanation: `Balances the perpendicular weight component mg cos θ = ${r3(normal)} N so the block does not sink into the plane.`,
    },
    {
      id: 'friction',
      name: sliding ? 'Kinetic friction (f_k)' : 'Static friction (f_s)',
      magnitudeN: r3(friction),
      direction: 'Up the incline (opposing impending/actual slip)',
      parallelComponentN: r3(-friction),
      perpendicularComponentN: 0,
      explanation: sliding
        ? `Maximum friction μN = ${r3(fFricMax)} N is less than down-slope gravity ${r3(fPar)} N, so kinetic friction opposes motion.`
        : `Static friction matches down-slope gravity (${r3(fPar)} N <= μN = ${r3(fFricMax)} N), holding the block at rest.`,
    },
  ]

  const statusTxt = sliding ? 'sliding down the plane' : 'stationary (held by static friction)'
  const summary =
    `Free-body diagram for ${r3(massKg)} kg block on a ${r3(angleDeg)}° incline (μ = ${r3(mu)}, g = ${r3(g)} m/s²): ` +
    `net down-slope force is ${r3(netParallel)} N, acceleration is ${r3(accel)} m/s² (${statusTxt}).`

  return {
    system: 'inclined_plane',
    reviewStatus: 'review_required',
    status: sliding ? 'sliding_down' : 'stationary',
    massKg: r3(massKg),
    angleDeg: r3(angleDeg),
    mu: r3(mu),
    g: r3(g),
    forces,
    netParallelN: r3(netParallel),
    accelerationMs2: r3(accel),
    summary,
    assumptions: [
      'Simplified single-coefficient model: static and kinetic friction treated equal (μ_s = μ_k = μ), NOT universal for all real surfaces',
      'Rigid block with no rotation or air resistance',
      `Uniform gravitational field g = ${r3(g)} m/s²`,
      'Review-required preview component — Laws of Motion chapter is not yet approved for student publication',
    ],
  }
}

export function computeAtwoodFbd(
  m1Kg: number,
  m2Kg: number,
  g: number = 9.8,
): { forces: FbdForce[]; accelerationMs2: number; tensionN: number; g: number; summary: string; assumptions: string[]; reviewStatus: 'review_required' } {
  if (![m1Kg, m2Kg, g].every(Number.isFinite) || m1Kg <= 0 || m2Kg <= 0 || g <= 0) {
    throw new Error('m1, m2, and g must all be strictly positive finite numbers.')
  }
  if (g > 30) {
    throw new Error('Gravity g must be <= 30 m/s².')
  }
  const accel = ((m1Kg - m2Kg) * g) / (m1Kg + m2Kg)
  const tension = (2 * m1Kg * m2Kg * g) / (m1Kg + m2Kg)
  const dir = accel > 1e-9 ? 'm1 downward, m2 upward' : accel < -1e-9 ? 'm2 downward, m1 upward' : 'balanced equilibrium'
  const forces: FbdForce[] = [
    { id: 'm1-weight', name: 'Mass 1 weight (m₁g)', magnitudeN: r3(m1Kg * g), direction: 'Downward on m₁', parallelComponentN: r3(m1Kg * g), perpendicularComponentN: 0, explanation: `Downward gravity on m₁ using g = ${r3(g)} m/s²: ${r3(m1Kg)} × ${r3(g)} = ${r3(m1Kg * g)} N.` },
    { id: 'm1-tension', name: 'String tension on m₁ (T)', magnitudeN: r3(tension), direction: 'Upward on m₁', parallelComponentN: r3(-tension), perpendicularComponentN: 0, explanation: `Ideal pulley tension pulls m₁ upward with ${r3(tension)} N.` },
    { id: 'm2-weight', name: 'Mass 2 weight (m₂g)', magnitudeN: r3(m2Kg * g), direction: 'Downward on m₂', parallelComponentN: r3(-m2Kg * g), perpendicularComponentN: 0, explanation: `Downward gravity on m₂ using g = ${r3(g)} m/s²: ${r3(m2Kg)} × ${r3(g)} = ${r3(m2Kg * g)} N.` },
    { id: 'm2-tension', name: 'String tension on m₂ (T)', magnitudeN: r3(tension), direction: 'Upward on m₂', parallelComponentN: r3(tension), perpendicularComponentN: 0, explanation: `Same ideal tension pulls m₂ upward with ${r3(tension)} N.` },
  ]
  return {
    forces,
    accelerationMs2: r3(accel),
    tensionN: r3(tension),
    g: r3(g),
    reviewStatus: 'review_required',
    summary: `Atwood machine (m₁ = ${r3(m1Kg)} kg, m₂ = ${r3(m2Kg)} kg, g = ${r3(g)} m/s²): |a| = ${r3(Math.abs(accel))} m/s² (${dir}), T = ${r3(tension)} N.`,
    assumptions: [
      'Massless, inextensible string and ideal massless, frictionless pulley',
      'No air resistance',
      `Uniform gravitational field g = ${r3(g)} m/s² (choose 9.8 m/s² standard or 10 m/s² exam approximation)`,
      'Review-required preview component — Laws of Motion chapter is not yet approved for student publication',
    ],
  }
}
