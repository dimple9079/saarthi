import { useEffect, useRef, useState } from 'react'
import type { GraphAnalysis } from '../lib/voice/graphAnalysis'
import {
  compareIntervalStats,
  computeIntervalStats,
  createGraphSonifier,
  describeSonificationMapping,
  findCriticalPointsAndExtrema,
  findZeroCrossings,
  type GraphSonifier,
  type SonifyState,
} from '../lib/voice/audioSonify'
import { useAnnounce } from '../lib/a11y'
import { cancelSpeech, speak } from '../lib/voice/VoiceProvider'

export interface WalkthroughSegment {
  startIdx: number
  endIdx: number
  text: string
}

export function buildWalkthroughSegments(analysis: GraphAnalysis): WalkthroughSegment[] {
  const pts = analysis.points
  if (pts.length < 2) return []
  const segs: WalkthroughSegment[] = []
  const uX = analysis.xUnit ? ` ${analysis.xUnit}` : ''
  const uY = analysis.yUnit ? ` ${analysis.yUnit}` : ''
  segs.push({
    startIdx: 0,
    endIdx: 0,
    text: `Starting at ${analysis.xLabel} ${pts[0].x}${uX}, ${analysis.yLabel} ${pts[0].y}${uY}.`,
  })
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]
    const b = pts[i + 1]
    const dy = b.y - a.y
    const dir = Math.abs(dy) < 1e-9 ? 'flat constant' : dy > 0 ? 'rising steadily, positive slope' : 'falling, negative slope'
    segs.push({
      startIdx: i,
      endIdx: i + 1,
      text: `From ${a.x}${uX} to ${b.x}${uX}, ${dir} to ${b.y}${uY}.`,
    })
  }
  const last = pts[pts.length - 1]
  segs.push({
    startIdx: pts.length - 1,
    endIdx: pts.length - 1,
    text: `Ending at ${analysis.xLabel} ${last.x}${uX}, ${analysis.yLabel} ${last.y}${uY}.`,
  })
  return segs
}

