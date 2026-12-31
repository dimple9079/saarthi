import { describe, expect, it } from 'vitest'
import { computeCurrent, OhmsLawLab } from './ohmsLawLab'
import { parseCommand } from './intents'

describe("Ohm's Law Virtual Experiment (strict 9-step acceptance)", () => {
  it('completes the exact 9-step voice workflow using real state and I = V / R calculations', () => {
    const lab = new OhmsLawLab()

    // 1 & 2. Student starts experiment -> V=10V, R=5Ω, I=2A.
    expect(parseCommand("Start Ohm's law experiment.")).toEqual({ type: 'lab_start' })
    const s1 = lab.start('en')
    expect(s1).toContain('10 volts')
    expect(s1).toContain('5 ohms')
    expect(s1).toContain('2 amperes')
    expect(lab.getSnapshot()).toMatchObject({ status: 'active', voltage: 10, resistance: 5, current: 2 })

    // 3 & 4. Student changes resistance to 10Ω -> I=1A.
    expect(parseCommand('Set resistance to 10 ohms')).toEqual({ type: 'lab_set_resistance', value: 10 })
    const s3 = lab.setResistance(10, 'en')
    expect(s3).toContain('1 amperes')
    expect(lab.getSnapshot()).toMatchObject({ voltage: 10, resistance: 10, current: 1 })

    // 5 & 6. Student asks what changed -> compares 2A vs 1A and explains why.
    expect(parseCommand('What changed?')).toEqual({ type: 'lab_compare' })
    const s5 = lab.compare('en')
    expect(s5).toContain('2 amperes')
    expect(s5).toContain('1 amperes')
    expect(s5).toContain('inversely proportional')

    // 7 & 8. Student changes voltage to 20V -> I=2A.
    expect(parseCommand('Set voltage to 20 volts')).toEqual({ type: 'lab_set_voltage', value: 20 })
    const s7 = lab.setVoltage(20, 'en')
    expect(s7).toContain('2 amperes')
    expect(lab.getSnapshot()).toMatchObject({ voltage: 20, resistance: 10, current: 2 })

    // 9. Pause and resume preserve full experiment state without losing values.
    const paused = lab.pause('en')
    expect(paused).toContain('20 volts')
    expect(lab.getSnapshot().status).toBe('paused')
    const resumed = lab.resume('en')
    expect(resumed).toContain('20 volts')
    expect(resumed).toContain('10 ohms')
    expect(resumed).toContain('2 amperes')
    expect(lab.getSnapshot()).toMatchObject({ status: 'active', voltage: 20, resistance: 10, current: 2 })
    expect(lab.getSnapshot().observations).toHaveLength(3)
  })

  it('rejects invalid constraints honestly without corrupting state', () => {
    const lab = new OhmsLawLab()
    lab.start('en')
    expect(() => computeCurrent(10, 0)).toThrow(/zero/i)
    expect(lab.setResistance(0, 'en')).toContain('short circuit')
    expect(lab.setVoltage(-5, 'en')).toContain('between 0 and 100')
    expect(lab.getSnapshot()).toMatchObject({ voltage: 10, resistance: 5, current: 2 })
  })

  it('supports natural multilingual commands and scaling', () => {
    expect(parseCommand('Voltage 12 volts kar do.')).toEqual({ type: 'lab_set_voltage', value: 12 })
    expect(parseCommand('Resistance double karo.')).toEqual({ type: 'lab_scale_resistance', factor: 2 })
    expect(parseCommand('Ab current kitna hai?')).toEqual({ type: 'lab_current' })
    expect(parseCommand('Pehle aur ab ke result compare karo.')).toEqual({ type: 'lab_compare' })
    expect(parseCommand('Explain why current decreased.')).toEqual({ type: 'lab_explain_why' })
    expect(parseCommand('Experiment repeat karo.')).toEqual({ type: 'lab_repeat' })

    const lab = new OhmsLawLab()
    lab.start('hinglish')
    expect(lab.setVoltage(12, 'hinglish')).toContain('2.4 amps')
    expect(lab.scaleResistance(2, 'hinglish')).toContain('1.2 amps')
    expect(lab.describeComponents('en')).toContain('Ammeter')
    expect(lab.startQuiz('en')).toContain('2.4 amperes')
  })

  it('persists and restores experiment state safely across refresh and rejects tampered physics values', () => {
    localStorage.clear()
    const key = 'saarthi:ohms-lab:42:7'
    const lab1 = new OhmsLawLab(key)
    lab1.start('en')
    lab1.setResistance(10, 'en')
    lab1.setVoltage(20, 'en')

    // Reopen on a brand new instance simulating page reload.
    const lab2 = new OhmsLawLab(key)
    expect(lab2.getSnapshot()).toMatchObject({ status: 'active', voltage: 20, resistance: 10, current: 2 })
    expect(lab2.getSnapshot().observations).toHaveLength(3)

    // Tampered current value in storage is recomputed deterministically from V / R.
    localStorage.setItem(key, JSON.stringify({ status: 'paused', voltage: 20, resistance: 5, current: 999, observations: [] }))
    const lab3 = new OhmsLawLab(key)
    expect(lab3.getSnapshot()).toMatchObject({ status: 'paused', voltage: 20, resistance: 5, current: 4 })

    // Corrupted JSON falls back cleanly without throwing.
    localStorage.setItem(key, '{bad json')
    const lab4 = new OhmsLawLab(key)
    expect(lab4.getSnapshot()).toMatchObject({ status: 'idle', voltage: 10, resistance: 5, current: 2 })
  })

  it('localizes ALL experiment responses in Marathi without English fallbacks', () => {
    const lab = new OhmsLawLab()
    expect(lab.start('mr')).toContain('ओमचा नियम')
    expect(lab.describeComponents('mr')).toContain('अमीटर')
    expect(lab.setResistance(10, 'mr')).toContain('रोध 10 ओम')
    expect(lab.setVoltage(20, 'mr')).toContain('व्होल्टेज 20 व्होल्ट')
    expect(lab.currentStatus('mr')).toContain('विद्युतधारा 2 अँपिअर')
    expect(lab.compare('mr')).toContain('तुलना:')
    expect(lab.explainWhy('mr')).toContain('समप्रमाणात')
    expect(lab.setResistance(0, 'mr')).toContain('शॉर्ट सर्किट')
    expect(lab.setVoltage(-2, 'mr')).toContain('अवैध व्होल्टेज')
    expect(lab.pause('mr')).toContain('प्रयोग थांबवला')
    expect(lab.resume('mr')).toContain('प्रयोग पुन्हा सुरू')
    expect(lab.startQuiz('mr')).toContain('लहान चाचणी')
  })
})
