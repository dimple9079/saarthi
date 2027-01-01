export interface StemTopicLink {
  type: string
  label: string
}

/**
 * Maps an approved CBSE topic/chapter to relevant deterministic STEM Lab solvers.
 * Never exposes unapproved Biology diagrams (those remain gated by getDiagramForTopic).
 */
export function getStemLinksForTopic(
  subjectSlug: string | undefined | null,
  chapterTitle: string | undefined | null,
  topicTitle: string | undefined | null,
): StemTopicLink[] {
  const subj = (subjectSlug || '').toLowerCase()
  const text = `${chapterTitle || ''} ${topicTitle || ''}`.toLowerCase()
  const links: StemTopicLink[] = []
  const add = (type: string, label: string) => {
    if (!links.some((l) => l.type === type)) links.push({ type, label })
  }

  if (subj.includes('phys')) {
    if (/motion|kinematics|velocity|acceleration|speed|straight line/.test(text)) {
      add('physics_kinematics', 'Kinematics solver (u, v, a, t)')
      add('graph_analyze', 'Motion graph analyser')
    }
    if (/projectile|motion in a plane|2d motion/.test(text)) {
      add('physics_projectile', 'Projectile motion explorer')
    }
    if (/force|newton|law|friction|incline|pulley|atwood/.test(text)) {
      add('physics_force', "Newton's Second Law (F = ma)")
      add('physics_inclined_plane', 'Inclined plane & friction')
      add('physics_atwood', 'Atwood machine (tension & acceleration)')
    }
    if (/work|energy|power/.test(text)) {
      add('physics_work_energy', 'Work, kinetic & potential energy')
    }
    if (/circular|gravitation|oscillation|pendulum|shm/.test(text)) {
      add('physics_circular_motion', 'Uniform circular motion')
      add('physics_gravitation', 'Universal gravitation')
      add('physics_pendulum', 'Simple pendulum / SHM')
    }
    if (/rotation|torque|inertia|angular/.test(text)) {
      add('physics_torque_angular', 'Torque, α, L & rotational KE')
      add('physics_moment_of_inertia', 'Moment of inertia & rolling')
      add('physics_angular_conservation', 'Angular momentum conservation')
    }
    if (/electric|ohm|current|circuit/.test(text)) {
      add('physics_ohms_law', "Ohm's Law & power")
    }
  } else if (subj.includes('math')) {
    if (/matrix|matrices|determinant/.test(text)) {
      add('matrix_multiply', 'Matrix multiplication (A × B)')
    }
    if (/quadratic|equation|polynomial/.test(text)) {
      add('math_quadratic', 'Quadratic equation solver')
    }
    if (/derivative|differentia|calculus|tangent|slope/.test(text)) {
      add('math_derivative', 'Derivative & tangent slope')
      add('math_limit', 'Left/right & symbolic limits')
      add('math_continuity', 'Continuity & discontinuities')
    }
    if (/integral|integration/.test(text)) {
      add('math_integral', 'Indefinite & definite integral')
    }
    if (/limit|continuity/.test(text)) {
      add('math_limit', 'Left/right & symbolic limits')
      add('math_continuity', 'Continuity & discontinuities')
    }
    if (/conic|circle|parabola|ellipse|hyperbola/.test(text)) {
      add('math_circle', 'Circle geometry solver')
      add('math_parabola', 'Parabola focus & directrix')
      add('math_ellipse', 'Ellipse eccentricity & foci')
      add('math_hyperbola', 'Hyperbola asymptotes & foci')
    }
    if (/vector|three|3d|plane|line/.test(text)) {
      add('math_vectors', 'Vectors (dot, cross, angle)')
      add('math_plane_distance', 'Point-to-plane distance')
      add('math_3d_plane', '3D plane equation & angle')
      add('math_3d_line_plane', '3D line-plane intersection')
    }
  } else if (subj.includes('chem')) {
    if (/kinetics|rate|half/.test(text)) {
      add('chemistry_half_life', 'Chemical kinetics half-life')
    }
    if (/equation|reaction|stoich|balance|electrochem/.test(text)) {
      add('chemistry_balance', 'Chemical equation balancer')
    }
  } else if (subj.includes('bio')) {
    if (/inherit|mendel|genetic|punnett|variation/.test(text)) {
      add('biology_punnett', 'Mendelian Punnett square')
    }
  }

  return links
}
