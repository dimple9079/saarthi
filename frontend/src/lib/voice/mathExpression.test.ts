import { describe, expect, it } from 'vitest'
import { MathExpressionNavigator, parseMathExpression, speakMathNode, type EquationBlock } from './mathExpression'
import { parseCommand } from './intents'

const eq = (label: string, notation: string, spoken = notation, variables: EquationBlock['variables'] = []): EquationBlock => ({
  type: 'equation',
  label,
  notation,
  spoken,
  variables,
})

describe('Math expression parser and navigator', () => {
  it('parses simple equations and real SAARTHI Unicode equations', () => {
    const res = parseMathExpression('V = IR')
    expect(res.supported).toBe(true)
    if (res.supported) expect(speakMathNode(res.tree)).toBe('V equals I R')

    const explicitMul = parseMathExpression('V = I × R')
    expect(explicitMul.supported).toBe(true)
    if (explicitMul.supported) expect(speakMathNode(explicitMul.tree)).toBe('V equals I times R')

    const arr = parseMathExpression('k = A e^(−Ea/RT)')
    expect(arr.supported).toBe(true)
    if (arr.supported) expect(speakMathNode(arr.tree)).toContain('negative')

    const cur = parseMathExpression('I = ΔQ / Δt')
    expect(cur.supported).toBe(true)
    if (cur.supported) expect(speakMathNode(cur.tree)).toContain('fraction')
  })

  it('distinguishes multiplication signs from variable x and unary negative from subtraction', () => {
    const res = parseMathExpression('y = -3 × x - 5')
    expect(res.supported).toBe(true)
    if (res.supported) {
      const s = speakMathNode(res.tree)
      expect(s).toContain('negative 3 times x minus 5')
    }
  })

  it('supports nested fractions, powers, subscripts, roots, nested brackets, scientific and summation notation', () => {
    expect(parseMathExpression('((a + b) / (c - d)) / e').supported).toBe(true)
    expect(parseMathExpression('x² + y³').supported).toBe(true)
    expect(parseMathExpression('R₁ + R₂').supported).toBe(true)
    expect(parseMathExpression('√(x + 1) + ∛y').supported).toBe(true)
    expect(parseMathExpression('nthroot(4, 16)').supported).toBe(true)
    expect(parseMathExpression('[(a + b) × {c - d}]').supported).toBe(true)
    expect(parseMathExpression('x ≤ 5').supported).toBe(true)

    const sci = parseMathExpression('3 × 10^8')
    expect(sci.supported).toBe(true)
    if (sci.supported) expect(sci.tree.kind).toBe('scientific')

    const sum = parseMathExpression('∑(i=1) xᵢ')
    expect(sum.supported).toBe(true)
    if (sum.supported) expect(sum.tree.kind).toBe('summation')
  })

  it('rejects unsupported, unbalanced, ambiguous, and ellipsis notation honestly', () => {
    expect(parseMathExpression('Rₛ = R₁ + R₂ + ...').supported).toBe(false)
    expect(parseMathExpression('(a + b').supported).toBe(false)
    expect(parseMathExpression('a = b = c').supported).toBe(false)
    expect(parseMathExpression('()').supported).toBe(false)
    expect(parseMathExpression('a @ b').supported).toBe(false)
    expect(parseMathExpression('').supported).toBe(false)
  })

  it('navigates inside, next, previous, exit, boundaries, snapshot/restore, and variable explanation', () => {
    const nav = new MathExpressionNavigator(
      eq('Current', 'I = ΔQ / Δt', 'I equals delta Q over delta t', [
        { symbol: 'I', spoken: 'I', meaning: 'electric current', unit: 'ampere (A)' },
      ]),
    )
    expect(nav.readWhole()).toContain('Current')
    expect(nav.goBack()).toContain('Already at the whole expression')
    expect(nav.enterInside()).toContain('left side')
    expect(nav.explainCurrent()).toContain('electric current')
    expect(nav.previous()).toContain('Already at the first component')
    expect(nav.next()).toContain('right side')
    expect(nav.next()).toContain('Already at the last component')
    expect(nav.enterByRole('numerator')).toContain('numerator')
    expect(nav.whereAmI()).toContain('numerator, inside right side')
    const snap = nav.snapshot()
    expect(nav.reset()).toContain('Returned to the beginning')
    nav.restore(snap)
    expect(nav.whereAmI()).toContain('numerator')
    expect(nav.goBack()).toContain('right side')
  })

  it('asks for clarification when multiple fractions or powers exist', () => {
    const nav = new MathExpressionNavigator(eq('Parallel', '1/Rₚ = 1/R₁ + 1/R₂'))
    const reply = nav.enterByRole('numerator')
    expect(reply).toContain('3 numerator parts')
    expect(reply).toContain('Options:')
  })

  it('parses math commands without colliding with graph or general voice commands', () => {
    expect(parseCommand('Read the whole expression')).toEqual({ type: 'math_read_all' })
    expect(parseCommand('Enter numerator')).toEqual({ type: 'math_enter_role', role: 'numerator' })
    expect(parseCommand('Enter denominator')).toEqual({ type: 'math_enter_role', role: 'denominator' })
    expect(parseCommand('Enter exponent')).toEqual({ type: 'math_enter_role', role: 'exponent' })
    expect(parseCommand('Enter subscript')).toEqual({ type: 'math_enter_role', role: 'subscript' })
    expect(parseCommand('Enter root')).toEqual({ type: 'math_enter_role', role: 'root' })
    expect(parseCommand('Next component')).toEqual({ type: 'math_next' })
    expect(parseCommand('Previous component')).toEqual({ type: 'math_previous' })
    expect(parseCommand('Go inside')).toEqual({ type: 'math_enter_inside' })
    expect(parseCommand('Go out')).toEqual({ type: 'math_go_out' })
    expect(parseCommand('Explain current component')).toEqual({ type: 'math_explain_current' })
    expect(parseCommand('Where am I?')).toEqual({ type: 'math_where_am_i' })
    expect(parseCommand('Start from beginning')).toEqual({ type: 'math_reset' })

    // Existing graph and general commands remain intact.
    expect(parseCommand('Explain this graph')).toEqual({ type: 'explain_graph' })
    expect(parseCommand('Read the next point')).toEqual({ type: 'graph_next_point' })
    expect(parseCommand('Go back')).toEqual({ type: 'go_back' })
  })
})
