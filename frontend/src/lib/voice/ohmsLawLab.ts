/**
 * Deterministic Voice-First Ohm's Law Virtual Experiment Engine for SAARTHI.
 *
 * Physics model: I = V / R (steady-state DC ohmic resistor).
 * - All currents, changes, and comparisons are computed from actual state (never hardcoded replies).
 * - Invalid constraints (R <= 0, negative voltage, out-of-range values) are rejected honestly.
 * - Pause/resume preserves full experiment state (V, R, I, previous reading, observation log).
 * - Persists state per authenticated user + topic in localStorage (matching lessonPositionBackup pattern)
 *   and re-validates/recomputes current on restore so tampered storage cannot inject invalid physics.
 * - Full localization for en, hi, hinglish, and mr.
 */
import type { VoiceLang } from './messages'

export interface LabObservation {
  step: number
  voltage: number
  resistance: number
  current: number
  note: string
}

export interface LabSnapshot {
  status: 'idle' | 'active' | 'paused'
  voltage: number
  resistance: number
  current: number
  observations: LabObservation[]
  lastMessage: string
  quizIndex: number | null
}

const MAX_VOLTAGE = 100
const MAX_RESISTANCE = 10_000
const EPS = 1e-9

export function labStorageKey(userId: number | string | undefined, topicId: number | string): string {
  return `saarthi:ohms-lab:${userId ?? 'anon'}:${topicId}`
}

export function roundNum(n: number): number {
  const r = Math.round(n * 1000) / 1000
  return Math.abs(r) < EPS ? 0 : r
}

export function computeCurrent(voltage: number, resistance: number, lang: VoiceLang = 'en'): number {
  if (!Number.isFinite(voltage) || !Number.isFinite(resistance)) {
    throw new Error(
      lang === 'mr' ? 'व्होल्टेज आणि रोध वैध संख्या असणे आवश्यक आहे.'
        : lang === 'hi' ? 'वोल्टेज और प्रतिरोध मान्य संख्याएँ होनी चाहिए।'
          : lang === 'hinglish' ? 'Voltage aur resistance valid numbers hone chahiye.'
            : 'Voltage and resistance must be valid numbers.',
    )
  }
  if (voltage < 0 || voltage > MAX_VOLTAGE) {
    throw new Error(
      lang === 'mr' ? `या डीसी प्रयोगासाठी व्होल्टेज 0 ते ${MAX_VOLTAGE} व्होल्ट दरम्यान असावे.`
        : lang === 'hi' ? `इस डीसी प्रयोग के लिए वोल्टेज 0 से ${MAX_VOLTAGE} वोल्ट के बीच होना चाहिए।`
          : lang === 'hinglish' ? `Is DC experiment ke liye voltage 0 se ${MAX_VOLTAGE} volts ke beech hona chahiye.`
            : `Voltage must be between 0 and ${MAX_VOLTAGE} volts for this DC experiment.`,
    )
  }
  if (resistance <= 0) {
    throw new Error(
      lang === 'mr' ? 'रोध शून्य ओमपेक्षा जास्त असावा. शून्य रोधामुळे शॉर्ट सर्किट होतो आणि विद्युतधारा I = V / R अपरिभाषित होते.'
        : lang === 'hi' ? 'प्रतिरोध शून्य ओम से अधिक होना चाहिए। शून्य प्रतिरोध से शॉर्ट सर्किट होता है और धारा I = V / R अपरिभाषित होती है।'
          : lang === 'hinglish' ? 'Resistance zero ohms se zyada hona chahiye. Zero resistance se short circuit hota hai aur current I = V / R undefined hota hai.'
            : 'Resistance must be greater than zero ohms. Zero resistance would cause a short circuit where current I equals V divided by R is undefined.',
    )
  }
  if (resistance > MAX_RESISTANCE) {
    throw new Error(
      lang === 'mr' ? `रोध जास्तीत जास्त ${MAX_RESISTANCE} ओम असावा.`
        : lang === 'hi' ? `प्रतिरोध अधिकतम ${MAX_RESISTANCE} ओम होना चाहिए।`
          : lang === 'hinglish' ? `Resistance zyada se zyada ${MAX_RESISTANCE} ohms hona chahiye.`
            : `Resistance must be at most ${MAX_RESISTANCE} ohms.`,
    )
  }
  return roundNum(voltage / resistance)
}

