/**
 * Accessible Web Audio API sonification layer for SAARTHI's Audio Graph Explorer.
 *
 * Mapping contract (announced clearly to students before playback):
 * - Independent axis (x / time) maps left-to-right onto playback timeline.
 * - Dependent axis (y) maps exponentially (log-pitch / octave-proportional) from minHz (220 Hz) to maxHz (880 Hz).
 * - Constant / zero-range series (yMax === yMin) play steadily at the geometric midpoint frequency.
 * - Polarity cue: y >= 0 uses a smooth 'sine' wave; y < 0 uses a warmer 'triangle' wave.
 * - All frequencies are clamped strictly to [minHz, maxHz] for hearing comfort on large scales.
 */
import type { GraphPoint } from './graphAnalysis'

export const DEFAULT_MIN_HZ = 220
export const DEFAULT_MAX_HZ = 880

/** Short cause-effect pitch cue (rising/falling/flat) for physics lab parameter changes. */
export function playCauseEffectCue(delta: 'up' | 'down' | 'flat'): void {
  try {
    const AudioCtx = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
      ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = delta === 'down' ? 'triangle' : 'sine'
    const now = ctx.currentTime
    const startHz = delta === 'up' ? 330 : delta === 'down' ? 520 : 440
    const endHz = delta === 'up' ? 540 : delta === 'down' ? 310 : 440
    osc.frequency.setValueAtTime(startHz, now)
    osc.frequency.exponentialRampToValueAtTime(endHz, now + 0.14)
    gain.gain.setValueAtTime(0.08, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.17)
    window.setTimeout(() => { try { void ctx.close() } catch { /* ignore */ } }, 250)
  } catch {
    /* Web Audio unavailable (headless/muted environments) */
  }
}

export interface SonifyOptions {
  speed?: number // 0.5x .. 2.0x (default 1.0)
  minHz?: number
  maxHz?: number
  pointDurationMs?: number // base duration per point at 1.0x (default 320ms)
  startIndex?: number
  endIndex?: number
  onPoint?: (index: number, point: GraphPoint, hz: number, waveform: OscillatorType) => void
  onStateChange?: (state: SonifyState) => void
  onError?: (message: string) => void
}

export interface IntervalStats {
  startIndex: number
  endIndex: number
  from: GraphPoint
  to: GraphPoint
  dx: number
  dy: number
  slope: number | null
  trend: 'increasing' | 'decreasing' | 'constant' | 'vertical'
  slopeUnit: string
  physicalLabel: string | null
  trapezoidArea: number | null
  areaUnit: string | null
  summary: string
}

export function computeZeroReferenceHz(
  yMin: number,
  yMax: number,
  minHz: number = DEFAULT_MIN_HZ,
  maxHz: number = DEFAULT_MAX_HZ,
): number | null {
  if (!Number.isFinite(yMin) || !Number.isFinite(yMax)) return null
  if (yMin < 0 && yMax > 0) return mapValueToFrequency(0, yMin, yMax, minHz, maxHz)
  return null
}

function round3(n: number): number {
  const r = Math.round(n * 1000) / 1000
  return Math.abs(r) < 1e-9 ? 0 : r
}

/**
 * Deterministic secant / average-rate calculation between two sampled graph points.
 * Never labels a sampled secant slope as an exact instantaneous derivative.
 */
