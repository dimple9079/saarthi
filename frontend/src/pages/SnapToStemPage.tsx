import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Breadcrumbs } from '../components/Status'
import { AudioGraphSonifyControls } from '../components/AudioGraphSonifyControls'
import { PageHeading, useAnnounce } from '../lib/a11y'
import { apiUrl } from '../lib/api'
import { useAuth } from '../lib/auth'
import { SNAP_CAMERA_EVENT, speak, useVoice } from '../lib/voice/VoiceProvider'
import type { GraphAnalysis } from '../lib/voice/graphAnalysis'
import type { VoiceLang } from '../lib/voice/messages'

type SnapLanguage = 'en' | 'hi' | 'hinglish' | 'mr'
type ReadingLevel = 'simple' | 'standard' | 'exam'

interface SnapResult {
  content_type?: 'stem_visual' | 'textbook_text' | 'non_study_object'
  title: string
  subject: string
  language: SnapLanguage
  reading_level: ReadingLevel
  plain_summary: string
  extracted_text?: string | null
  concept_summary?: string | null
  socratic_question?: string | null
  orientation_message?: string | null
  spoken_equations: { raw: string; spoken_text: string }[]
  graph_data: {
    title: string
    x_label: string
    x_unit: string
    y_label: string
    y_unit: string
    points: { x: number; y: number }[]
    trend_summary: string
  } | null
  diagram_nodes: {
    id: string
    label: string
    spatial_position: string
    role: string
    connections: string[]
  }[]
  practice_question: {
    prompt: string
    options: string[]
    answer: string | null
    explanation: string
    socratic_hint: string
  } | null
  verification_status: 'solver_verified' | 'vision_extracted_unverified'
  verification_note: string
  verified_solution: {
    problem_type: string
    answer: string
    summary: string
    units: string
    steps: { step: number; title: string; detail: string }[]
    verified: boolean
  } | null
  quality_warning: { code: string; message: string; width: number | null; height: number | null } | null
  image_info: { mime_type: string; size_bytes: number; width: number | null; height: number | null }
  provider: string
}

const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp']
const MAX_BYTES = 5 * 1024 * 1024

export type FrameQuality = 'too_dark' | 'blurry' | 'clear'

const CAMERA_GUIDANCE: Record<SnapLanguage, Record<FrameQuality, string>> = {
  en: {
    too_dark: 'Too dark — move to brighter light.',
    blurry: 'Image looks blurry — hold steady.',
    clear: "Frame is clear. Say 'take photo' or press Space to capture.",
  },
  hi: {
    too_dark: 'बहुत अंधेरा है — रोशनी में रखें।',
    blurry: 'तस्वीर धुंधली है — कैमरा स्थिर रखें।',
    clear: "तस्वीर साफ है। फोटो खींचने के लिए 'फोटो खींचो' कहें या Space दबाएं।",
  },
  hinglish: {
    too_dark: 'Bahut andhera hai — roshni mein rakhein.',
    blurry: 'Tasveer dhundhli hai — camera sthir rakhein.',
    clear: "Frame saaf hai. Photo lene ke liye 'take photo' bolein ya Space dabayein.",
  },
  mr: {
    too_dark: 'खूप अंधार आहे — प्रकाशात ठेवा.',
    blurry: 'छायाचित्र अस्पष्ट आहे — कॅमेरा स्थिर ठेवा.',
    clear: "फ्रेम स्पष्ट आहे. फोटो काढण्यासाठी 'फोटो काढा' म्हणा किंवा Space दाबा.",
  },
}

/**
 * Pure frame quality estimator using mean luminance and edge-gradient variance (zero ML libraries).
 */
export function assessFrameQuality(rgba: Uint8ClampedArray, width: number, height: number): FrameQuality {
  const count = Math.max(1, width * height)
  const lum = new Float32Array(width * height)
  let sum = 0
  for (let i = 0; i < width * height; i++) {
    const o = i * 4
    const y = 0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2]
    lum[i] = y
    sum += y
  }
  const mean = sum / count
  if (mean < 40) return 'too_dark'

  let gradSum = 0
  let gradSqSum = 0
  let samples = 0
  for (let row = 0; row < height - 1; row++) {
    for (let col = 0; col < width - 1; col++) {
      const idx = row * width + col
      const g = Math.abs(lum[idx] - lum[idx + 1]) + Math.abs(lum[idx] - lum[idx + width])
      gradSum += g
      gradSqSum += g * g
      samples += 1
    }
  }
  if (samples === 0) return 'blurry'
  const gradMean = gradSum / samples
  const gradVar = gradSqSum / samples - gradMean * gradMean
  if (gradMean < 12 && gradVar < 150) return 'blurry'
  return 'clear'
}

