import { describe, expect, it } from 'vitest'
import { DANIELL_CELL_DIAGRAM, getDiagramForTopic } from './diagramData'
import { DiagramExplorer } from './diagramExplorer'

describe('Scientific Diagram Explorer (Daniell cell)', () => {
  it('loads the real Daniell cell diagram only for matching repository topic slugs', () => {
    expect(getDiagramForTopic('electrochemical-cells')?.id).toBe('daniell-cell')
    expect(getDiagramForTopic('cell-emf-and-electrode-potential')?.id).toBe('daniell-cell')
    expect(getDiagramForTopic('unrelated-topic')).toBeNull()
    expect(DANIELL_CELL_DIAGRAM.components).toHaveLength(7)
    expect(DANIELL_CELL_DIAGRAM.components.map((c) => c.brailleLabel)).toEqual([
      'ZnSO4 solution',
      'Zn anode (−)',
      'CuSO4 solution',
      'Cu cathode (+)',
      'salt bridge',
      'V',
      'electron flow',
    ])
  })

  it('supports natural open, count, next, previous, overview, and number selection commands', () => {
    const ex = new DiagramExplorer(DANIELL_CELL_DIAGRAM)
    expect(ex.handleCommand('diagram kholo')).toMatch(/Opened Daniell cell diagram with 7 components/i)
    expect(ex.handleCommand('is diagram mein kitne parts hain')).toMatch(/7 components.*1\. Left beaker.*7\. Electron flow arrow/i)
    expect(ex.handleCommand('agla component batao')).toMatch(/Part 1 of 7: Left beaker/i)
    expect(ex.handleCommand('agla component batao')).toMatch(/Part 2 of 7: Zinc rod/i)
    expect(ex.handleCommand('previous part')).toMatch(/Part 1 of 7: Left beaker/i)
    expect(ex.handleCommand('part number 5 explain karo')).toMatch(/Part 5 of 7: Salt bridge/i)
    expect(ex.handleCommand('poora diagram dobara explain karo')).toMatch(/Daniell cell overview/i)
  })

  it('explains location, function, connections, step-by-step flow, and component comparisons', () => {
    const ex = new DiagramExplorer(DANIELL_CELL_DIAGRAM)
    ex.selectByNumber(2) // Zinc rod
    expect(ex.handleCommand('ye component kahan located hai')).toMatch(/left beaker/i)
    expect(ex.handleCommand('iska function kya hai')).toMatch(/oxidation/i)
    expect(ex.handleCommand('ye kis component se connected hai')).toMatch(/Left beaker.*Wire and voltmeter.*Electron flow arrow/i)
    expect(ex.handleCommand('connection ko step by step samjhao')).toMatch(/Step 1:.*Step 5:/i)
    expect(ex.handleCommand('mujhe zinc rod aur copper rod ka difference batao')).toMatch(/Zinc rod.*oxidation.*Copper rod.*reduction/i)
  })

  it('recovers safely when requested component number or name does not exist', () => {
    const ex = new DiagramExplorer(DANIELL_CELL_DIAGRAM)
    expect(ex.selectByNumber(99)).toMatch(/no part number 99.*Valid numbers are 1 to 7/i)
    expect(ex.selectByName('mitochondria')).toMatch(/could not find "mitochondria".*Available parts are:/i)
    expect(ex.handleCommand('unrelated chat message')).toBeNull()
  })
})
