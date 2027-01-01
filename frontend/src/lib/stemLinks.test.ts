import { describe, expect, it } from 'vitest'
import { getStemLinksForTopic } from './stemLinks'

describe('getStemLinksForTopic', () => {
  it('maps approved Physics 1D Motion chapter strictly to 1D kinematics and graph tools (NO 2D projectile)', () => {
    const types = getStemLinksForTopic('physics', 'Motion in a Straight Line', 'Velocity and Acceleration').map((l) => l.type)
    expect(types).toContain('physics_kinematics')
    expect(types).toContain('graph_analyze')
    expect(types).not.toContain('physics_projectile')
  })

  it('exposes 2D projectile only for Motion in a Plane / Projectile topics', () => {
    const types = getStemLinksForTopic('physics', 'Motion in a Plane', 'Projectile Motion').map((l) => l.type)
    expect(types).toContain('physics_projectile')
  })

  it('maps Physics Rotational Mechanics topics to torque, inertia, and angular conservation', () => {
    const types = getStemLinksForTopic('physics', 'Systems of Particles and Rotational Motion', 'Torque and Angular Momentum').map((l) => l.type)
    expect(types).toContain('physics_torque_angular')
    expect(types).toContain('physics_moment_of_inertia')
    expect(types).toContain('physics_angular_conservation')
  })

  it('maps Mathematics Conic Sections, Calculus, and Matrices correctly', () => {
    expect(getStemLinksForTopic('mathematics', 'Conic Sections', 'Parabola').map((l) => l.type)).toEqual(
      expect.arrayContaining(['math_circle', 'math_parabola', 'math_ellipse', 'math_hyperbola']),
    )
    expect(getStemLinksForTopic('mathematics', 'Matrices', 'Matrix Multiplication').map((l) => l.type)).toContain('matrix_multiply')
    expect(getStemLinksForTopic('mathematics', 'Limits and Derivatives', 'Continuity').map((l) => l.type)).toEqual(
      expect.arrayContaining(['math_derivative', 'math_limit', 'math_continuity']),
    )
  })

  it('maps Chemistry kinetics and Biology genetics without exposing unapproved diagrams', () => {
    expect(getStemLinksForTopic('chemistry', 'Chemical Kinetics', 'Half-life').map((l) => l.type)).toContain('chemistry_half_life')
    expect(getStemLinksForTopic('biology', 'Principles of Inheritance', 'Mendelian Cross').map((l) => l.type)).toContain('biology_punnett')
    expect(getStemLinksForTopic('biology', 'Human Heart', 'Cardiac Cycle')).toEqual([])
  })
})
