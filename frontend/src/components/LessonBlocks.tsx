import type { Block } from '../lib/types'
import { analyzeGraph, fmtNum } from '../lib/voice/graphAnalysis'
import { AudioGraphSonifyControls } from './AudioGraphSonifyControls'
import { parseMathExpression } from '../lib/voice/mathExpression'

const NOTE_LABEL = { syllabus: 'Syllabus note', common_mistake: 'Common mistake', tip: 'Tip' } as const

/** Negative numbers use the true minus sign (U+2212), which screen readers read as "minus" rather than "dash". */
const cellText = (v: string | number) => (typeof v === 'number' ? (v < 0 ? `−${-v}` : String(v)) : v.replace(/^-(?=\d)/, '−'))

function DataTable({ caption, columns, rows, rowHeaders = true }: { caption: string; columns: string[]; rows: (string | number)[][]; rowHeaders?: boolean }) {
  return (
    <div className="table-wrap my-4" tabIndex={0} role="region" aria-label={`Table: ${caption}`}>
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((cell, j) =>
                j === 0 && rowHeaders ? (
                  <th key={j} scope="row" className="font-semibold">
                    {cell}
                  </th>
                ) : (
                  <td key={j} className="tabular-nums">
                    {cellText(cell)}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function LessonBlock({ block, id }: { block: Block; id: string }) {
  switch (block.type) {
    case 'text':
      return (
        <section className="my-6">
          <h3 id={id} tabIndex={-1} className="h3 scroll-mt-6">{block.heading}</h3>
          {block.paragraphs.map((p, i) => (
            <p key={i} className="mb-3">{p}</p>
          ))}
        </section>
      )
    case 'definition':
      return (
        <section className="my-6 border-l-[6px] border-[var(--accent)] pl-5">
          <h3 id={id} tabIndex={-1} className="h3 scroll-mt-6">Definition: {block.term}</h3>
          <p>{block.definition}</p>
        </section>
      )
    case 'equation': {
      const parsed = parseMathExpression(block.notation, block.spoken)
      return (
        <section className="my-6 card p-5 sm:p-6">
          <h3 id={id} tabIndex={-1} className="h3 scroll-mt-6">Equation: {block.label}</h3>
          <p className="my-3 rounded-2xl bg-[var(--bg-2)] px-4 py-4 text-center">
            <span className="font-semibold sr-only sm:not-sr-only sm:block sm:text-left text-xs uppercase tracking-[.14em] text-muted mb-1">Notation: </span>
            <span className="font-serif text-2xl sm:text-3xl break-words" lang="en">{block.notation}</span>
          </p>
          <p className="mb-3 border-l-[6px] border-[var(--accent)] pl-4">
            <span className="font-semibold">Read as: </span>
            {block.spoken}
          </p>
          {block.braille_maths && (
            <p className="mb-3 text-sm">
              <span className="font-semibold">Braille maths: </span>
              <code className="font-mono break-words">{block.braille_maths}</code>
            </p>
          )}
          <p className="hint mb-3">
            {parsed.supported
              ? 'Voice navigation ready: say “read the equation”, “go inside”, “enter numerator”, “enter exponent”, “next component”, “where am I”, or “go out”.'
              : `Structured voice navigation unavailable (${parsed.reason}). Spoken summary remains available above.`}
          </p>
          {block.variables.length > 0 && (
            <>
              <h4 className="font-bold mt-3 mb-1">Where</h4>
              <ul className="list-disc pl-6 mb-2">
                {block.variables.map((v) => (
                  <li key={v.symbol}>
                    {v.spoken} is the {v.meaning}
                    {v.unit ? `, measured in ${v.unit}` : ''}.
                  </li>
                ))}
              </ul>
            </>
          )}
          {block.conditions && <p className="mb-1"><span className="font-semibold">Valid when: </span>{block.conditions}</p>}
          {block.explanation && <p>{block.explanation}</p>}
        </section>
      )
    }
    case 'graph': {
      const analysis = analyzeGraph(block)
      return (
        <section className="my-6 card p-5 sm:p-6">
          <h3 id={id} tabIndex={-1} className="h3 scroll-mt-6">Graph: {block.title}</h3>
          <p className="text-muted mb-2">This graph is described in words and as a data table. Voice commands: say “explain this graph”, “describe the axes”, “read the next point”, “find the maximum”, or “what is the slope here”.</p>
          {analysis.supported && analysis.extrema && (
            <p className="hint mb-3">
              Audio analysis ready: {analysis.points.length} plotted points, {analysis.xLabel} from {fmtNum(analysis.xRange![0])} to {fmtNum(analysis.xRange![1])} {analysis.xUnit}, maximum {fmtNum(analysis.extrema.globalMax[0].y)} {analysis.yUnit}, minimum {fmtNum(analysis.extrema.globalMin[0].y)} {analysis.yUnit}.
            </p>
          )}
          <AudioGraphSonifyControls analysis={analysis} />
          <dl className="mb-2">
            <dt className="font-semibold">Horizontal axis</dt>
            <dd className="ml-4 mb-2 text-muted">{block.x_axis.label}, in {block.x_axis.unit}</dd>
            <dt className="font-semibold">Vertical axis</dt>
            <dd className="ml-4 mb-2 text-muted">{block.y_axis.label}, in {block.y_axis.unit}</dd>
            <dt className="font-semibold">Shape</dt>
            <dd className="ml-4 mb-2 text-muted">{block.shape}</dd>
          </dl>
          <h4 className="font-bold mt-3 mb-1">Key points</h4>
          <ul className="list-disc pl-6 mb-2">{block.key_points.map((k, i) => <li key={i}>{k}</li>)}</ul>
          <h4 className="font-bold mt-3 mb-1">What the graph tells us</h4>
          <ul className="list-disc pl-6 mb-2">{block.interpretation.map((k, i) => <li key={i}>{k}</li>)}</ul>
          {block.data_table && <DataTable caption={`Data points for: ${block.title}`} columns={block.data_table.columns} rows={block.data_table.rows} />}
        </section>
      )
    }
    case 'worked_example':
      return (
        <section className="my-6 card p-5 sm:p-6">
          <h3 id={id} tabIndex={-1} className="h3 scroll-mt-6">Worked example: {block.title}</h3>
          <p className="mb-2"><span className="font-semibold">Problem: </span>{block.problem}</p>
          <h4 className="font-bold mt-3 mb-1">Solution steps</h4>
          <ol className="list-decimal pl-6 mb-2">{block.steps.map((s, i) => <li key={i} className="mb-1">{s}</li>)}</ol>
          <p className="notice notice-ok"><span className="font-semibold">Answer: </span>{block.answer}</p>
        </section>
      )
    case 'table':
      return (
        <section className="my-6">
          <h3 id={id} tabIndex={-1} className="h3 scroll-mt-6">{block.caption}</h3>
          <p className="mb-1"><span className="font-semibold">Summary: </span>{block.spoken_summary}</p>
          <DataTable caption={block.caption} columns={block.columns} rows={block.rows} rowHeaders={block.row_headers} />
        </section>
      )
    case 'matrix': {
      const cols = block.rows[0]?.length ?? 0
      return (
        <section className="my-6 card p-5 sm:p-6">
          <h3 id={id} tabIndex={-1} className="h3 scroll-mt-6">Matrix {block.name}</h3>
          <p className="mb-2"><span className="font-semibold">Read as: </span>{block.spoken}</p>
          <DataTable
            caption={`Matrix ${block.name}, ${block.rows.length} by ${cols}`}
            columns={['Row', ...Array.from({ length: cols }, (_, j) => `Column ${j + 1}`)]}
            rows={block.rows.map((r, i) => [`Row ${i + 1}`, ...r])}
          />
          {block.note && <p>{block.note}</p>}
        </section>
      )
    }
    case 'key_points':
      return (
        <section className="my-6 border-l-[6px] border-[var(--accent)] pl-5">
          <h3 id={id} tabIndex={-1} className="h3 scroll-mt-6">Key points to remember</h3>
          <ul className="prose-list">{block.items.map((k, i) => <li key={i}>{k}</li>)}</ul>
        </section>
      )
    case 'note':
      return (
        <aside role="note" aria-labelledby={id} className="my-6 rounded-2xl border-2 border-dashed border-[var(--line)] p-4 bg-[var(--warn-bg)]">
          <h3 id={id} tabIndex={-1} className="h3 scroll-mt-6">{NOTE_LABEL[block.kind]}</h3>
          <p>{block.body}</p>
        </aside>
      )
    default:
      return null
  }
}

/** The visible heading text of a block, used for the "On this page" outline. Mirrors the headings rendered above. */
export function blockHeading(block: Block): string {
  switch (block.type) {
    case 'text': return block.heading
    case 'definition': return `Definition: ${block.term}`
    case 'equation': return `Equation: ${block.label}`
    case 'graph': return `Graph: ${block.title}`
    case 'worked_example': return `Worked example: ${block.title}`
    case 'table': return block.caption
    case 'matrix': return `Matrix ${block.name}`
    case 'key_points': return 'Key points to remember'
    case 'note': return NOTE_LABEL[block.kind]
    default: return ''
  }
}