export class OhmsLawLab {
  private status: 'idle' | 'active' | 'paused' = 'idle'
  private voltage = 10
  private resistance = 5
  private current = 2
  private observations: LabObservation[] = []
  private lastMessage = ''
  private quizIndex: number | null = null
  private persistenceKey: string | null = null
  private listeners = new Set<(snap: LabSnapshot) => void>()

  constructor(storageKey?: string) {
    if (storageKey) {
      this.persistenceKey = storageKey
      this.restoreFromStorage(storageKey)
    }
  }

  attachStorage(storageKey: string) {
    if (this.persistenceKey === storageKey) return
    this.persistenceKey = storageKey
    // Reset in-memory state before restoring so switching topics never leaks another topic's experiment.
    this.status = 'idle'
    this.voltage = 10
    this.resistance = 5
    this.current = 2
    this.observations = []
    this.lastMessage = ''
    this.quizIndex = null
    this.restoreFromStorage(storageKey)
    this.emit()
  }

  private persist() {
    if (!this.persistenceKey) return
    try {
      localStorage.setItem(this.persistenceKey, JSON.stringify(this.getSnapshot()))
    } catch {
      /* Storage unavailable (private browsing / quota). */
    }
  }

  private restoreFromStorage(key: string) {
    try {
      const raw = localStorage.getItem(key)
      if (!raw) return
      const parsed = JSON.parse(raw) as Partial<LabSnapshot>
      if (typeof parsed.voltage !== 'number' || typeof parsed.resistance !== 'number') return
      const recomputedI = computeCurrent(parsed.voltage, parsed.resistance)
      this.voltage = roundNum(parsed.voltage)
      this.resistance = roundNum(parsed.resistance)
      this.current = recomputedI
      this.status = parsed.status === 'active' || parsed.status === 'paused' ? parsed.status : 'idle'
      this.observations = Array.isArray(parsed.observations)
        ? parsed.observations
          .filter((o): o is LabObservation =>
            Boolean(o) && typeof o.step === 'number' && typeof o.voltage === 'number' && typeof o.resistance === 'number',
          )
          .slice(-25)
          .map((o) => {
            try {
              return {
                step: o.step,
                voltage: roundNum(o.voltage),
                resistance: roundNum(o.resistance),
                current: computeCurrent(o.voltage, o.resistance),
                note: typeof o.note === 'string' ? o.note.slice(0, 120) : '',
              }
            } catch {
              return null
            }
          })
          .filter((o): o is LabObservation => o !== null)
        : []
      this.lastMessage = typeof parsed.lastMessage === 'string' ? parsed.lastMessage.slice(0, 500) : ''
      this.quizIndex = typeof parsed.quizIndex === 'number' ? parsed.quizIndex : null
    } catch {
      /* Corrupted or invalid stored state is ignored safely; defaults remain intact. */
    }
  }

  clearStorage() {
    if (!this.persistenceKey) return
    try {
      localStorage.removeItem(this.persistenceKey)
    } catch {
      /* Ignore storage failure. */
    }
  }

  subscribe(fn: (snap: LabSnapshot) => void): () => void {
    this.listeners.add(fn)
    return () => { this.listeners.delete(fn) }
  }

  private emit() {
    const snap = this.getSnapshot()
    this.listeners.forEach((fn) => fn(snap))
  }

  getSnapshot(): LabSnapshot {
    return {
      status: this.status,
      voltage: this.voltage,
      resistance: this.resistance,
      current: this.current,
      observations: [...this.observations],
      lastMessage: this.lastMessage,
      quizIndex: this.quizIndex,
    }
  }

  private record(note: string) {
    this.observations.push({
      step: this.observations.length + 1,
      voltage: this.voltage,
      resistance: this.resistance,
      current: this.current,
      note,
    })
  }

  private reply(msg: string): string {
    this.lastMessage = msg
    this.persist()
    this.emit()
    return msg
  }

