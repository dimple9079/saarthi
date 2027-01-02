import { useEffect, useRef, useState } from 'react'
import type { OhmsLawLab, LabSnapshot } from '../lib/voice/ohmsLawLab'
import { playCauseEffectCue } from '../lib/voice/audioSonify'

export function OhmsLawLabPanel({ lab }: { lab: OhmsLawLab }) {
  const [snap, setSnap] = useState<LabSnapshot>(() => lab.getSnapshot())
  const [voltageInput, setVoltageInput] = useState(String(snap.voltage))
  const [resistanceInput, setResistanceInput] = useState(String(snap.resistance))
  const prevCurrentRef = useRef<number>(snap.current)

  useEffect(() => {
    return lab.subscribe((next) => {
      if (Math.abs(next.current - prevCurrentRef.current) > 1e-6) {
        playCauseEffectCue(next.current > prevCurrentRef.current ? 'up' : 'down')
        prevCurrentRef.current = next.current
      }
      setSnap(next)
      setVoltageInput(String(next.voltage))
      setResistanceInput(String(next.resistance))
    })
  }, [lab])

  return (
    <section aria-labelledby="ohms-lab-heading" className="my-8 card p-5 sm:p-6">
      <h2 id="ohms-lab-heading" className="h2">Interactive Lab: Ohm&apos;s Law (I = V / R)</h2>
      <p className="hint mb-3">
        Operate entirely by voice or keyboard. Voice examples: &ldquo;start Ohm&apos;s law experiment&rdquo;,
        &ldquo;set resistance to 10 ohms&rdquo;, &ldquo;set voltage to 20 volts&rdquo;, &ldquo;what changed&rdquo;,
        &ldquo;explain circuit components&rdquo;, &ldquo;pause&rdquo;, &ldquo;resume&rdquo;, or &ldquo;experiment repeat karo&rdquo;.
      </p>

      <div role="status" aria-live="polite" className="notice notice-info mb-4">
        <p className="font-semibold">
          Status: {snap.status}. Voltage: {snap.voltage} V. Resistance: {snap.resistance} Ω. Current: {snap.current} A.
        </p>
        {snap.lastMessage && <p className="mt-1">{snap.lastMessage}</p>}
      </div>

      <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="Ohm's Law experiment controls">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => lab.start('en')}>
          {snap.status === 'idle' ? 'Start experiment' : 'Restart experiment'}
        </button>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => (snap.status === 'paused' ? lab.resume('en') : lab.pause('en'))}
        >
          {snap.status === 'paused' ? 'Resume' : 'Pause'}
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => lab.describeComponents('en')}>
          Explain components
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => lab.compare('en')}>
          Compare observations
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => lab.startQuiz('en')}>
          Quick quiz
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 mb-4">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            lab.setVoltage(Number(voltageInput), 'en')
          }}
          className="flex flex-wrap items-end gap-2"
        >
          <div className="flex-1 min-w-[8rem]">
            <label htmlFor="lab-voltage" className="label">Voltage (V)</label>
            <input
              id="lab-voltage"
              type="number"
              step="any"
              value={voltageInput}
              onChange={(e) => setVoltageInput(e.target.value)}
              className="field"
            />
          </div>
          <button type="submit" className="btn btn-outline btn-sm">Apply voltage</button>
        </form>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            lab.setResistance(Number(resistanceInput), 'en')
          }}
          className="flex flex-wrap items-end gap-2"
        >
          <div className="flex-1 min-w-[8rem]">
            <label htmlFor="lab-resistance" className="label">Resistance (Ω)</label>
            <input
              id="lab-resistance"
              type="number"
              step="any"
              value={resistanceInput}
              onChange={(e) => setResistanceInput(e.target.value)}
              className="field"
            />
          </div>
          <button type="submit" className="btn btn-outline btn-sm">Apply resistance</button>
        </form>
      </div>

      {snap.observations.length > 0 && (
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Experiment observations">
          <table>
            <caption>Recorded observations</caption>
            <thead>
              <tr>
                <th scope="col">Step</th>
                <th scope="col">Voltage (V)</th>
                <th scope="col">Resistance (Ω)</th>
                <th scope="col">Current (A)</th>
                <th scope="col">Change</th>
              </tr>
            </thead>
            <tbody>
              {snap.observations.map((o) => (
                <tr key={o.step}>
                  <th scope="row">{o.step}</th>
                  <td>{o.voltage}</td>
                  <td>{o.resistance}</td>
                  <td>{o.current}</td>
                  <td>{o.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
