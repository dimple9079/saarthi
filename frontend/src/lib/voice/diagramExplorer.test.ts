import { describe, expect, it } from 'vitest'
import {
  DANIELL_CELL_DIAGRAM,
  DNA_REPLICATION_DIAGRAM,
  HUMAN_EYE_DIAGRAM,
  HUMAN_HEART_DIAGRAM,
  PEDIGREE_CHART_DIAGRAM,
  getDiagramForTopic,
} from './diagramData'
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

  it('supports spatial region and above/below directional queries', () => {
    const ex = new DiagramExplorer(DANIELL_CELL_DIAGRAM)
    expect(ex.handleCommand('explain the left region')).toMatch(/Left region.*Left beaker/i)
    expect(ex.handleCommand('explain the right region')).toMatch(/Right region.*Right beaker/i)
    expect(ex.handleCommand('what is above the salt bridge')).toMatch(/above/i)
    expect(ex.handleCommand('salt bridge ke upar kya hai')).toMatch(/above/i)
    expect(ex.handleCommand('what is below the voltmeter')).toMatch(/below/i)
    expect(ex.handleCommand('neeche kya hai')).toMatch(/below/i)
    expect(ex.handleCommand('explain the bottom region')).toMatch(/Bottom region/i)
    expect(ex.handleCommand('explain the top region')).toMatch(/Daniell cell/i)
    expect(ex.handleCommand('repeat')).toMatch(/Daniell cell/i)
  })

  it('supports Human heart review template with blood flow, connections, and spatial lookup', () => {
    // Academic classification & approval-gate checks:
    expect(DANIELL_CELL_DIAGRAM.subject).toBe('chemistry')
    expect(DANIELL_CELL_DIAGRAM.reviewStatus).toBe('review_required')
    expect(HUMAN_HEART_DIAGRAM.subject).toBe('biology')
    expect(HUMAN_HEART_DIAGRAM.reviewStatus).toBe('review_required')
    // Unapproved Human heart template is hidden from default student lookup:
    expect(getDiagramForTopic('human-heart')).toBeNull()
    expect(getDiagramForTopic('human-heart', { includeReview: true })?.id).toBe('human-heart')
    expect(HUMAN_HEART_DIAGRAM.components).toHaveLength(8)
    expect(HUMAN_HEART_DIAGRAM.sourceNote).toMatch(/NOT independently approved/i)
    const ex = new DiagramExplorer(HUMAN_HEART_DIAGRAM)
    expect(ex.handleCommand('open diagram')).toMatch(/Human heart diagram with 8 components/i)
    expect(ex.selectByName('left ventricle')).toMatch(/Thickest-walled|oxygenated blood/i)
    expect(ex.handleCommand('connections')).toMatch(/Left atrium.*Aorta/i)
    expect(ex.handleCommand('trace the flow')).toMatch(/Step 1:.*Step 6:/i)
  })

  it('supports Human eye, DNA replication, and Pedigree review templates with strict approval gating', () => {
    for (const [slug, diagram, minParts] of [
      ['human-eye', HUMAN_EYE_DIAGRAM, 7],
      ['dna-replication', DNA_REPLICATION_DIAGRAM, 7],
      ['pedigree-chart', PEDIGREE_CHART_DIAGRAM, 5],
    ] as const) {
      expect(diagram.subject).toBe('biology')
      expect(diagram.reviewStatus).toBe('review_required')
      expect(diagram.sourceNote).toMatch(/review-required/i)
      expect(diagram.components.length).toBeGreaterThanOrEqual(minParts)
      // Hidden from default student lookup until independently approved
      expect(getDiagramForTopic(slug)).toBeNull()
      expect(getDiagramForTopic(slug, { includeReview: true })?.id).toBe(diagram.id)
    }

    const eyeEx = new DiagramExplorer(HUMAN_EYE_DIAGRAM)
    expect(eyeEx.handleCommand('open diagram')).toMatch(/Human eye/i)
    expect(eyeEx.selectByName('retina')).toMatch(/rods and cones|electrical impulses/i)
    expect(eyeEx.handleCommand('trace the flow')).toMatch(/Step 1:.*Step 6:/i)

    const dnaEx = new DiagramExplorer(DNA_REPLICATION_DIAGRAM)
    expect(dnaEx.handleCommand('open diagram')).toMatch(/DNA replication fork/i)
    expect(dnaEx.selectByName('dna ligase')).toMatch(/Backbone-joining enzyme/i)
    expect(dnaEx.handleCommand('what is its function')).toMatch(/Okazaki|phosphodiester/i)

    const pedEx = new DiagramExplorer(PEDIGREE_CHART_DIAGRAM)
    expect(pedEx.handleCommand('open diagram')).toMatch(/pedigree/i)
    expect(pedEx.selectByName('ii-3')).toMatch(/affected female|autosomal recessive/i)
  })
})