function buildGraphAnalysis(g: NonNullable<SnapResult['graph_data']>): GraphAnalysis {
  const xs = g.points.map((p) => p.x)
  const ys = g.points.map((p) => p.y)
  const xMin = Math.min(...xs)
  const xMax = Math.max(...xs)
  const yMin = Math.min(...ys)
  const yMax = Math.max(...ys)
  return {
    supported: g.points.length >= 2,
    title: g.title,
    xLabel: g.x_label || 'x',
    xUnit: g.x_unit || '',
    yLabel: g.y_label || 'y',
    yUnit: g.y_unit || '',
    shape: g.trend_summary || 'Extracted plotted points',
    interpretation: g.trend_summary ? [g.trend_summary] : [],
    keyPointsText: g.points.map((p, i) => `Point ${i + 1}: ${g.x_label} = ${p.x}, ${g.y_label} = ${p.y}`),
    points: g.points,
    segments: [],
    xRange: [xMin, xMax],
    yRange: [yMin, yMax],
    extrema: null,
    xIntercepts: [],
    increasingIntervals: [],
    decreasingIntervals: [],
    constantIntervals: [],
    verticalX: [],
    slopeUnit: g.y_unit && g.x_unit ? `${g.y_unit}/${g.x_unit}` : '',
  }
}

async function checkClientImageQuality(file: File): Promise<string | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof Image === 'undefined') return null
  const url = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null
  if (!url) return null
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('load failed'))
      el.src = url
    })
    if (img.width < 200 || img.height < 200) {
      return `Warning: This image is small (${img.width}×${img.height} px). A sharper, closer photo improves reading accuracy.`
    }
    const canvas = document.createElement('canvas')
    const w = Math.min(img.width, 64)
    const h = Math.min(img.height, 64)
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, w, h)
    const data = ctx.getImageData(0, 0, w, h).data
    let sum = 0
    const count = w * h
    for (let i = 0; i < data.length; i += 4) {
      sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
    }
    const avg = sum / Math.max(1, count)
    if (avg < 35) {
      return 'Warning: This photo looks very dark. Please check room lighting and retake the photo for clearer extraction.'
    }
    return null
  } catch {
    return null
  } finally {
    if (url && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url)
  }
}