  start(lang: VoiceLang = 'en'): string {
    this.voltage = 10
    this.resistance = 5
    this.current = computeCurrent(this.voltage, this.resistance, lang)
    this.observations = []
    this.quizIndex = null
    this.status = 'active'
    this.record('Initial setup')
    if (lang === 'hi') {
      return this.reply(
        `ओम का नियम प्रयोग शुरू हुआ। प्रारंभिक मान: वोल्टेज ${this.voltage} वोल्ट, प्रतिरोध ${this.resistance} ओम। सूत्र I = V / R के अनुसार धारा ${this.current} एम्पियर है। आप वोल्टेज या प्रतिरोध बदल सकते हैं, जैसे "resistance 10 ohms" या "voltage 20 volts"।`,
      )
    }
    if (lang === 'mr') {
      return this.reply(
        `ओमचा नियम प्रयोग सुरू झाला. सुरुवातीची मूल्ये: व्होल्टेज ${this.voltage} व्होल्ट, रोध ${this.resistance} ओम. सूत्र I = V / R नुसार विद्युतधारा ${this.current} अँपिअर आहे. तुम्ही व्होल्टेज किंवा रोध बदलू शकता, जसे "resistance 10 ohms" किंवा "voltage 20 volts".`,
      )
    }
    if (lang === 'hinglish') {
      return this.reply(
        `Ohm's law experiment shuru hua. Initial values: voltage ${this.voltage} volts, resistance ${this.resistance} ohms. Formula I = V / R se current ${this.current} amps hai. Aap voltage ya resistance change kar sakte hain, ya compare karne ko bol sakte hain.`,
      )
    }
    return this.reply(
      `Ohm's Law experiment started. Initial setup: voltage is ${this.voltage} volts and resistance is ${this.resistance} ohms. Using I equals V divided by R, the current is ${this.current} amperes. Say set resistance to 10 ohms, set voltage to 20 volts, explain components, or what changed.`,
    )
  }

  reset(lang: VoiceLang = 'en'): string {
    return this.start(lang)
  }

  pause(lang: VoiceLang = 'en'): string {
    if (this.status !== 'active') {
      return this.reply(
        lang === 'mr' ? 'प्रयोग सध्या सुरू नाही.'
          : lang === 'hi' ? 'प्रयोग अभी सक्रिय नहीं है।'
            : lang === 'hinglish' ? 'Experiment abhi active nahi hai.'
              : 'The experiment is not currently running.',
      )
    }
    this.status = 'paused'
    if (lang === 'hi') {
      return this.reply(`प्रयोग रोका गया। मान सुरक्षित हैं: वोल्टेज ${this.voltage} वोल्ट, प्रतिरोध ${this.resistance} ओम, धारा ${this.current} एम्पियर। जारी रखने के लिए resume बोलें।`)
    }
    if (lang === 'mr') {
      return this.reply(`प्रयोग थांबवला आहे. मूल्ये जतन केली आहेत: व्होल्टेज ${this.voltage} व्होल्ट, रोध ${this.resistance} ओम, विद्युतधारा ${this.current} अँपिअर. पुढे चालू ठेवण्यासाठी resume म्हणा.`)
    }
    if (lang === 'hinglish') {
      return this.reply(`Experiment pause kiya. Values saved hain: voltage ${this.voltage} V, resistance ${this.resistance} ohms, current ${this.current} A. Continue ke liye resume boliye.`)
    }
    return this.reply(`Experiment paused. State preserved: voltage ${this.voltage} volts, resistance ${this.resistance} ohms, current ${this.current} amperes. Say resume to continue.`)
  }

  resume(lang: VoiceLang = 'en'): string {
    if (this.status === 'idle') return this.start(lang)
    this.status = 'active'
    if (lang === 'hi') {
      return this.reply(`प्रयोग फिर से शुरू हुआ। वर्तमान मान: वोल्टेज ${this.voltage} वोल्ट, प्रतिरोध ${this.resistance} ओम, धारा ${this.current} एम्पियर।`)
    }
    if (lang === 'mr') {
      return this.reply(`प्रयोग पुन्हा सुरू झाला. सध्याची मूल्ये: व्होल्टेज ${this.voltage} व्होल्ट, रोध ${this.resistance} ओम, विद्युतधारा ${this.current} अँपिअर.`)
    }
    if (lang === 'hinglish') {
      return this.reply(`Experiment wahin se resume hua. Current state: voltage ${this.voltage} V, resistance ${this.resistance} ohms, current ${this.current} A.`)
    }
    return this.reply(`Experiment resumed with preserved state: voltage ${this.voltage} volts, resistance ${this.resistance} ohms, current ${this.current} amperes.`)
  }

