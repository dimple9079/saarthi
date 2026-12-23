/** Decorative inline icons. Always aria-hidden: every control that uses one also has a visible text label. */
type P = { className?: string; size?: number }
const base = (size = 18) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true, focusable: false })

export const ArrowUpRight = ({ className, size }: P) => <svg {...base(size)} className={className}><path d="M7 17 17 7M8 7h9v9" /></svg>
export const ArrowRight = ({ className, size }: P) => <svg {...base(size)} className={className}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
export const ArrowLeft = ({ className, size }: P) => <svg {...base(size)} className={className}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
export const Mic = ({ className, size }: P) => <svg {...base(size)} className={className}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
export const Sun = ({ className, size }: P) => <svg {...base(size)} className={className}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
export const Moon = ({ className, size }: P) => <svg {...base(size)} className={className}><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" /></svg>
export const MenuIcon = ({ className, size }: P) => <svg {...base(size)} className={className}><path d="M4 7h16M4 12h16M4 17h16" /></svg>
export const Close = ({ className, size }: P) => <svg {...base(size)} className={className}><path d="M6 6l12 12M18 6 6 18" /></svg>
export const Check = ({ className, size }: P) => <svg {...base(size)} className={className}><path d="m5 12 5 5 9-10" /></svg>
export const Download = ({ className, size }: P) => <svg {...base(size)} className={className}><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>

/** Four-point sparkle from the reference, purely decorative. */
export const Sparkle = ({ className, size = 28 }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={className}>
    <path d="M12 1c.6 5.6 2.4 8.4 11 11-8.6 2.6-10.4 5.4-11 11-.6-5.6-2.4-8.4-11-11 8.6-2.6 10.4-5.4 11-11Z" fill="var(--accent)" />
  </svg>
)

/** SAARTHI mark: a guiding path (chevron) with the learner as a dot. */
export const Logo = ({ size = 34 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
    <rect x="1" y="1" width="38" height="38" rx="12" fill="var(--ink)" />
    <path d="M10 29 20 11l10 18" fill="none" stroke="var(--bg)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="20" cy="24.5" r="3.4" fill="var(--accent)" />
  </svg>
)
