import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

type Politeness = 'polite' | 'assertive'
const AnnouncerContext = createContext<(msg: string, politeness?: Politeness) => void>(() => {})

/** Global live regions for screen-reader announcements of dynamic results and errors. */
export function AnnouncerProvider({ children }: { children: ReactNode }) {
  const [polite, setPolite] = useState('')
  const [assertive, setAssertive] = useState('')
  const announce = useCallback((msg: string, politeness: Politeness = 'polite') => {
    const set = politeness === 'assertive' ? setAssertive : setPolite
    set('')
    // Clearing first ensures repeated identical messages are re-announced.
    window.setTimeout(() => set(msg), 50)
  }, [])
  return (
    <AnnouncerContext.Provider value={announce}>
      {children}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="announcer">{polite}</div>
      <div className="sr-only" role="alert" aria-live="assertive" aria-atomic="true">{assertive}</div>
    </AnnouncerContext.Provider>
  )
}

export const useAnnounce = () => useContext(AnnouncerContext)

/** Page heading that receives focus on navigation and sets the document title. */
export function PageHeading({ children, title }: { children: ReactNode; title: string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    document.title = `${title} | SAARTHI`
    ref.current?.focus()
  }, [title])
  return (
    <h1 ref={ref} tabIndex={-1} className="text-3xl font-bold text-ink mb-4">
      {children}
    </h1>
  )
}
