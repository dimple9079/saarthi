import { useEffect, useState } from 'react'
import type { DiagramExplorer, DiagramSnapshot } from '../lib/voice/diagramExplorer'

export function DiagramExplorerPanel({
  explorer,
  onSpeak,
}: {
  explorer: DiagramExplorer
  onSpeak?: (text: string) => void
}) {
  const [snap, setSnap] = useState<DiagramSnapshot>(() => explorer.getSnapshot())

  useEffect(() => {
    return explorer.subscribe((next) => setSnap(next))
  }, [explorer])

  const run = (msg: string) => {
    onSpeak?.(msg)
  }

  return (
    <section aria-labelledby="diagram-explorer-heading" className="my-8 card p-5 sm:p-6">
      <h2 id="diagram-explorer-heading" className="h2">
        Scientific Diagram Explorer: {explorer.diagram.title}
      </h2>
      <p className="hint mb-3">
        Explore all {explorer.diagram.components.length} components by keyboard, screen reader, or voice.
        Voice examples: &ldquo;diagram kholo&rdquo;, &ldquo;is diagram mein kitne parts hain&rdquo;,
        &ldquo;agla component batao&rdquo;, &ldquo;part number 2 explain karo&rdquo;,
        &ldquo;ye component kahan located hai&rdquo;, &ldquo;iska function kya hai&rdquo;,
        &ldquo;ye kis component se connected hai&rdquo;, or &ldquo;connection ko step by step samjhao&rdquo;.
      </p>

      <div role="status" aria-live="polite" className="notice notice-info mb-4">
        <p className="font-semibold">
          {snap.activeComponent
            ? `Selected: Part ${snap.activeComponent.number} of ${explorer.diagram.components.length} — ${snap.activeComponent.label} (${snap.activeComponent.brailleLabel})`
            : `Overview (${explorer.diagram.components.length} components)`}
        </p>
        <p className="mt-1">{snap.lastMessage || explorer.diagram.overview}</p>
      </div>

      <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="Diagram navigation controls">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => run(explorer.overview())}>
          Overview
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => run(explorer.previous())}>
          Previous part
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => run(explorer.next())}>
          Next part
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => run(explorer.where())}>
          Where located
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => run(explorer.explainFunction())}>
          Function
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => run(explorer.connections())}>
          Connections
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => run(explorer.traceFlow())}>
          Step-by-step flow
        </button>
      </div>

      <ol className="grid gap-2 sm:grid-cols-2" aria-label={`${explorer.diagram.title} components`}>
        {explorer.diagram.components.map((c) => {
          const selected = snap.activeComponent?.id === c.id
          return (
            <li key={c.id}>
              <button
                type="button"
                aria-pressed={selected}
                aria-current={selected ? 'true' : undefined}
                onClick={() => run(explorer.selectByNumber(c.number))}
                className={`btn btn-sm w-full !justify-start text-left ${selected ? 'btn-primary' : 'btn-outline'}`}
              >
                <span>
                  Part {c.number}: {c.label} ({c.brailleLabel}){selected ? ' — selected' : ''}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      <p className="hint mt-4">{explorer.diagram.sourceNote}</p>
    </section>
  )
}