  describeComponents(lang: VoiceLang = 'en'): string {
    if (lang === 'hi') {
      return this.reply(
        'इस परिपथ के मुख्य भाग हैं: 1. डीसी वोल्टेज स्रोत (बैटरी), जो विभवांतर प्रदान करता है। 2. परिवर्ती प्रतिरोधक, जो धारा के प्रवाह को नियंत्रित करता है। 3. अमीटर, जो श्रेणीक्रम में जुड़कर धारा मापता है। 4. वोल्टमीटर, जो समांतर क्रम में जुड़कर वोल्टेज मापता है। 5. जोड़ने वाले तार और स्विच।',
      )
    }
    if (lang === 'mr') {
      return this.reply(
        'या परिपथाचे मुख्य घटक आहेत: 1. डीसी व्होल्टेज स्रोत (बॅटरी), जो विभवांतर देतो. 2. परिवर्ती रोधक, जो विद्युतधारेचा प्रवाह नियंत्रित करतो. 3. अमीटर, जो श्रेणी जोडणीत राहून विद्युतधारा मोजतो. 4. व्होल्टमीटर, जो समांतर जोडणीत राहून व्होल्टेज मोजतो. 5. जोडणी तारा आणि स्विच.',
      )
    }
    if (lang === 'hinglish') {
      return this.reply(
        'Is circuit ke components hain: 1. Battery ya DC source, jo voltage deta hai. 2. Variable resistor, jo current control karta hai. 3. Ammeter, series mein laga kar current naapta hai. 4. Voltmeter, parallel mein laga kar voltage naapta hai. 5. Connecting wires aur switch.',
      )
    }
    return this.reply(
      'This circuit has five parts: 1. DC voltage source (battery) supplying potential difference. 2. Variable resistor controlling how strongly the circuit opposes current. 3. Ammeter connected in series to measure current in amperes. 4. Voltmeter connected in parallel across the resistor to measure voltage in volts. 5. Connecting wires and a switch to open or close the loop.',
    )
  }

  private ensureActive() {
    if (this.status === 'idle') {
      this.status = 'active'
      this.observations = [{ step: 1, voltage: this.voltage, resistance: this.resistance, current: this.current, note: 'Initial setup' }]
    } else if (this.status === 'paused') {
      this.status = 'active'
    }
  }

  setVoltage(nextV: number, lang: VoiceLang = 'en'): string {
    this.ensureActive()
    let nextI: number
    try {
      nextI = computeCurrent(nextV, this.resistance, lang)
    } catch (e) {
      const detail = e instanceof Error ? e.message : ''
      const prefix = lang === 'mr' ? 'अवैध व्होल्टेज.' : lang === 'hi' ? 'अमान्य वोल्टेज।' : lang === 'hinglish' ? 'Invalid voltage.' : 'Invalid voltage.'
      return this.reply(`${prefix} ${detail}`.trim())
    }
    const prevI = this.current
    const prevV = this.voltage
    this.voltage = roundNum(nextV)
    this.current = nextI
    this.record(`Voltage changed from ${prevV}V to ${this.voltage}V`)
    if (lang === 'hi') {
      return this.reply(
        `वोल्टेज ${this.voltage} वोल्ट कर दिया गया। प्रतिरोध ${this.resistance} ओम है। नई धारा I = ${this.voltage} / ${this.resistance} = ${this.current} एम्पियर है (पहले ${prevI} एम्पियर थी)।`,
      )
    }
    if (lang === 'mr') {
      return this.reply(
        `व्होल्टेज ${this.voltage} व्होल्ट केले आहे. रोध ${this.resistance} ओम आहे. नवीन विद्युतधारा I = ${this.voltage} / ${this.resistance} = ${this.current} अँपिअर आहे (पूर्वी ${prevI} अँपिअर होती).`,
      )
    }
    if (lang === 'hinglish') {
      return this.reply(
        `Voltage ${this.voltage} volts kar diya. Resistance ${this.resistance} ohms hai. Naya current I = ${this.voltage} / ${this.resistance} = ${this.current} amps hai (pehle ${prevI} A tha).`,
      )
    }
    return this.reply(
      `Voltage set to ${this.voltage} volts with resistance at ${this.resistance} ohms. Current recalculated using I equals ${this.voltage} divided by ${this.resistance}: ${this.current} amperes (previously ${prevI} amperes).`,
    )
  }

