/**
 * Voice-first Scientific Diagram Explorer engine.
 *
 * Pure state machine + grounded command handler (no fabricated explanations, no LLM dependency).
 */
import type { DiagramComponent, ScientificDiagram } from './diagramData'

export interface DiagramSnapshot {
  isOpen: boolean
  activeIndex: number // -1 means overview
  activeComponent: DiagramComponent | null
  lastMessage: string
}

type Listener = (snap: DiagramSnapshot) => void

export class DiagramExplorer {
  readonly diagram: ScientificDiagram
  private isOpen = false
  private activeIndex = -1
  private lastMessage = ''
  private listeners = new Set<Listener>()

  constructor(diagram: ScientificDiagram) {
    this.diagram = diagram
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  getSnapshot(): DiagramSnapshot {
    return {
      isOpen: this.isOpen,
      activeIndex: this.activeIndex,
      activeComponent: this.activeIndex >= 0 ? this.diagram.components[this.activeIndex] ?? null : null,
      lastMessage: this.lastMessage,
    }
  }

  private emit(msg: string): string {
    this.lastMessage = msg
    const snap = this.getSnapshot()
    for (const l of this.listeners) l(snap)
    return msg
  }

  private findById(id: string): DiagramComponent | undefined {
    return this.diagram.components.find((c) => c.id === id)
  }

  open(): string {
    this.isOpen = true
    this.activeIndex = -1
    return this.emit(
      `Opened ${this.diagram.title} diagram with ${this.diagram.components.length} components. ${this.diagram.overview}`,
    )
  }

  overview(): string {
    this.isOpen = true
    this.activeIndex = -1
    return this.emit(`${this.diagram.title} overview: ${this.diagram.overview}`)
  }

  count(): string {
    const names = this.diagram.components.map((c) => `${c.number}. ${c.label}`).join('; ')
    return this.emit(
      `This diagram has ${this.diagram.components.length} components: ${names}.`,
    )
  }

  private describe(c: DiagramComponent): string {
    return `Part ${c.number} of ${this.diagram.components.length}: ${c.label} (braille label: ${c.brailleLabel}). ${c.description}`
  }

  next(): string {
    this.isOpen = true
    const total = this.diagram.components.length
    if (total === 0) return this.emit('This diagram has no components.')
    if (this.activeIndex >= total - 1) {
      return this.emit(
        `You are on the last component: ${this.diagram.components[total - 1].label}. Say "previous part" or "overview" to explore further.`,
      )
    }
    this.activeIndex += 1
    return this.emit(this.describe(this.diagram.components[this.activeIndex]))
  }

  previous(): string {
    this.isOpen = true
    if (this.activeIndex <= 0) {
      this.activeIndex = -1
      return this.emit(`Returned to ${this.diagram.title} overview. ${this.diagram.overview}`)
    }
    this.activeIndex -= 1
    return this.emit(this.describe(this.diagram.components[this.activeIndex]))
  }

  selectByNumber(num: number): string {
    this.isOpen = true
    const idx = this.diagram.components.findIndex((c) => c.number === num)
    if (idx < 0) {
      return this.emit(
        `There is no part number ${num} in the ${this.diagram.title} diagram. Valid numbers are 1 to ${this.diagram.components.length}.`,
      )
    }
    this.activeIndex = idx
    return this.emit(this.describe(this.diagram.components[idx]))
  }

  findComponent(query: string): DiagramComponent | null {
    const q = query.trim().toLowerCase()
    if (!q) return null
    return (
      this.diagram.components.find((c) => c.label.toLowerCase() === q || c.brailleLabel.toLowerCase() === q)
      ?? this.diagram.components.find((c) => c.aliases.some((a) => q.includes(a) || a.includes(q)))
      ?? null
    )
  }

  selectByName(query: string): string {
    const found = this.findComponent(query)
    if (!found) {
      const names = this.diagram.components.map((c) => c.label).join(', ')
      return this.emit(
        `I could not find "${query.trim()}" in the ${this.diagram.title} diagram. Available parts are: ${names}.`,
      )
    }
    this.isOpen = true
    this.activeIndex = found.number - 1
    return this.emit(this.describe(found))
  }

  where(): string {
    const c = this.getSnapshot().activeComponent
    if (!c) return this.emit(this.diagram.spatialRelationships.join(' '))
    return this.emit(`${c.label} location: ${c.location}`)
  }

  explainFunction(): string {
    const c = this.getSnapshot().activeComponent
    if (!c) {
      return this.emit(`Objective: ${this.diagram.objective} Select a component first to hear its specific function.`)
    }
    return this.emit(`${c.label} function: ${c.functionText}`)
  }

  connections(): string {
    const c = this.getSnapshot().activeComponent
    if (!c) {
      return this.emit('Select a component first to hear what it connects to, or say "trace flow step by step".')
    }
    const labels = c.connections
      .map((id) => this.findById(id)?.label)
      .filter((x): x is string => Boolean(x))
    return this.emit(`${c.label} is connected to: ${labels.join(', ')}.`)
  }

  traceFlow(): string {
    this.isOpen = true
    return this.emit(`${this.diagram.title} step-by-step flow: ${this.diagram.flowSteps.join(' ')}`)
  }

  compare(rawA: string, rawB: string): string {
    const a = this.findComponent(rawA)
    const b = this.findComponent(rawB)
    if (!a || !b) {
      const missing = !a ? rawA.trim() : rawB.trim()
      const names = this.diagram.components.map((c) => c.label).join(', ')
      return this.emit(
        `I could not find "${missing}" in the ${this.diagram.title} diagram. You can compare any of: ${names}.`,
      )
    }
    return this.emit(
      `Comparing ${a.label} and ${b.label}. ${a.label} (${a.brailleLabel}): ${a.functionText} Location: ${a.location} ${b.label} (${b.brailleLabel}): ${b.functionText} Location: ${b.location}`,
    )
  }

  repeat(): string {
    return this.emit(this.lastMessage || this.overview())
  }

  explainRegion(region: 'left' | 'right' | 'top' | 'bottom'): string {
    this.isOpen = true
    const matches = this.diagram.components.filter((c) => c.location.toLowerCase().includes(region))
    if (matches.length === 0) {
      return this.emit(`No components are explicitly labelled in the ${region} region of ${this.diagram.title}. ${this.diagram.spatialRelationships.join(' ')}`)
    }
    const summary = matches.map((c) => `${c.label} (${c.brailleLabel}): ${c.location}`).join(' ')
    return this.emit(`${region.charAt(0).toUpperCase() + region.slice(1)} region of ${this.diagram.title}: ${summary}`)
  }

  explainSpatialNeighbor(direction: 'above' | 'below'): string {
    this.isOpen = true
    const rel = this.diagram.spatialRelationships.filter((s) => s.toLowerCase().includes(direction))
    if (rel.length === 0) {
      return this.emit(`Spatial relationships in ${this.diagram.title}: ${this.diagram.spatialRelationships.join(' ')}`)
    }
    return this.emit(rel.join(' '))
  }

  /** Handle natural English/Hindi/Hinglish diagram commands; returns null if not a diagram command. */
  handleCommand(raw: string): string | null {
    const text = raw.trim().toLowerCase().replace(/[.!?।,]+$/g, '')
    if (!text) return null

    if (/^(?:diagram kholo|open diagram|show diagram|start diagram)$/.test(text)) return this.open()
    if (/kitne parts|how many (?:parts|components)|list (?:parts|components)|component count/.test(text)) return this.count()
    if (/agla (?:component|part)|next (?:component|part)/.test(text)) return this.next()
    if (/pichla (?:component|part)|previous (?:component|part)/.test(text)) return this.previous()
    if (/poora diagram|full diagram|overview|dobara explain|diagram summary/.test(text)) return this.overview()
    if (/step by step|trace (?:the )?flow|connection ko step by step|electron flow explain/.test(text)) return this.traceFlow()

    const regionMatch = text.match(/(?:explain|describe|read)?\s*(?:the\s+)?(left|right|top|bottom)\s+(?:region|side|area|half)/i)
    if (regionMatch) return this.explainRegion(regionMatch[1].toLowerCase() as 'left' | 'right' | 'top' | 'bottom')
    if (/\babove\b|\bupar\b/.test(text)) return this.explainSpatialNeighbor('above')
    if (/\bbelow\b|\bneeche\b/.test(text)) return this.explainSpatialNeighbor('below')

    const numMatch = text.match(/(?:part|component)\s*(?:number\s*)?(\d+)/i)
    if (numMatch) return this.selectByNumber(Number(numMatch[1]))

    const diffMatch = text.match(/(?:mujhe\s+)?(.+?)\s+(?:aur|and|vs\.?|versus)\s+(.+?)\s+(?:ka difference|difference|compare|mein antar)/i)
      ?? text.match(/^compare\s+(.+?)\s+(?:and|with|vs\.?)\s+(.+)$/i)
    if (diffMatch) return this.compare(diffMatch[1], diffMatch[2])

    if (/kahan located|where is|location|kahan hai/.test(text)) return this.where()
    if (/function|kaam kya|what does it do|iska function/.test(text)) return this.explainFunction()
    if (/connected|kis component se|connections/.test(text)) return this.connections()
    if (/^(?:repeat|dobara)$/.test(text)) return this.repeat()

    return null
  }
}