export function AudioGraphSonifyControls({ analysis }: { analysis: GraphAnalysis }) {
  const announce = useAnnounce()
  const sonifierRef = useRef<GraphSonifier | null>(null)
  const walkthroughCancelRef = useRef(false)
  const walkthroughTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [walkthroughActive, setWalkthroughActive] = useState(false)
  const [state, setState] = useState<SonifyState>('idle')
  const [speed, setSpeed] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [intervalStart, setIntervalStart] = useState(0)
  const [intervalEnd, setIntervalEnd] = useState(Math.max(1, Math.min(1, analysis.points.length - 1)))
  const [pointText, setPointText] = useState<string | null>(null)
  const [intervalText, setIntervalText] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setSelectedIdx(0)
    setIntervalStart(0)
    setIntervalEnd(Math.max(0, Math.min(1, analysis.points.length - 1)))
    setPointText(null)
    setIntervalText(null)
    return () => {
      walkthroughCancelRef.current = true
      if (walkthroughTimerRef.current) clearTimeout(walkthroughTimerRef.current)
      sonifierRef.current?.stop()
      sonifierRef.current = null
    }
  }, [analysis.title, analysis.points.length])

  const stopWalkthrough = () => {
    walkthroughCancelRef.current = true
    if (walkthroughTimerRef.current) clearTimeout(walkthroughTimerRef.current)
    sonifierRef.current?.stop()
    cancelSpeech()
    setWalkthroughActive(false)
    announce('Guided audio walkthrough stopped.')
  }

  useEffect(() => {
    if (!walkthroughActive) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') stopWalkthrough()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walkthroughActive])

  const startWalkthrough = () => {
    const segs = buildWalkthroughSegments(analysis)
    if (!segs.length) return
    walkthroughCancelRef.current = false
    setWalkthroughActive(true)
    setError(null)
    const runSeg = (idx: number) => {
      if (walkthroughCancelRef.current || idx >= segs.length) {
        setWalkthroughActive(false)
        if (!walkthroughCancelRef.current) announce('Guided audio walkthrough complete.')
        return
      }
      const seg = segs[idx]
      setSelectedIdx(seg.endIdx)
      setPointText(seg.text)
      announce(seg.text)
      if (seg.endIdx > seg.startIdx) {
        const s = ensureSonifier()
        s.setSpeed(speed)
        s.play(seg.startIdx, seg.endIdx)
      }
      const advance = () => {
        if (walkthroughCancelRef.current) return
        walkthroughTimerRef.current = setTimeout(() => runSeg(idx + 1), 250)
      }
      if (!speak(seg.text, 'en', advance)) {
        walkthroughTimerRef.current = setTimeout(() => runSeg(idx + 1), 900)
      }
    }
    runSeg(0)
  }

  if (!analysis.supported || !analysis.yRange || analysis.points.length < 2) return null

  const mappingDesc = describeSonificationMapping(
    analysis.xLabel,
    analysis.xUnit,
    analysis.yLabel,
    analysis.yUnit,
    analysis.yRange[0],
    analysis.yRange[1],
  )

  const describePoint = (i: number) => {
    const p = analysis.points[i]
    const msg = `Point ${i + 1} of ${analysis.points.length}: ${analysis.xLabel} = ${p.x} ${analysis.xUnit}, ${analysis.yLabel} = ${p.y} ${analysis.yUnit}.`
    setSelectedIdx(i)
    setPointText(msg)
    announce(msg)
  }

  const ensureSonifier = () => {
    if (!sonifierRef.current) {
      sonifierRef.current = createGraphSonifier(analysis.points, {
        speed,
        onStateChange: (s) => setState(s),
        onPoint: (i, p, hz, wf) => {
          setSelectedIdx(i)
          setPointText(
            `Point ${i + 1} of ${analysis.points.length}: ${analysis.xLabel} = ${p.x} ${analysis.xUnit}, ${analysis.yLabel} = ${p.y} ${analysis.yUnit} (${Math.round(hz)} Hz, ${wf})`,
          )
        },
        onError: (msg) => {
          setError(msg)
          announce(msg, 'assertive')
        },
      })
    }
    return sonifierRef.current
  }

  const calcInterval = () => {
    setError(null)
    const stats = computeIntervalStats(
      analysis.points,
      intervalStart,
      intervalEnd,
      analysis.xLabel,
      analysis.xUnit,
      analysis.yLabel,
      analysis.yUnit,
    )
    if (!stats) {
      const msg = 'Select two distinct points to calculate an interval slope.'
      setError(msg)
      announce(msg, 'assertive')
      return
    }
    setIntervalText(stats.summary)
    announce(stats.summary)
  }

  const overview = () => {
    const msg = `Graph overview: ${analysis.title}. ${analysis.points.length} plotted points. ${mappingDesc}`
    setPointText(msg)
    announce(msg)
  }

  const showExtrema = () => {
    setError(null)
    const ex = findCriticalPointsAndExtrema(
      analysis.points,
      analysis.xLabel,
      analysis.xUnit,
      analysis.yLabel,
      analysis.yUnit,
    )
    setIntervalText(ex.summary)
    announce(ex.summary)
  }

  const showZeros = () => {
    setError(null)
    const zeros = findZeroCrossings(analysis.points)
    const msg = zeros.length
      ? `Zero crossings: ${zeros.map((z) => `${analysis.xLabel} = ${z.x}${analysis.xUnit ? ' ' + analysis.xUnit : ''} (${z.exact ? 'exact plotted point' : 'interpolated estimate'})`).join('; ')}.`
      : 'No zero crossings found within the plotted data range.'
    setIntervalText(msg)
    announce(msg)
  }

  const compareNext = () => {
    setError(null)
    const lo = Math.min(intervalStart, intervalEnd)
    const hi = Math.max(intervalStart, intervalEnd)
    const a = computeIntervalStats(analysis.points, lo, hi, analysis.xLabel, analysis.xUnit, analysis.yLabel, analysis.yUnit)
    const bStart = Math.min(hi, analysis.points.length - 1)
    const bEnd = Math.min(hi + 1, analysis.points.length - 1)
    const b = computeIntervalStats(analysis.points, bStart, bEnd, analysis.xLabel, analysis.xUnit, analysis.yLabel, analysis.yUnit)
    if (!a || !b) {
      const msg = 'Select an earlier interval so a following interval exists to compare against.'
      setError(msg)
      announce(msg, 'assertive')
      return
    }
    const msg = compareIntervalStats(a, b)
    setIntervalText(msg)
    announce(msg)
  }

  return (
    <div className="card-soft p-3 mb-4 space-y-3" role="region" data-sonify-state={state} aria-label={`Audio sonification for ${analysis.title}`}>
      <p className="hint text-xs">{mappingDesc}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => {
            setError(null)
            announce(mappingDesc)
            const s = ensureSonifier()
            s.setSpeed(speed)
            s.play(0, analysis.points.length - 1)
          }}
        >
          {state === 'ended' || state === 'stopped' ? 'Replay sound graph' : 'Play sound graph'}
        </button>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={walkthroughActive ? stopWalkthrough : startWalkthrough}
        >
          {walkthroughActive ? 'Stop walkthrough' : 'Guided Audio Walkthrough'}
        </button>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => {
            setError(null)
            const s = ensureSonifier()
            s.setSpeed(speed)
            s.play(intervalStart, intervalEnd)
            announce(`Playing selected interval from point ${Math.min(intervalStart, intervalEnd) + 1} to point ${Math.max(intervalStart, intervalEnd) + 1}.`)
          }}
        >
          Play selected interval
        </button>
        {state === 'playing' && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              ensureSonifier().pause()
              announce('Graph sonification paused.')
            }}
          >
            Pause sound
          </button>
        )}
        {state === 'paused' && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              ensureSonifier().resume()
              announce('Graph sonification resumed.')
            }}
          >
            Resume sound
          </button>
        )}
        {(state === 'playing' || state === 'paused') && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              ensureSonifier().stop()
              setSelectedIdx(0)
              announce('Graph sonification stopped.')
            }}
          >
            Stop sound
          </button>
        )}
        <label className="text-xs flex items-center gap-1 ml-1">
          <span>Speed</span>
          <select
            aria-label="Sonification playback speed"
            className="field !min-h-[2rem] !py-1 text-xs"
            value={String(speed)}
            onChange={(e) => {
              const next = Number(e.target.value)
              setSpeed(next)
              sonifierRef.current?.setSpeed(next)
            }}
          >
            <option value="0.5">0.5×</option>
            <option value="1">1×</option>
            <option value="1.5">1.5×</option>
            <option value="2">2×</option>
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--line-soft)]">
        <button type="button" className="btn btn-outline btn-sm" disabled={selectedIdx <= 0} onClick={() => describePoint(Math.max(0, selectedIdx - 1))}>
          Previous point
        </button>
        <button type="button" className="btn btn-outline btn-sm" disabled={selectedIdx >= analysis.points.length - 1} onClick={() => describePoint(Math.min(analysis.points.length - 1, selectedIdx + 1))}>
          Next point
        </button>
        <select
          aria-label="Select graph point"
          className="field !min-h-[2rem] !py-1 text-xs"
          value={String(selectedIdx)}
          onChange={(e) => describePoint(Number(e.target.value))}
        >
          {analysis.points.map((p, i) => (
            <option key={i} value={String(i)}>
              Point {i + 1}: ({p.x}, {p.y})
            </option>
          ))}
        </select>
        <button type="button" className="btn btn-outline btn-sm" onClick={overview}>
          Graph overview
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--line-soft)]">
        <label className="text-xs flex items-center gap-1">
          <span>Interval start</span>
          <select
            aria-label="Interval start point"
            className="field !min-h-[2rem] !py-1 text-xs"
            value={String(intervalStart)}
            onChange={(e) => setIntervalStart(Number(e.target.value))}
          >
            {analysis.points.map((p, i) => (
              <option key={i} value={String(i)}>P{i + 1} ({p.x}, {p.y})</option>
            ))}
          </select>
        </label>
        <label className="text-xs flex items-center gap-1">
          <span>Interval end</span>
          <select
            aria-label="Interval end point"
            className="field !min-h-[2rem] !py-1 text-xs"
            value={String(intervalEnd)}
            onChange={(e) => setIntervalEnd(Number(e.target.value))}
          >
            {analysis.points.map((p, i) => (
              <option key={i} value={String(i)}>P{i + 1} ({p.x}, {p.y})</option>
            ))}
          </select>
        </label>
        <button type="button" className="btn btn-outline btn-sm" onClick={calcInterval}>
          Calculate interval slope
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={compareNext}>
          Compare with next interval
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={showExtrema}>
          Extrema &amp; turning points
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={showZeros}>
          Zero crossings
        </button>
      </div>

      {pointText && (
        <p role="status" aria-live="polite" className="text-xs font-mono">
          {pointText}
        </p>
      )}
      {intervalText && (
        <p role="status" aria-live="polite" className="text-xs notice notice-info !py-2">
          {intervalText}
        </p>
      )}
      {error && (
        <p role="alert" className="notice notice-bad text-xs !py-1">
          {error}
        </p>
      )}
    </div>
  )
}
