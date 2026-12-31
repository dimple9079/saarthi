/**
 * Structured representation of real scientific diagrams defined in the repository.
 *
 * Source of truth: backend/app/tactile/graphics.py (`daniell_tactile`).
 * No components or scientific relationships are fabricated.
 */

export interface DiagramComponent {
  id: string
  number: number
  label: string
  brailleLabel: string
  aliases: string[]
  pronunciation: string
  location: string
  description: string
  functionText: string
  connections: string[]
}

export interface ScientificDiagram {
  id: string
  title: string
  topicSlugs: string[]
  sourceNote: string
  objective: string
  overview: string
  spatialRelationships: string[]
  touchInstructions: string[]
  flowSteps: string[]
  components: DiagramComponent[]
}

export const DANIELL_CELL_DIAGRAM: ScientificDiagram = {
  id: 'daniell-cell',
  title: 'Daniell cell',
  topicSlugs: ['electrochemical-cells', 'cell-emf-and-electrode-potential'],
  sourceNote: 'Derived verbatim from backend/app/tactile/graphics.py (daniell_tactile).',
  objective:
    'Identify the parts of a Daniell cell and trace the direction of electron flow from the zinc anode to the copper cathode.',
  overview:
    'Daniell cell. On the left, a zinc rod, the anode, dips in zinc sulphate solution. On the right, a copper rod, the cathode, dips in copper sulphate solution. A salt bridge, an upside-down U tube, connects the two solutions. A wire joins the two rods through a voltmeter. Electrons flow through the wire from zinc to copper. The standard emf is 1.10 volts.',
  spatialRelationships: [
    'The zinc half-cell is on the left and the copper half-cell is on the right, matching cell notation: anode on the left, cathode on the right.',
    'The salt bridge arches over the gap between the beakers, above the liquid surfaces, with its legs below them.',
    'The voltmeter is centred above the salt bridge, in the external circuit.',
  ],
  touchInstructions: [
    'Find the cut corner at the top right. Read the title at the top left.',
    'With both hands, find the two open-topped containers along the bottom half of the sheet.',
    "Find the solid bar in each container: left is zinc, right is copper. Read the labels just above each bar's top.",
    'Trace the double line of the salt bridge from the left solution, up, across and down into the right solution.',
    'Trace the thinner wire from the zinc rod up to the circle marked V and on to the copper rod. The arrow above shows electrons moving from zinc to copper through the wire.',
  ],
  flowSteps: [
    'Step 1: Oxidation happens at the zinc rod (anode, negative electrode) inside the zinc sulphate solution on the left.',
    'Step 2: Electrons leave the zinc rod and enter the external wire going upward and to the right.',
    'Step 3: Electrons pass through the voltmeter (marked V), centred above the salt bridge, measuring the cell emf (standard emf 1.10 volts).',
    'Step 4: Electrons continue through the wire down to the copper rod (cathode, positive electrode) inside the copper sulphate solution on the right, where reduction happens.',
    'Step 5: Meanwhile, the salt bridge arches between the two beakers, connecting the zinc sulphate and copper sulphate solutions to complete the internal circuit.',
  ],
  components: [
    {
      id: 'left-beaker',
      number: 1,
      label: 'Left beaker',
      brailleLabel: 'ZnSO4 solution',
      aliases: ['left beaker', 'zinc sulphate', 'znso4', 'left container', 'bayan beaker'],
      pronunciation: 'Left beaker containing Z N S O four (zinc sulphate) solution',
      location: 'Bottom left half of the diagram.',
      description:
        'Open-topped container on the left; dashed line near the top is the liquid surface. Contains zinc sulphate solution.',
      functionText: 'Holds the zinc sulphate aqueous electrolyte surrounding the zinc anode.',
      connections: ['zinc-rod', 'salt-bridge'],
    },
    {
      id: 'zinc-rod',
      number: 2,
      label: 'Zinc rod',
      brailleLabel: 'Zn anode (−)',
      aliases: ['zinc rod', 'zinc', 'zn', 'anode', 'negative electrode', 'zinc anode'],
      pronunciation: 'Zinc rod, Z N anode, negative electrode',
      location: 'Vertical solid raised bar dipping into the left beaker.',
      description:
        'Solid raised bar dipping into the left beaker. It is the anode, the negative electrode, where oxidation happens.',
      functionText: 'Acts as the negative electrode (anode) where oxidation occurs and electrons originate.',
      connections: ['left-beaker', 'wire-voltmeter', 'electron-flow'],
    },
    {
      id: 'right-beaker',
      number: 3,
      label: 'Right beaker',
      brailleLabel: 'CuSO4 solution',
      aliases: ['right beaker', 'copper sulphate', 'cuso4', 'right container', 'dayan beaker'],
      pronunciation: 'Right beaker containing C U S O four (copper sulphate) solution',
      location: 'Bottom right half of the diagram.',
      description: 'Open-topped container on the right containing copper sulphate solution.',
      functionText: 'Holds the copper sulphate aqueous electrolyte surrounding the copper cathode.',
      connections: ['copper-rod', 'salt-bridge'],
    },
    {
      id: 'copper-rod',
      number: 4,
      label: 'Copper rod',
      brailleLabel: 'Cu cathode (+)',
      aliases: ['copper rod', 'copper', 'cu', 'cathode', 'positive electrode', 'copper cathode'],
      pronunciation: 'Copper rod, C U cathode, positive electrode',
      location: 'Vertical solid raised bar dipping into the right beaker.',
      description:
        'Solid raised bar dipping into the right beaker. It is the cathode, the positive electrode, where reduction happens.',
      functionText: 'Acts as the positive electrode (cathode) where reduction occurs and electrons arrive.',
      connections: ['right-beaker', 'wire-voltmeter', 'electron-flow'],
    },
    {
      id: 'salt-bridge',
      number: 5,
      label: 'Salt bridge',
      brailleLabel: 'salt bridge',
      aliases: ['salt bridge', 'u tube', 'bridge', 'lavan setu'],
      pronunciation: 'Salt bridge (inverted U tube)',
      location: 'Arches over the gap between the two beakers, above the liquid surfaces, with one leg in each solution.',
      description: 'An upside-down U drawn as a double line, with one leg in each solution.',
      functionText: 'Connects the zinc sulphate and copper sulphate solutions to complete the internal circuit.',
      connections: ['left-beaker', 'right-beaker'],
    },
    {
      id: 'wire-voltmeter',
      number: 6,
      label: 'Wire and voltmeter',
      brailleLabel: 'V',
      aliases: ['wire', 'voltmeter', 'v', 'external circuit', 'wire and voltmeter'],
      pronunciation: 'External wire and voltmeter marked V',
      location: 'Centred above the salt bridge, connecting the top of the zinc rod to the top of the copper rod.',
      description:
        'Thinner line from the top of the zinc rod to a circle with braille V, then on to the top of the copper rod.',
      functionText: 'Forms the external circuit linking both electrodes and measures the cell potential (standard emf 1.10 volts).',
      connections: ['zinc-rod', 'copper-rod', 'electron-flow'],
    },
    {
      id: 'electron-flow',
      number: 7,
      label: 'Electron flow arrow',
      brailleLabel: 'electron flow',
      aliases: ['electron flow', 'electron flow arrow', 'arrow', 'electrons', 'direction'],
      pronunciation: 'Electron flow arrow pointing from left to right',
      location: 'Directly above the external wire and voltmeter, pointing from left to right.',
      description: 'Arrow above the wire pointing from left to right, from zinc to copper.',
      functionText: 'Shows the direction of electron flow through the external wire, from the zinc anode to the copper cathode.',
      connections: ['zinc-rod', 'wire-voltmeter', 'copper-rod'],
    },
  ],
}

const DIAGRAMS: ScientificDiagram[] = [DANIELL_CELL_DIAGRAM]

export function getDiagramForTopic(slugOrTitle: string | undefined | null): ScientificDiagram | null {
  if (!slugOrTitle) return null
  const key = slugOrTitle.trim().toLowerCase()
  return (
    DIAGRAMS.find(
      (d) =>
        d.topicSlugs.includes(key) ||
        (d.id === 'daniell-cell' && /electrochemical cell|daniell cell|cell emf|electrode potential/.test(key)),
    ) ?? null
  )
}