export function computeIntervalStats(
  points: GraphPoint[],
  startIndex: number,
  endIndex: number,
  xLabel: string,
  xUnit: string,
  yLabel: string,
  yUnit: string,
): IntervalStats | null {
  if (points.length < 2) return null
  const lo = Math.max(0, Math.min(startIndex, endIndex, points.length - 1))
  const hi = Math.max(0, Math.min(Math.max(startIndex, endIndex), points.length - 1))
  if (lo === hi) return null
  const from = points[lo]
  const to = points[hi]
  const dx = to.x - from.x
  const dy = to.y - from.y
  const slope = Math.abs(dx) < 1e-12 ? null : dy / dx
  const trend: IntervalStats['trend'] =
    slope === null
      ? 'vertical'
      : Math.abs(dy) < 1e-12
        ? 'constant'
        : dy > 0
          ? 'increasing'
          : 'decreasing'
  const slopeUnit = yUnit && xUnit ? `${yUnit} per ${xUnit}` : yUnit || (xUnit ? `per ${xUnit}` : 'units')

  const xl = xLabel.toLowerCase()
  const yl = yLabel.toLowerCase()
  let physicalLabel: string | null = null
  let trapezoidArea: number | null = null
  let areaUnit: string | null = null
  if (xl.includes('time') && yl.includes('position')) {
    physicalLabel = 'average velocity'
  } else if (xl.includes('time') && yl.includes('velocity')) {
    physicalLabel = 'average acceleration'
    // Sum piecewise trapezoidal area across sampled sub-intervals [lo..hi]
    let area = 0
    for (let i = lo; i < hi; i++) {
      area += 0.5 * (points[i].y + points[i + 1].y) * (points[i + 1].x - points[i].x)
    }
    trapezoidArea = round3(area)
    areaUnit = yUnit.includes('m/s') ? 'm' : `${yUnit}·${xUnit}`
  }

  const slopeTxt =
    slope === null
      ? 'undefined (vertical segment, zero change in x)'
      : `${round3(slope)} ${slopeUnit}`
  const physTxt = physicalLabel ? ` (${physicalLabel})` : ''
  const areaTxt =
    trapezoidArea !== null && areaUnit ? ` Estimated displacement area (trapezoidal): ${trapezoidArea} ${areaUnit}.` : ''
  const summary =
    `Interval from point ${lo + 1} (${from.x} ${xUnit}, ${from.y} ${yUnit}) to point ${hi + 1} (${to.x} ${xUnit}, ${to.y} ${yUnit}): ` +
    `change in ${xLabel} is ${round3(dx)} ${xUnit}, change in ${yLabel} is ${round3(dy)} ${yUnit}, ` +
    `average (secant) slope is ${slopeTxt}${physTxt}, trend is ${trend}.${areaTxt}`

  return {
    startIndex: lo,
    endIndex: hi,
    from,
    to,
    dx: round3(dx),
    dy: round3(dy),
    slope: slope === null ? null : round3(slope),
    trend,
    slopeUnit,
    physicalLabel,
    trapezoidArea,
    areaUnit,
    summary,
  }
}

export function compareIntervalStats(a: IntervalStats, b: IntervalStats): string {
  if (a.slope === null || b.slope === null) {
    return 'Cannot compare slopes because one selected interval is vertical (undefined slope).'
  }
  const absA = Math.abs(a.slope)
  const absB = Math.abs(b.slope)
  const steep =
    Math.abs(absA - absB) < 1e-9
      ? 'both intervals have the same magnitude of average slope'
      : absA > absB
        ? `interval 1 (|slope| = ${round3(absA)}) is steeper than interval 2 (|slope| = ${round3(absB)})`
        : `interval 2 (|slope| = ${round3(absB)}) is steeper than interval 1 (|slope| = ${round3(absA)})`
  const dir = a.slope * b.slope < 0 ? ' They move in opposite directions.' : ''
  return `Comparison: interval 1 slope = ${a.slope} ${a.slopeUnit} (${a.trend}); interval 2 slope = ${b.slope} ${b.slopeUnit} (${b.trend}). Result: ${steep}.${dir}`
}

export interface ZeroCrossing {
  x: number
  exact: boolean
}

export function findZeroCrossings(points: GraphPoint[]): ZeroCrossing[] {
  const crossings: ZeroCrossing[] = []
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    if (Math.abs(p.y) < 1e-12) {
      crossings.push({ x: round3(p.x), exact: true })
      continue
    }
    if (i < points.length - 1) {
      const q = points[i + 1]
      if ((p.y < 0 && q.y > 0) || (p.y > 0 && q.y < 0)) {
        const t = -p.y / (q.y - p.y)
        const zx = p.x + t * (q.x - p.x)
        crossings.push({ x: round3(zx), exact: false })
      }
    }
  }
  return crossings
}

export interface SampledExtremaSummary {
  localMaxima: GraphPoint[]
  localMinima: GraphPoint[]
  flatRegions: { from: GraphPoint; to: GraphPoint }[]
  summary: string
}

/**
 * Finds turning points and flat segments from discrete sampled graph data.
 * Never claims these are exact analytical critical points without a symbolic derivative.
 */
