import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DiagramExplorerPanel } from './DiagramExplorerPanel'
import { DANIELL_CELL_DIAGRAM, getDiagramForTopic } from '../lib/voice/diagramData'
import { DiagramExplorer } from '../lib/voice/diagramExplorer'

describe('DiagramExplorerPanel curriculum gating & accessible controls', () => {
  afterEach(() => cleanup())

  it('matches only Daniell cell / electrochemical cell topics and never unrelated or review-gated chapters', () => {
    // Eligible Daniell cell records (from backend/app/seed/content/chemistry.py)
    expect(getDiagramForTopic('electrochemical-cells')?.id).toBe('daniell-cell')
    expect(getDiagramForTopic('Electrochemical cells')?.id).toBe('daniell-cell')
    expect(getDiagramForTopic('cell-emf-and-electrode-potential')?.id).toBe('daniell-cell')

    // Active approved showcase chapters without a Daniell cell must return null
    for (const title of [
      'Motion in a Straight Line',
      'Position and displacement',
      'Applications of Derivatives',
      'Chemical Kinetics',
      'Rate laws, integrated equations and graphs',
      'Organisms and Populations',
    ]) {
      expect(getDiagramForTopic(title)).toBeNull()
    }

    // Review-gated showcase chapters must also return null
    for (const title of [
      'Current Electricity',
      'Straight Lines',
      'Chemical Bonding and Molecular Structure',
      'Cell: The Unit of Life',
      'Cell theory and cell types',
    ]) {
      expect(getDiagramForTopic(title)).toBeNull()
    }
  })

  it('renders accessible keyboard controls, live status updates, and calls onSpeak for every interaction', () => {
    const onSpeak = vi.fn()
    const explorer = new DiagramExplorer(DANIELL_CELL_DIAGRAM)
    render(<DiagramExplorerPanel explorer={explorer} onSpeak={onSpeak} />)

    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Overview (7 components)')

    // Navigate via Next part button
    fireEvent.click(screen.getByRole('button', { name: 'Next part' }))
    expect(status).toHaveTextContent('Selected: Part 1 of 7 — Left beaker (ZnSO4 solution)')
    expect(onSpeak).toHaveBeenLastCalledWith(expect.stringMatching(/Part 1 of 7: Left beaker/i))

    // Select Part 2 directly and verify aria-pressed / aria-current state
    const zincBtn = screen.getByRole('button', { name: /Part 2: Zinc rod/i })
    fireEvent.click(zincBtn)
    expect(zincBtn).toHaveAttribute('aria-pressed', 'true')
    expect(zincBtn).toHaveAttribute('aria-current', 'true')
    expect(status).toHaveTextContent('Selected: Part 2 of 7 — Zinc rod (Zn anode (−))')

    // Query function, connections, location, and flow
    fireEvent.click(screen.getByRole('button', { name: 'Function' }))
    expect(status).toHaveTextContent(/oxidation/i)

    fireEvent.click(screen.getByRole('button', { name: 'Connections' }))
    expect(status).toHaveTextContent(/Left beaker.*Wire and voltmeter.*Electron flow arrow/i)

    fireEvent.click(screen.getByRole('button', { name: 'Step-by-step flow' }))
    expect(status).toHaveTextContent(/Step 1:.*Step 5:/i)

    // Return to overview
    fireEvent.click(screen.getByRole('button', { name: 'Overview' }))
    expect(status).toHaveTextContent('Overview (7 components)')
    expect(zincBtn).toHaveAttribute('aria-pressed', 'false')
  })
})