  scaleVoltage(factor: number, lang: VoiceLang = 'en'): string {
    return this.setVoltage(this.voltage * factor, lang)
  }

  setResistance(nextR: number, lang: VoiceLang = 'en'): string {
    this.ensureActive()
    let nextI: number
    try {
      nextI = computeCurrent(this.voltage, nextR, lang)
    } catch (e) {
      const detail = e instanceof Error ? e.message : ''
      const prefix = lang === 'mr' ? 'अवैध रोध.' : lang === 'hi' ? 'अमान्य प्रतिरोध।' : lang === 'hinglish' ? 'Invalid resistance.' : 'Invalid resistance.'
      return this.reply(`${prefix} ${detail}`.trim())
    }
    const prevI = this.current
    const prevR = this.resistance
    this.resistance = roundNum(nextR)
    this.current = nextI
    this.record(`Resistance changed from ${prevR}Ω to ${this.resistance}Ω`)
    if (lang === 'hi') {
      return this.reply(
        `प्रतिरोध ${this.resistance} ओम कर दिया गया। वोल्टेज ${this.voltage} वोल्ट है। नई धारा I = ${this.voltage} / ${this.resistance} = ${this.current} एम्पियर है (पहले ${prevI} एम्पियर थी)।`,
      )
    }
    if (lang === 'mr') {
      return this.reply(
        `रोध ${this.resistance} ओम केला आहे. व्होल्टेज ${this.voltage} व्होल्ट आहे. नवीन विद्युतधारा I = ${this.voltage} / ${this.resistance} = ${this.current} अँपिअर आहे (पूर्वी ${prevI} अँपिअर होती).`,
      )
    }
    if (lang === 'hinglish') {
      return this.reply(
        `Resistance ${this.resistance} ohms kar diya. Voltage ${this.voltage} volts hai. Naya current I = ${this.voltage} / ${this.resistance} = ${this.current} amps hai (pehle ${prevI} A tha).`,
      )
    }
    return this.reply(
      `Resistance set to ${this.resistance} ohms with voltage at ${this.voltage} volts. Current recalculated using I equals ${this.voltage} divided by ${this.resistance}: ${this.current} amperes (previously ${prevI} amperes).`,
    )
  }

  scaleResistance(factor: number, lang: VoiceLang = 'en'): string {
    return this.setResistance(this.resistance * factor, lang)
  }

  currentStatus(lang: VoiceLang = 'en'): string {
    this.ensureActive()
    if (lang === 'hi') {
      return this.reply(`वर्तमान में वोल्टेज ${this.voltage} वोल्ट, प्रतिरोध ${this.resistance} ओम, और धारा ${this.current} एम्पियर है।`)
    }
    if (lang === 'mr') {
      return this.reply(`सध्या व्होल्टेज ${this.voltage} व्होल्ट, रोध ${this.resistance} ओम, आणि विद्युतधारा ${this.current} अँपिअर आहे.`)
    }
    if (lang === 'hinglish') {
      return this.reply(`Abhi voltage ${this.voltage} volts, resistance ${this.resistance} ohms, aur current ${this.current} amps hai.`)
    }
    return this.reply(`Current reading: voltage is ${this.voltage} volts, resistance is ${this.resistance} ohms, and current is ${this.current} amperes.`)
  }