export function findCriticalPointsAndExtrema(
  points: GraphPoint[],
  xLabel: string,
  xUnit: string,
  yLabel: string,
  yUnit: string,
): SampledExtremaSummary {
  const localMaxima: GraphPoint[] = []
  const localMinima: GraphPoint[] = []
  const flatRegions: { from: GraphPoint; to: GraphPoint }[] = []

  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1]
    const cur = points[i]
    const next = points[i + 1]
    if (cur.y > prev.y + 1e-12 && cur.y > next.y + 1e-12) localMaxima.push(cur)
    else if (cur.y < prev.y - 1e-12 && cur.y < next.y - 1e-12) localMinima.push(cur)
  }
  for (let i = 0; i < points.length - 1; i++) {
    if (Math.abs(points[i + 1].y - points[i].y) < 1e-12) {
      flatRegions.push({ from: points[i], to: points[i + 1] })
    }
  }

  const fmtPt = (p: GraphPoint) => `(${p.x}${xUnit ? ' ' + xUnit : ''}, ${p.y}${yUnit ? ' ' + yUnit : ''})`
  const parts: string[] = []
  if (localMaxima.length) parts.push(`sampled local maxima at ${localMaxima.map(fmtPt).join(', ')}`)
  if (localMinima.length) parts.push(`sampled local minima at ${localMinima.map(fmtPt).join(', ')}`)
  if (flatRegions.length) {
    parts.push(`${flatRegions.length} constant region(s) starting at ${xLabel} = ${flatRegions.map((f) => f.from.x).join(', ')}`)
  }
  const summary = parts.length
    ? `Sampled turning points (not exact symbolic proof): ${parts.join('; ')}. Use the analytical derivative solver to confirm exact critical points of ${yLabel}.`
    : `No interior sampled local extrema or constant regions found across the plotted points. Check the analytical derivative solver for exact critical points.`
  return { localMaxima, localMinima, flatRegions, summary }
}

export type SonifyState = 'idle' | 'playing' | 'paused' | 'stopped' | 'ended' | 'unsupported'

export function mapValueToFrequency(
  y: number,
  yMin: number,
  yMax: number,
  minHz: number = DEFAULT_MIN_HZ,
  maxHz: number = DEFAULT_MAX_HZ,
): number {
  if (!Number.isFinite(y) || !Number.isFinite(yMin) || !Number.isFinite(yMax)) {
    return Math.sqrt(minHz * maxHz)
  }
  const lo = Math.max(80, Math.min(minHz, maxHz))
  const hi = Math.max(lo + 1, Math.max(minHz, maxHz))
  const span = yMax - yMin
  if (Math.abs(span) < 1e-12) {
    return Math.round(Math.sqrt(lo * hi) * 100) / 100
  }
  const t = Math.max(0, Math.min(1, (y - yMin) / span))
  const hz = lo * Math.pow(hi / lo, t)
  return Math.round(hz * 100) / 100
}

export function waveformForValue(y: number): OscillatorType {
  return Number.isFinite(y) && y < 0 ? 'triangle' : 'sine'
}

export function describeSonificationMapping(
  xLabel: string,
  xUnit: string,
  yLabel: string,
  yUnit: string,
  yMin: number,
  yMax: number,
  minHz: number = DEFAULT_MIN_HZ,
  maxHz: number = DEFAULT_MAX_HZ,
): string {
  const xUnitTxt = xUnit ? ` (${xUnit})` : ''
  const yUnitTxt = yUnit ? ` (${yUnit})` : ''
  const rangeTxt = Math.abs(yMax - yMin) < 1e-12
    ? `Constant value ${yMin}${yUnitTxt} plays steadily at ${Math.round(Math.sqrt(minHz * maxHz))} hertz.`
    : `${yLabel} from ${yMin} to ${yMax}${yUnitTxt} maps from ${minHz} to ${maxHz} hertz.`
  const zeroHz = computeZeroReferenceHz(yMin, yMax, minHz, maxHz)
  const zeroTxt = zeroHz !== null ? ` Zero reference (y = 0) is ${Math.round(zeroHz)} hertz.` : ''
  return `Sonification mapping: ${xLabel}${xUnitTxt} plays over time. ${rangeTxt}${zeroTxt} Values below zero use a triangle tone; zero and positive values use a sine tone.`
}

export function audioContextAvailable(): boolean {
  if (typeof window === 'undefined') return false
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }
  return Boolean(w.AudioContext || w.webkitAudioContext)
}