export default function SnapToStemPage() {
  const { user } = useAuth()
  const { sessionActive } = useVoice()
  const announce = useAnnounce()
  const [file, setFile] = useState<File | null>(null)
  const [language, setLanguage] = useState<SnapLanguage>(() => {
    const l: string | undefined = user?.explanation_language
    return l === 'hi' || l === 'hinglish' || l === 'mr' ? l : 'en'
  })
  const [readingLevel, setReadingLevel] = useState<ReadingLevel>('standard')
  const [clientWarning, setClientWarning] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [brailleBusy, setBrailleBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<SnapResult | null>(null)
  const [nodeIdx, setNodeIdx] = useState(0)
  const [showHint, setShowHint] = useState(false)
  const [showAnswer, setShowAnswer] = useState(false)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [cameraStatus, setCameraStatus] = useState<FrameQuality | null>(null)
  const [cameraError, setCameraError] = useState<string | null>(null)

  const analyzeBtnRef = useRef<HTMLButtonElement>(null)
  const cameraBtnRef = useRef<HTMLButtonElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const sampleTimerRef = useRef<number | null>(null)
  const lastGuidanceRef = useRef<{ status: FrameQuality; at: number } | null>(null)

  const cameraSupported = typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function'

  const stopCamera = useCallback(() => {
    if (sampleTimerRef.current !== null) {
      window.clearInterval(sampleTimerRef.current)
      sampleTimerRef.current = null
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try { track.stop() } catch { /* ignore */ }
      }
      streamRef.current = null
    }
    if (videoRef.current) {
      try { videoRef.current.srcObject = null } catch { /* ignore */ }
    }
    lastGuidanceRef.current = null
    setCameraStatus(null)
    setCameraOpen(false)
  }, [])

  useEffect(() => () => stopCamera(), [stopCamera])

  const graphAnalysis = useMemo(() => {
    if (!result?.graph_data || result.graph_data.points.length < 2) return null
    return buildGraphAnalysis(result.graph_data)
  }, [result?.graph_data])

  const onFileChange = useCallback(async (picked: File | null, source?: 'paste' | 'camera') => {
    setError(null)
    setClientWarning(null)
    setResult(null)
    setShowHint(false)
    setShowAnswer(false)
    setNodeIdx(0)
    if (!picked) {
      setFile(null)
      return
    }
    if (!ACCEPTED_TYPES.includes(picked.type)) {
      const msg = 'Unsupported file type. Please choose a PNG, JPEG, or WebP image.'
      setError(msg)
      announce(msg, 'assertive')
      setFile(null)
      return
    }
    if (picked.size > MAX_BYTES) {
      const msg = 'File is larger than 5 MB. Please upload a smaller image or compressed screenshot.'
      setError(msg)
      announce(msg, 'assertive')
      setFile(null)
      return
    }
    setFile(picked)
    if (source === 'paste') {
      const msg = 'Image pasted from clipboard. Ready to analyze.'
      announce(msg)
      if (sessionActive()) speak(msg, language as VoiceLang)
      window.setTimeout(() => analyzeBtnRef.current?.focus(), 0)
    } else if (source === 'camera') {
      const msg = 'Photo captured. Ready to analyze.'
      announce(msg)
      if (sessionActive()) speak(msg, language as VoiceLang)
      window.setTimeout(() => analyzeBtnRef.current?.focus(), 0)
    } else {
      announce(`Selected image ${picked.name}.`)
    }
    const warn = await checkClientImageQuality(picked)
    if (warn) {
      setClientWarning(warn)
      announce(warn, 'assertive')
    }
  }, [announce, language, sessionActive])

  // Global Ctrl+V clipboard image paste support for blind-first screenshot submission.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items
      let imgFile: File | null = null
      if (items) {
        for (let i = 0; i < items.length; i++) {
          const item = items[i]
          if (item.kind === 'file' && ACCEPTED_TYPES.includes(item.type)) {
            imgFile = item.getAsFile()
            if (imgFile) break
          }
        }
      }
      if (!imgFile && e.clipboardData?.files?.length) {
        for (let i = 0; i < e.clipboardData.files.length; i++) {
          const f = e.clipboardData.files[i]
          if (ACCEPTED_TYPES.includes(f.type)) {
            imgFile = f
            break
          }
        }
      }
      if (!imgFile) return
      e.preventDefault()
      void onFileChange(imgFile, 'paste')
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [onFileChange])

  // Escape closes the guided camera immediately and Space captures a photo when open.
  useEffect(() => {
    if (!cameraOpen) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        stopCamera()
        announce('Camera closed.')
        window.setTimeout(() => cameraBtnRef.current?.focus(), 0)
      } else if (e.key === ' ') {
        const tag = (e.target as HTMLElement | null)?.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return
        e.preventDefault()
        captureFromCamera()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [announce, cameraOpen, stopCamera])

  // Listen for hands-free VoiceProvider camera commands (open / capture / close).
  useEffect(() => {
    const onCameraEvent = (e: Event) => {
      const action = (e as CustomEvent<{ action?: 'open' | 'capture' | 'close' }>).detail?.action
      if (action === 'open') {
        if (!cameraOpen) void openGuidedCamera()
      } else if (action === 'capture') {
        if (!cameraOpen) {
          const msg = "The camera isn't open yet. Say 'open camera' first."
          announce(msg, 'assertive')
          speak(msg, language as VoiceLang)
        } else {
          captureFromCamera()
        }
      } else if (action === 'close') {
        if (cameraOpen) {
          stopCamera()
          announce('Camera closed.')
          window.setTimeout(() => cameraBtnRef.current?.focus(), 0)
        }
      }
    }
    window.addEventListener(SNAP_CAMERA_EVENT, onCameraEvent)
    return () => window.removeEventListener(SNAP_CAMERA_EVENT, onCameraEvent)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [announce, cameraOpen, language, stopCamera])

  // Auto-read textbook_text summary/extracted text and non_study_object orientation guidance immediately.
  const lastSpokenResultRef = useRef<SnapResult | null>(null)
  useEffect(() => {
    if (!result || lastSpokenResultRef.current === result) return
    lastSpokenResultRef.current = result
    if (result.content_type === 'non_study_object') {
      const msg = result.orientation_message || result.plain_summary
      if (msg) {
        announce(msg)
        speak(msg, result.language as VoiceLang)
      }
    } else if (result.content_type === 'textbook_text') {
      const parts = [result.title, result.extracted_text || result.plain_summary, result.concept_summary].filter(Boolean)
      const full = parts.join('. ')
      if (full) speak(full, result.language as VoiceLang)
    }
  }, [announce, result])

  const openGuidedCamera = async () => {
    setCameraError(null)
    if (!cameraSupported) {
      const msg = 'Guided camera is not available on this device or browser. Use file upload or Ctrl+V paste instead.'
      setCameraError(msg)
      announce(msg, 'assertive')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      })
      streamRef.current = stream
      setCameraOpen(true)
      announce('Guided camera opened. Point at your worksheet or diagram. Press Escape anytime to close.')
      window.setTimeout(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current
          void videoRef.current.play?.().catch(() => { /* ignore autoplay promise */ })
        }
      }, 0)

      sampleTimerRef.current = window.setInterval(() => {
        const video = videoRef.current
        const canvas = canvasRef.current
        if (!video || !canvas || !video.videoWidth || !video.videoHeight) return
        const w = 96
        const h = Math.max(1, Math.round((video.videoHeight / video.videoWidth) * w))
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        ctx.drawImage(video, 0, 0, w, h)
        const rgba = ctx.getImageData(0, 0, w, h).data
        const status = assessFrameQuality(rgba, w, h)
        setCameraStatus(status)
        const now = Date.now()
        const last = lastGuidanceRef.current
        if (!last || last.status !== status || now - last.at >= 4500) {
          lastGuidanceRef.current = { status, at: now }
          const msg = CAMERA_GUIDANCE[language][status]
          announce(msg)
          speak(msg, language as VoiceLang)
        }
      }, 1500)
    } catch {
      stopCamera()
      const msg = 'Camera permission was denied or no camera is available. You can still upload a file or paste with Ctrl+V.'
      setCameraError(msg)
      announce(msg, 'assertive')
    }
  }

  const captureFromCamera = () => {
    const video = videoRef.current
    if (!video || !video.videoWidth || !video.videoHeight) {
      const msg = 'Camera frame is not ready yet. Please wait a second and try again.'
      setCameraError(msg)
      announce(msg, 'assertive')
      return
    }
    const captureCanvas = document.createElement('canvas')
    captureCanvas.width = video.videoWidth
    captureCanvas.height = video.videoHeight
    const ctx = captureCanvas.getContext('2d')
    if (!ctx) {
      stopCamera()
      return
    }
    ctx.drawImage(video, 0, 0, captureCanvas.width, captureCanvas.height)
    captureCanvas.toBlob((blob) => {
      stopCamera()
      if (!blob) {
        const msg = 'Could not capture photo from camera.'
        setCameraError(msg)
        announce(msg, 'assertive')
        return
      }
      const captured = new File([blob], `camera-capture-${Date.now()}.png`, { type: 'image/png' })
      void onFileChange(captured, 'camera')
    }, 'image/png')
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!file) {
      const msg = 'Please select an image file first.'
      setError(msg)
      announce(msg, 'assertive')
      return
    }
    setBusy(true)
    setError(null)
    setResult(null)
    setShowHint(false)
    setShowAnswer(false)
    setNodeIdx(0)
    announce('Analyzing your STEM image. Please wait.')
    try {
      const form = new FormData()
      form.append('image', file)
      form.append('language', language)
      form.append('reading_level', readingLevel)
      const res = await fetch(apiUrl('/api/snap-to-stem/analyze'), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'X-Requested-With': 'saarthi' },
        body: form,
      })
      if (!res.ok) {
        let detail = `Analysis failed (HTTP ${res.status}).`
        try {
          const body = await res.json()
          if (body?.detail) detail = String(body.detail)
        } catch { /* ignore */ }
        throw new Error(detail)
      }
      const data: SnapResult = await res.json()
      setResult(data)
      const badge = data.verification_status === 'solver_verified'
        ? 'Verified by deterministic STEM solver.'
        : 'AI Vision Extracted — verify with your teacher.'
      announce(`Analysis complete: ${data.title}. ${badge}`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not analyze this image.'
      setError(msg)
      announce(msg, 'assertive')
      speak(msg, language as VoiceLang)
    } finally {
      setBusy(false)
    }
  }

  const onReadAloud = () => {
    if (!result) return
    if (result.content_type === 'non_study_object') {
      const msg = result.orientation_message || result.plain_summary
      if (!speak(msg, result.language as VoiceLang)) announce(msg)
      return
    }
    const eqText = result.spoken_equations.map((e) => e.spoken_text).join('. ')
    const textPart = result.content_type === 'textbook_text' && result.extracted_text
      ? `${result.extracted_text}${result.concept_summary ? `. Summary: ${result.concept_summary}` : ''}`
      : result.plain_summary
    const full = `${result.title}. ${textPart}${eqText ? `. Equations: ${eqText}` : ''}`
    if (!speak(full, result.language as VoiceLang)) announce(full)
  }

  const onDownloadBraille = async () => {
    if (!result) return
    setBrailleBusy(true)
    setError(null)
    announce('Generating Braille BRF file.')
    try {
      const res = await fetch(apiUrl('/api/snap-to-stem/braille'), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'saarthi' },
        body: JSON.stringify({
          title: result.title,
          plain_summary: result.plain_summary,
          extracted_text: result.extracted_text ?? null,
          spoken_equations: result.spoken_equations.map((eq) => eq.spoken_text),
          language: result.language,
        }),
      })
      if (!res.ok) {
        let detail = 'Could not generate Braille file.'
        try {
          const body = await res.json()
          if (body?.detail) detail = String(body.detail)
        } catch { /* ignore */ }
        throw new Error(detail)
      }
      const blob = new Blob([await res.arrayBuffer()], { type: 'application/octet-stream' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'saarthi-snap-stem.brf'
      a.hidden = true
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 5000)
      announce('Braille BRF file downloaded.')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Braille export failed.'
      setError(msg)
      announce(msg, 'assertive')
    } finally {
      setBrailleBusy(false)
    }
  }

  const moveNode = (delta: number) => {
    if (!result || result.diagram_nodes.length === 0) return
    const next = (nodeIdx + delta + result.diagram_nodes.length) % result.diagram_nodes.length
    setNodeIdx(next)
    const n = result.diagram_nodes[next]
    const conn = n.connections.length ? ` Connected to: ${n.connections.join(', ')}.` : ''
    const msg = `Part ${next + 1} of ${result.diagram_nodes.length}: ${n.label}. Position: ${n.spatial_position}. Role: ${n.role}.${conn}`
    announce(msg)
    speak(msg, result.language as VoiceLang)
  }

  const onDiagramKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault()
      moveNode(1)
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault()
      moveNode(-1)
    }
  }

  return (
    <>
      <Breadcrumbs items={[{ label: 'Dashboard', to: '/' }, { label: 'Snap-to-STEM' }]} />
      <PageHeading title="Snap-to-STEM" eyebrow="Neuro-symbolic scan to accessible STEM">
        Snap-to-STEM
      </PageHeading>
      <p className="mb-6 text-lg text-muted max-w-3xl">
        Upload an NCERT textbook scan, worksheet photo, or diagram screenshot (PNG, JPEG, or WebP, max 5 MB) to convert it
        into screen-reader summaries, spoken equations, audio graphs, keyboard-navigable diagrams, and Braille (.brf).
      </p>

      <form onSubmit={onSubmit} className="atlas-panel p-5 sm:p-7 max-w-3xl space-y-5" noValidate>
        <div>
          <label htmlFor="snap-file" className="label text-lg">STEM image file</label>
          <p id="snap-file-hint" className="hint mb-2">
            Accepted formats: PNG, JPEG, or WebP up to 5 MB. Higher resolution and good lighting improve extraction accuracy.
          </p>
          <input
            id="snap-file"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-describedby="snap-file-hint snap-paste-hint"
            className="field"
            onChange={(e) => void onFileChange(e.target.files?.[0] ?? null)}
          />
          <p id="snap-paste-hint" className="hint mt-2">
            Tip: You can also press Ctrl+V to paste a copied diagram or WhatsApp screenshot.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              ref={cameraBtnRef}
              type="button"
              className="btn btn-outline btn-sm"
              disabled={!cameraSupported}
              aria-describedby={!cameraSupported ? 'snap-cam-unsupported' : undefined}
              onClick={() => {
                if (cameraOpen) {
                  stopCamera()
                  announce('Camera closed.')
                } else {
                  void openGuidedCamera()
                }
              }}
            >
              {cameraOpen ? 'Close Camera' : 'Use Guided Camera'}
            </button>
            {!cameraSupported && (
              <span id="snap-cam-unsupported" className="hint">
                Camera is unavailable on this browser; use file upload or Ctrl+V paste.
              </span>
            )}
          </div>
          {cameraError && (
            <p role="alert" className="notice notice-warn mt-3">{cameraError}</p>
          )}
          {cameraOpen && (
            <div className="card-soft p-4 mt-3 space-y-3" role="region" aria-label="Guided camera preview">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full max-w-md rounded border border-[var(--line)] bg-black"
                aria-label="Live camera preview"
              />
              <canvas ref={canvasRef} hidden aria-hidden="true" />
              <p role="status" aria-live="polite" className="text-sm font-medium">
                {cameraStatus ? CAMERA_GUIDANCE[language][cameraStatus] : 'Checking camera lighting and focus…'}
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary btn-sm" onClick={captureFromCamera}>
                  Capture Photo
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    stopCamera()
                    announce('Camera closed.')
                    window.setTimeout(() => cameraBtnRef.current?.focus(), 0)
                  }}
                >
                  Close Camera
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="snap-lang" className="label">Output language</label>
            <select
              id="snap-lang"
              value={language}
              onChange={(e) => setLanguage(e.target.value as SnapLanguage)}
              className="field"
            >
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="hinglish">Hinglish</option>
              <option value="mr">Marathi</option>
            </select>
          </div>
          <div>
            <label htmlFor="snap-level" className="label">Reading level</label>
            <select
              id="snap-level"
              value={readingLevel}
              onChange={(e) => setReadingLevel(e.target.value as ReadingLevel)}
              className="field"
            >
              <option value="simple">Simple</option>
              <option value="standard">Standard</option>
              <option value="exam">Exam</option>
            </select>
          </div>
        </div>

        {clientWarning && (
          <p role="alert" className="notice notice-warn">{clientWarning}</p>
        )}
        {error && (
          <p role="alert" className="notice notice-err">{error}</p>
        )}

        <div className="flex flex-wrap gap-3">
          <button ref={analyzeBtnRef} type="submit" disabled={busy} aria-disabled={busy} className="btn btn-primary">
            {busy ? 'Analyzing image…' : 'Analyze image'}
          </button>
        </div>
      </form>

      {result && (
        <section aria-labelledby="snap-result-h" className="mt-8 space-y-6 max-w-4xl">
          <div className="atlas-panel p-5 sm:p-7 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <h2 id="snap-result-h" className="h2 !mb-0 mr-auto">{result.title}</h2>
              <span
                role="status"
                className={
                  result.verification_status === 'solver_verified'
                    ? 'badge badge-ok'
                    : 'badge badge-warn'
                }
              >
                {result.verification_status === 'solver_verified'
                  ? 'Verified by Deterministic STEM Solver'
                  : 'AI Vision Extracted — Verify with Teacher'}
              </span>
            </div>

            <p className="text-sm text-muted">{result.verification_note}</p>

            {result.quality_warning && (
              <p role="alert" className="notice notice-warn">{result.quality_warning.message}</p>
            )}

            {result.content_type === 'non_study_object' ? (
              <p role="status" aria-live="polite" className="notice notice-info">
                {result.orientation_message || result.plain_summary}
              </p>
            ) : result.content_type === 'textbook_text' ? (
              <div className="space-y-4">
                {result.extracted_text && (
                  <div className="space-y-1">
                    <h3 className="font-semibold">Extracted textbook text</h3>
                    <p className="leading-relaxed whitespace-pre-line">{result.extracted_text}</p>
                  </div>
                )}
                {result.concept_summary && (
                  <div className="space-y-1">
                    <h3 className="font-semibold">Concept summary</h3>
                    <p className="leading-relaxed">{result.concept_summary}</p>
                  </div>
                )}
                {result.socratic_question && (
                  <p role="status" className="notice notice-info">
                    <strong>Socratic check (no spoiler):</strong> {result.socratic_question}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <h3 className="font-semibold">Spoken summary</h3>
                <p className="leading-relaxed">{result.plain_summary}</p>
              </div>
            )}

            {result.spoken_equations.length > 0 && (
              <div className="space-y-2">
                <h3 className="font-semibold">Spoken equations</h3>
                <ul className="prose-list">
                  {result.spoken_equations.map((eq, i) => (
                    <li key={i}>
                      <span className="font-mono">{eq.raw}</span> — <span>{eq.spoken_text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap gap-3 pt-2">
              <button type="button" className="btn btn-outline btn-sm" onClick={onReadAloud}>
                Read Aloud
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={brailleBusy}
                onClick={() => void onDownloadBraille()}
              >
                {brailleBusy ? 'Preparing BRF…' : 'Download Braille (.brf)'}
              </button>
            </div>
          </div>

          {result.verified_solution && (
            <div className="atlas-panel p-5 sm:p-7 space-y-3" aria-labelledby="snap-sol-h">
              <h3 id="snap-sol-h" className="h2 !mb-0">Verified deterministic solution</h3>
              <p className="font-semibold">
                Answer: {result.verified_solution.answer} {result.verified_solution.units}
              </p>
              <p>{result.verified_solution.summary}</p>
              <ol className="list-decimal list-inside space-y-1 text-sm">
                {result.verified_solution.steps.map((st) => (
                  <li key={st.step}>
                    <strong>{st.title}:</strong> {st.detail}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {graphAnalysis && (
            <div className="atlas-panel p-5 sm:p-7 space-y-3" aria-labelledby="snap-graph-h">
              <h3 id="snap-graph-h" className="h2 !mb-0">Audio graph exploration</h3>
              <AudioGraphSonifyControls analysis={graphAnalysis} />
            </div>
          )}

          {result.diagram_nodes.length > 0 && (
            <div
              className="atlas-panel p-5 sm:p-7 space-y-3"
              aria-labelledby="snap-diag-h"
              tabIndex={0}
              onKeyDown={onDiagramKey}
            >
              <h3 id="snap-diag-h" className="h2 !mb-0">Keyboard spatial diagram explorer</h3>
              <p className="text-sm text-muted">
                Use Arrow Left/Up and Arrow Right/Down keys or the buttons below to inspect each component.
              </p>
              <div className="card-soft p-4 space-y-1" role="status" aria-live="polite">
                <p className="font-semibold">
                  Part {nodeIdx + 1} of {result.diagram_nodes.length}: {result.diagram_nodes[nodeIdx].label}
                </p>
                <p>Spatial position: {result.diagram_nodes[nodeIdx].spatial_position}</p>
                <p>Role: {result.diagram_nodes[nodeIdx].role}</p>
                {result.diagram_nodes[nodeIdx].connections.length > 0 && (
                  <p>Connected to: {result.diagram_nodes[nodeIdx].connections.join(', ')}</p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => moveNode(-1)}>
                  Previous part
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => moveNode(1)}>
                  Next part
                </button>
              </div>
            </div>
          )}

          {result.practice_question && (
            <div className="atlas-panel p-5 sm:p-7 space-y-3" aria-labelledby="snap-q-h">
              <h3 id="snap-q-h" className="h2 !mb-0">Extracted practice question (zero-spoiler)</h3>
              <p>{result.practice_question.prompt}</p>
              {result.practice_question.options.length > 0 && (
                <ul className="prose-list">
                  {result.practice_question.options.map((opt, idx) => (
                    <li key={idx}>{opt}</li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    setShowHint(true)
                    if (result.practice_question?.socratic_hint) announce(result.practice_question.socratic_hint)
                  }}
                >
                  Show Socratic hint
                </button>
                {result.practice_question.answer && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setShowAnswer((v) => !v)}
                  >
                    {showAnswer ? 'Hide answer & explanation' : 'Show answer & explanation'}
                  </button>
                )}
              </div>
              {showHint && result.practice_question.socratic_hint && (
                <p role="status" className="notice notice-info">
                  <strong>Hint (no spoiler):</strong> {result.practice_question.socratic_hint}
                </p>
              )}
              {showAnswer && result.practice_question.answer && (
                <div className="card-soft p-4 space-y-1">
                  <p className="font-semibold">Answer: {result.practice_question.answer}</p>
                  {result.practice_question.explanation && <p>{result.practice_question.explanation}</p>}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </>
  )
}
