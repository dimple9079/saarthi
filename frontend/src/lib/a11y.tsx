import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

type Politeness = 'polite' | 'assertive'
const AnnouncerContext = createContext<(msg: string, politeness?: Politeness) => void>(() => {})

/** Global live regions for screen-reader announcements of dynamic results and errors. */
export function AnnouncerProvider({ children }: { children: ReactNode }) {
  const [polite, setPolite] = useState<{ id: number; msg: string }>({ id: 0, msg: '' })
  const [assertive, setAssertive] = useState<{ id: number; msg: string }>({ id: 0, msg: '' })
  const timersRef = useRef<number[]>([])
  useEffect(() => () => {
    for (const id of timersRef.current) window.clearTimeout(id)
    timersRef.current = []
  }, [])
  const announce = useCallback((msg: string, politeness: Politeness = 'polite') => {
    const set = politeness === 'assertive' ? setAssertive : setPolite
    set((p) => ({ id: p.id, msg: '' }))
    // Clearing first ensures repeated identical messages are re-announced. Each message is inserted as a NEW
    // element (keyed paragraph): Orca's Chromium support ignores live-region additions that are bare text nodes.
    const timerId = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((id) => id !== timerId)
      set((p) => ({ id: p.id + 1, msg }))
    }, 50)
    timersRef.current.push(timerId)
  }, [])
  return (
    <AnnouncerContext.Provider value={announce}>
      {children}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="announcer">{polite.msg && <p key={polite.id}>{polite.msg}</p>}</div>
      <div className="sr-only" role="alert" aria-live="assertive" aria-atomic="true">{assertive.msg && <p key={assertive.id}>{assertive.msg}</p>}</div>
    </AnnouncerContext.Provider>
  )
}

export const useAnnounce = () => useContext(AnnouncerContext)

/** Page heading that receives focus on navigation and sets the document title. */
export function PageHeading({ children, title, eyebrow, size = 'md' }: { children: ReactNode; title: string; eyebrow?: ReactNode; size?: 'md' | 'xl' }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    document.title = `${title} | SAARTHI`
    ref.current?.focus()
  }, [title])
  const cls = size === 'xl' ? 'text-[clamp(2.4rem,7vw,5.25rem)]' : 'text-[clamp(1.9rem,4.6vw,3.1rem)]'
  return (
    <div className="atlas-page-heading mb-5">
      {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
      <h1 ref={ref} tabIndex={-1} className={`display ${cls} text-ink break-words`}>
        {children}
      </h1>
    </div>
  )
}