  compare(lang: VoiceLang = 'en'): string {
    if (this.observations.length < 2) {
      if (lang === 'mr') {
        return this.reply(`अजून फक्त एकच निरीक्षण आहे: व्होल्टेज ${this.voltage} व्होल्ट, रोध ${this.resistance} ओम, विद्युतधारा ${this.current} अँपिअर. तुलना करण्यासाठी आधी व्होल्टेज किंवा रोध बदला.`)
      }
      if (lang === 'hi') {
        return this.reply(`अभी केवल एक अवलोकन है: वोल्टेज ${this.voltage} वोल्ट, प्रतिरोध ${this.resistance} ओम, धारा ${this.current} एम्पियर। तुलना के लिए पहले वोल्टेज या प्रतिरोध बदलें।`)
      }
      return this.reply(
        lang === 'hinglish'
          ? `Abhi sirf ek reading hai: voltage ${this.voltage} V, resistance ${this.resistance} ohms, current ${this.current} A. Pehle voltage ya resistance badlo, phir compare karo.`
          : `There is only one observation so far (voltage ${this.voltage} volts, resistance ${this.resistance} ohms, current ${this.current} amperes). Change voltage or resistance first to compare.`,
      )
    }
    const prev = this.observations[this.observations.length - 2]
    const cur = this.observations[this.observations.length - 1]
    const di = roundNum(cur.current - prev.current)
    const reason = this.buildWhyReason(prev, cur, lang)

    if (lang === 'hi') {
      return this.reply(
        `तुलना: पहले वोल्टेज ${prev.voltage} वोल्ट, प्रतिरोध ${prev.resistance} ओम पर धारा ${prev.current} एम्पियर थी। अब वोल्टेज ${cur.voltage} वोल्ट, प्रतिरोध ${cur.resistance} ओम पर धारा ${cur.current} एम्पियर है (परिवर्तन ${di} एम्पियर)। ${reason}`,
      )
    }
    if (lang === 'mr') {
      return this.reply(
        `तुलना: पूर्वी व्होल्टेज ${prev.voltage} व्होल्ट आणि रोध ${prev.resistance} ओम असताना विद्युतधारा ${prev.current} अँपिअर होती. आता व्होल्टेज ${cur.voltage} व्होल्ट आणि रोध ${cur.resistance} ओम असताना विद्युतधारा ${cur.current} अँपिअर आहे (बदल ${di} अँपिअर). ${reason}`,
      )
    }
    if (lang === 'hinglish') {
      return this.reply(
        `Comparison: pehle voltage ${prev.voltage} V, resistance ${prev.resistance} ohms par current ${prev.current} A tha. Ab voltage ${cur.voltage} V, resistance ${cur.resistance} ohms par current ${cur.current} A hai (change ${di} A). ${reason}`,
      )
    }
    return this.reply(
      `Comparison: previously, with voltage ${prev.voltage} volts and resistance ${prev.resistance} ohms, current was ${prev.current} amperes. Now, with voltage ${cur.voltage} volts and resistance ${cur.resistance} ohms, current is ${cur.current} amperes (a change of ${di} amperes). ${reason}`,
    )
  }

  explainWhy(lang: VoiceLang = 'en'): string {
    if (this.observations.length < 2) {
      if (lang === 'mr') {
        return this.reply('ओमच्या नियमानुसार I = V / R. विद्युतधारा व्होल्टेजशी समप्रमाणात आणि रोधाशी व्यस्त प्रमाणात असते.')
      }
      if (lang === 'hi') {
        return this.reply('ओम के नियम के अनुसार I = V / R। धारा वोल्टेज के समानुपाती और प्रतिरोध के व्युत्क्रमानुपाती होती है।')
      }
      return this.reply(
        'By Ohm\'s Law, I equals V divided by R. Current is directly proportional to voltage and inversely proportional to resistance.',
      )
    }
    const prev = this.observations[this.observations.length - 2]
    const cur = this.observations[this.observations.length - 1]
    return this.reply(this.buildWhyReason(prev, cur, lang))
  }

