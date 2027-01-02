import { describe, expect, it } from 'vitest'
import { parseCommand } from './intents'

describe('physics lab voice parameter intents', () => {
  it('parses EN/Hinglish Ohm law, FBD, and Kinematics parameter commands', () => {
    expect(parseCommand('double resistance')).toEqual({ type: 'lab_scale_resistance', factor: 2 })
    expect(parseCommand('resistance double karo')).toEqual({ type: 'lab_scale_resistance', factor: 2 })
    expect(parseCommand('halve resistance')).toEqual({ type: 'lab_scale_resistance', factor: 0.5 })
    expect(parseCommand('set angle to 45')).toEqual({ type: 'lab_set_angle', value: 45 })
    expect(parseCommand('angle 30 karo')).toEqual({ type: 'lab_set_angle', value: 30 })
    expect(parseCommand('increase angle')).toEqual({ type: 'lab_change_angle', direction: 'up' })
    expect(parseCommand('decrease angle')).toEqual({ type: 'lab_change_angle', direction: 'down' })
    expect(parseCommand('set gravity to moon')).toEqual({ type: 'lab_set_gravity', planet: 'moon' })
    expect(parseCommand('set gravity to earth')).toEqual({ type: 'lab_set_gravity', planet: 'earth' })
    expect(parseCommand('set acceleration to 5')).toEqual({ type: 'lab_set_acceleration', value: 5 })
    expect(parseCommand('double acceleration')).toEqual({ type: 'lab_double_acceleration' })
    expect(parseCommand('set initial velocity to 10')).toEqual({ type: 'lab_set_initial_velocity', value: 10 })
    expect(parseCommand('open subscribe')).toEqual({ type: 'open_scribe_checker' })
    expect(parseCommand('open script')).toEqual({ type: 'open_scribe_checker' })
    expect(parseCommand('step checker')).toEqual({ type: 'open_scribe_checker' })
    expect(parseCommand('read question')).toEqual({ type: 'repeat' })
    expect(parseCommand('sawal padho')).toEqual({ type: 'repeat' })
  })
})
