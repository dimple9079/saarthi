import { describe, expect, it } from 'vitest'
import { parseCommand } from './intents'

describe('STEM Lab voice intents', () => {
  it('opens the STEM Lab and maps natural requests to deterministic solvers', () => {
    expect(parseCommand('open stem lab')).toEqual({ type: 'open_stem' })
    expect(parseCommand('solve this quadratic equation')).toEqual({ type: 'open_stem', problemType: 'math_quadratic' })
    expect(parseCommand('balance this chemical reaction')).toEqual({ type: 'open_stem', problemType: 'chemistry_balance' })
    expect(parseCommand('calculate the half life')).toEqual({ type: 'open_stem', problemType: 'chemistry_half_life' })
    expect(parseCommand('explain this punnett square')).toEqual({ type: 'open_stem', problemType: 'biology_punnett' })
    expect(parseCommand('newton second law')).toEqual({ type: 'open_stem', problemType: 'physics_force' })
  })
})
