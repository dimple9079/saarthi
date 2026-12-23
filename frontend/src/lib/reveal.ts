import { useEffect } from 'react'

/**
 * Scroll-triggered entrance for elements marked data-reveal inside `root`. Purely visual: the content is in the DOM
 * and readable by screen readers at all times. Anything that receives focus is revealed at once, so a keyboard or
 * screen-reader user never lands on faded content. Disabled when the user prefers reduced motion.
 */
export function useScrollReveal(rootId: string, key: string) {
  useEffect(() => {
    const root = document.getElementById(rootId)
    if (!root || typeof IntersectionObserver === 'undefined') return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    document.documentElement.classList.add('reveal-on')
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-visible'); io.unobserve(e.target) }
    }, { rootMargin: '0px 0px -6% 0px' })
    const scan = () => root.querySelectorAll('[data-reveal]:not(.is-visible)').forEach((el) => io.observe(el))
    scan()
    const mo = new MutationObserver(scan)
    mo.observe(root, { childList: true, subtree: true })
    const onFocus = (e: FocusEvent) => (e.target as Element | null)?.closest?.('[data-reveal]')?.classList.add('is-visible')
    root.addEventListener('focusin', onFocus)
    return () => { io.disconnect(); mo.disconnect(); root.removeEventListener('focusin', onFocus) }
  }, [rootId, key])
}