  private buildWhyReason(prev: LabObservation, cur: LabObservation, lang: VoiceLang): string {
    const rChanged = Math.abs(cur.resistance - prev.resistance) > EPS
    const vChanged = Math.abs(cur.voltage - prev.voltage) > EPS
    if (rChanged && !vChanged) {
      const dir = cur.resistance > prev.resistance ? 'increased' : 'decreased'
      const curDir = cur.current < prev.current ? 'decreased' : 'increased'
      if (lang === 'mr') {
        return `व्होल्टेज स्थिर ठेवून रोध ${prev.resistance} वरून ${cur.resistance} ओम केला; विद्युतधारा रोधाशी व्यस्त प्रमाणात असल्याने ती ${prev.current} वरून ${cur.current} अँपिअर झाली.`
      }
      if (lang === 'hinglish') {
        return `Kyunki voltage constant rakhte hue resistance ${prev.resistance} se ${cur.resistance} ohms hua, current inversely proportional hone ke kaaran ${prev.current} A se ${cur.current} A ho gaya.`
      }
      if (lang === 'hi') {
        return `क्योंकि वोल्टेज स्थिर रखकर प्रतिरोध ${prev.resistance} से ${cur.resistance} ओम किया गया, और धारा प्रतिरोध के व्युत्क्रमानुपाती होती है, इसलिए धारा ${prev.current} से ${cur.current} एम्पियर हो गई।`
      }
      return `Because voltage stayed constant while resistance ${dir} from ${prev.resistance} to ${cur.resistance} ohms, current ${curDir} from ${prev.current} to ${cur.current} amperes (current is inversely proportional to resistance).`
    }
    if (vChanged && !rChanged) {
      const dir = cur.voltage > prev.voltage ? 'increased' : 'decreased'
      const curDir = cur.current > prev.current ? 'increased' : 'decreased'
      if (lang === 'mr') {
        return `रोध स्थिर ठेवून व्होल्टेज ${prev.voltage} वरून ${cur.voltage} व्होल्ट केले; विद्युतधारा व्होल्टेजशी समप्रमाणात असल्याने ती ${prev.current} वरून ${cur.current} अँपिअर झाली.`
      }
      if (lang === 'hi') {
        return `क्योंकि प्रतिरोध स्थिर रखकर वोल्टेज ${prev.voltage} से ${cur.voltage} वोल्ट किया गया, और धारा वोल्टेज के समानुपाती होती है, इसलिए धारा ${prev.current} से ${cur.current} एम्पियर हो गई।`
      }
      if (lang === 'hinglish') {
        return `Kyunki resistance constant rakhte hue voltage ${prev.voltage} V se ${cur.voltage} V hua, current directly proportional hone ke kaaran ${prev.current} A se ${cur.current} A ho gaya.`
      }
      return `Because resistance stayed constant while voltage ${dir} from ${prev.voltage} to ${cur.voltage} volts, current ${curDir} from ${prev.current} to ${cur.current} amperes (current is directly proportional to voltage).`
    }
    if (lang === 'mr') {
      return `दोन्ही मूल्ये बदलली आहेत आणि I = V / R नुसार विद्युतधारा ${cur.current} अँपिअर आहे.`
    }
    if (lang === 'hi') {
      return `दोनों मान बदले हैं और I = V / R के अनुसार धारा ${cur.current} एम्पियर है।`
    }
    return `Both inputs changed, and I equals V divided by R gives ${cur.current} amperes.`
  }

  startQuiz(lang: VoiceLang = 'en'): string {
    this.quizIndex = 0
    const doubledV = roundNum(this.voltage * 2)
    const expected = roundNum(doubledV / this.resistance)
    if (lang === 'mr') {
      return this.reply(
        `लहान चाचणी: जर सध्याचे व्होल्टेज ${this.voltage} व्होल्ट दुप्पट करून ${doubledV} व्होल्ट केले आणि रोध ${this.resistance} ओम स्थिर ठेवला, तर विद्युतधारा किती होईल? उत्तर: ${expected} अँपिअर, कारण विद्युतधारा व्होल्टेजशी समप्रमाणात असते.`,
      )
    }
    if (lang === 'hi') {
      return this.reply(
        `त्वरित जाँच: यदि वर्तमान वोल्टेज ${this.voltage} वोल्ट को दोगुना करके ${doubledV} वोल्ट कर दिया जाए और प्रतिरोध ${this.resistance} ओम स्थिर रहे, तो धारा कितनी होगी? उत्तर: ${expected} एम्पियर, क्योंकि धारा वोल्टेज के समानुपाती होती है।`,
      )
    }
    if (lang === 'hinglish') {
      return this.reply(
        `Quick check: agar abhi ka voltage ${this.voltage} V double karke ${doubledV} V kar diya jaye aur resistance ${this.resistance} ohms hi rahe, to current kitna hoga? (Check answer: ${expected} A.)`,
      )
    }
    return this.reply(
      `Quick assessment: if the current voltage of ${this.voltage} volts is doubled to ${doubledV} volts while resistance stays at ${this.resistance} ohms, what happens to the current? It doubles to ${expected} amperes because current is directly proportional to voltage.`,
    )
  }
}