export interface GraphSonifier {
  play: (startIdx?: number, endIdx?: number) => void
  pause: () => void
  resume: () => void
  stop: () => void
  setSpeed: (speed: number) => void
  getState: () => SonifyState
  getIndex: () => number
}

export function createGraphSonifier(points: GraphPoint[], options: SonifyOptions = {}): GraphSonifier {
  let state: SonifyState = 'idle'
  let idx = 0
  let rangeEnd = points.length - 1
  let speed = Math.max(0.5, Math.min(2.0, options.speed ?? 1.0))
  const minHz = options.minHz ?? DEFAULT_MIN_HZ
  const maxHz = options.maxHz ?? DEFAULT_MAX_HZ
  const baseMs = Math.max(120, Math.min(1200, options.pointDurationMs ?? 320))
  let timer: ReturnType<typeof setTimeout> | null = null
  let ctx: AudioContext | null = null

  const ys = points.map((p) => p.y).filter(Number.isFinite)
  const yMin = ys.length ? Math.min(...ys) : 0
  const yMax = ys.length ? Math.max(...ys) : 0

  const setState = (next: SonifyState) => {
    state = next
    options.onStateChange?.(next)
  }

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  const closeCtx = () => {
    if (ctx && typeof ctx.close === 'function' && ctx.state !== 'closed') {
      void ctx.close().catch(() => {})
    }
    ctx = null
  }

  const ensureCtx = (): AudioContext | null => {
    if (typeof window === 'undefined') return null
    const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }
    const Ctor = w.AudioContext || w.webkitAudioContext
    if (!Ctor) return null
    if (!ctx || ctx.state === 'closed') ctx = new Ctor()
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      void ctx.resume().catch(() => {})
    }
    return ctx
  }

  const playStep = () => {
    if (state !== 'playing') return
    if (idx > rangeEnd || idx >= points.length) {
      clearTimer()
      closeCtx()
      setState('ended')
      return
    }
    const p = points[idx]
    const hz = mapValueToFrequency(p.y, yMin, yMax, minHz, maxHz)
    const wf = waveformForValue(p.y)
    const durMs = Math.max(80, Math.round(baseMs / speed))
    options.onPoint?.(idx, p, hz, wf)

    try {
      const audio = ensureCtx()
      if (audio) {
        const osc = audio.createOscillator()
        const gain = audio.createGain()
        const now = audio.currentTime
        const durSec = durMs / 1000
        osc.type = wf
        osc.frequency.setValueAtTime(hz, now)
        gain.gain.setValueAtTime(0.0001, now)
        gain.gain.exponentialRampToValueAtTime(0.18, now + Math.min(0.02, durSec * 0.2))
        gain.gain.exponentialRampToValueAtTime(0.0001, now + durSec)
        osc.connect(gain)
        gain.connect(audio.destination)
        osc.start(now)
        osc.stop(now + durSec + 0.01)
      }
    } catch {
      options.onError?.('Browser audio playback failed. Use the accessible data table and spoken analysis.')
    }

    idx += 1
    timer = setTimeout(playStep, durMs)
  }

  return {
    play(startIdx?: number, endIdx?: number) {
      if (points.length === 0) {
        options.onError?.('No numeric data points are available to sonify.')
        return
      }
      if (!audioContextAvailable()) {
        setState('unsupported')
        options.onError?.('Web Audio sonification is unavailable in this browser. Use the accessible data table and spoken analysis.')
        return
      }
      clearTimer()
      const s = Math.max(0, Math.min(startIdx ?? options.startIndex ?? 0, points.length - 1))
      const e = Math.max(s, Math.min(endIdx ?? options.endIndex ?? points.length - 1, points.length - 1))
      idx = s
      rangeEnd = e
      setState('playing')
      playStep()
    },
    pause() {
      if (state !== 'playing') return
      clearTimer()
      setState('paused')
    },
    resume() {
      if (state !== 'paused') return
      setState('playing')
      playStep()
    },
    stop() {
      clearTimer()
      closeCtx()
      idx = 0
      setState('stopped')
    },
    setSpeed(nextSpeed: number) {
      speed = Math.max(0.5, Math.min(2.0, nextSpeed))
    },
    getState: () => state,
    getIndex: () => idx,
  }
}
