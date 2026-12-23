import type { Block } from '../lib/types'

const NOTE_LABEL = { syllabus: 'Syllabus note', common_mistake: 'Common mistake', tip: 'Tip' } as const

/** Negative numbers use the true minus sign (U+2212), which screen readers read as "minus" rather than "dash". */
const cellText = (v: string | number) => (typeof v === 'number' ? (v < 0 ? `−${-v}` : String(v)) : v.replace(/^-(?=\d)/, '−'))

function DataTable({ caption, columns, rows, rowHeaders = true }: { caption: string; columns: string[]; rows: (string | number)[][]; rowHeaders?: boolean }) {
  return (
    <div className="overflow-x-auto my-3">
      <table className="border-collapse border-2 border-gray-600 bg-white">
        <caption className="text-left font-semibold mb-1">{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c} scope="col" className="border border-gray-600 px-3 py-1 text-left bg-gray-100">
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
                  <th key={j} scope="row" className="border border-gray-600 px-3 py-1 text-left bg-gray-50">
                    {cell}
                  </th>
                ) : (
                  <td key={j} className="border border-gray-600 px-3 py-1">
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
          <h3 id={id} className="text-xl font-semibold mb-2">{block.heading}</h3>
          {block.paragraphs.map((p, i) => (
            <p key={i} className="mb-3">{p}</p>
          ))}
        </section>
      )
    case 'definition':
      return (
        <section className="my-6 border-l-4 border-brand pl-4">
          <h3 id={id} className="text-xl font-semibold">Definition: {block.term}</h3>
          <p>{block.definition}</p>
        </section>
      )
    case 'equation':
      return (
        <section className="my-6 border-2 border-gray-400 rounded p-4 bg-white">
          <h3 id={id} className="text-xl font-semibold mb-2">Equation: {block.label}</h3>
          <p className="mb-1">
            <span className="font-semibold">Notation: </span>
            <span className="font-mono text-xl sm:text-2xl break-words" lang="en">{block.notation}</span>
          </p>
          <p className="mb-2">
            <span className="font-semibold">Read as: </span>
            {block.spoken}
          </p>
          {block.variables.length > 0 && (
            <>
              <h4 className="font-semibold">Where</h4>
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
    case 'graph':
      return (
        <section className="my-6 border-2 border-gray-400 rounded p-4 bg-white">
          <h3 id={id} className="text-xl font-semibold mb-2">Graph: {block.title}</h3>
          <p className="text-muted mb-2">This graph is described in words and as a data table.</p>
          <dl className="mb-2">
            <dt className="font-semibold">Horizontal axis</dt>
            <dd className="ml-4 mb-1">{block.x_axis.label}, in {block.x_axis.unit}</dd>
            <dt className="font-semibold">Vertical axis</dt>
            <dd className="ml-4 mb-1">{block.y_axis.label}, in {block.y_axis.unit}</dd>
            <dt className="font-semibold">Shape</dt>
            <dd className="ml-4 mb-1">{block.shape}</dd>
          </dl>
          <h4 className="font-semibold">Key points</h4>
          <ul className="list-disc pl-6 mb-2">{block.key_points.map((k, i) => <li key={i}>{k}</li>)}</ul>
          <h4 className="font-semibold">What the graph tells us</h4>
          <ul className="list-disc pl-6 mb-2">{block.interpretation.map((k, i) => <li key={i}>{k}</li>)}</ul>
          {block.data_table && <DataTable caption={`Data points for: ${block.title}`} columns={block.data_table.columns} rows={block.data_table.rows} />}
        </section>
      )
    case 'worked_example':
      return (
        <section className="my-6 border-2 border-gray-400 rounded p-4 bg-white">
          <h3 id={id} className="text-xl font-semibold mb-2">Worked example: {block.title}</h3>
          <p className="mb-2"><span className="font-semibold">Problem: </span>{block.problem}</p>
          <h4 className="font-semibold">Solution steps</h4>
          <ol className="list-decimal pl-6 mb-2">{block.steps.map((s, i) => <li key={i} className="mb-1">{s}</li>)}</ol>
          <p><span className="font-semibold">Answer: </span>{block.answer}</p>
        </section>
      )
    case 'table':
      return (
        <section className="my-6">
          <h3 id={id} className="text-xl font-semibold mb-1">{block.caption}</h3>
          <p className="mb-1"><span className="font-semibold">Summary: </span>{block.spoken_summary}</p>
          <DataTable caption={block.caption} columns={block.columns} rows={block.rows} rowHeaders={block.row_headers} />
        </section>
      )
    case 'matrix': {
      const cols = block.rows[0]?.length ?? 0
      return (
        <section className="my-6 border-2 border-gray-400 rounded p-4 bg-white">
          <h3 id={id} className="text-xl font-semibold mb-2">Matrix {block.name}</h3>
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
        <section className="my-6 border-l-4 border-brand pl-4">
          <h3 id={id} className="text-xl font-semibold mb-2">Key points to remember</h3>
          <ul className="list-disc pl-6">{block.items.map((k, i) => <li key={i}>{k}</li>)}</ul>
        </section>
      )
    case 'note':
      return (
        <aside role="note" aria-labelledby={id} className="my-6 border-2 border-dashed border-gray-600 rounded p-3 bg-amber-50">
          <h3 id={id} className="font-semibold">{NOTE_LABEL[block.kind]}</h3>
          <p>{block.body}</p>
        </aside>
      )
    default:
      return null
  }
}
