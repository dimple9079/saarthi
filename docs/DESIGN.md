# SAARTHI visual design (Dec 2026)

The visual direction follows two references the project owner chose: a warm cream "InteractUp" style (capsule header,
extra-wide display type, orange italic serif accent, orange pills with a hard offset shadow) and a dark "BriefReady"
style (charcoal surfaces, perforated "ticket" cards with an orange tab). Both themes ship; the toggle stores only a
display preference (`saarthi-theme` in localStorage). No session or account data is stored in the browser.

## Tokens (src/index.css)
- Light: bg #F4EEE3, surface #FBF8F2, ink #15130F, muted #4A453C, accent #E85A1C (ink text on it, 5.2:1),
  accent text #A83C0B (5.5:1 on cream).
- Dark: bg #161412, surface #201D19, text #F2EBDD, accent #F2713A (dark ink text on it).
- Type: Archivo Variable (wdth 125, 900) for display, Instrument Sans for body, Instrument Serif italic for accents.
  Self-hosted via @fontsource; no external font requests.

## Motion rules
- Page enter, card reveal on scroll and result "pop-in" use transform only. Text never fades, so contrast holds in
  every frame and automated checks see the real colours.
- `prefers-reduced-motion: reduce` turns off all animations and transitions; scroll reveal is skipped entirely.
- Content revealed on scroll also reveals on focus, so keyboard and screen-reader users never meet hidden content.
- Decorative shapes are aria-hidden, pointer-events none, hidden below md.

## Accessibility notes
- Focus: 3px ink/cream ring with gap on controls. Headings that receive script focus (route change, results) show
  a quiet accent bar instead of the full ring, as they are not controls.
- Mobile menu is a native modal `<dialog>`: Escape closes, focus returns to the Menu button, background is inert.
- Topic "On this page" outline is built from the lesson's own headings; links move focus to the heading and do not
  change the URL hash (the hosted preview uses hash routes).
- Pill-styled download links remain native links (`DownloadLink`).

## What is tested (automated, Chromium)
- `e2e/design.spec.ts`: 9 pages x 5 widths (375, 768, 1024, 1280, 1440) x 2 themes with no horizontal overflow and
  no axe violations (WCAG 2.1 A/AA + best practice); mobile menu keyboard behaviour; theme persistence; no running
  animations under reduced motion; outline jump links move focus.
- The existing 20 journey tests still pass.

## Not tested
- NVDA + Chrome and TalkBack + Android were not available in the build sandbox and have not been run on this
  redesign. No blind-student validation of the redesign has taken place. This is not a WCAG conformance claim.
