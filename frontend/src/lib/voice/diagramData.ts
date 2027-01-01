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
  subject: 'chemistry' | 'biology' | 'physics' | 'mathematics'
  reviewStatus: 'approved' | 'review_required'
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
  subject: 'chemistry',
  reviewStatus: 'review_required',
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

export const HUMAN_HEART_DIAGRAM: ScientificDiagram = {
  id: 'human-heart',
  title: 'Human heart',
  subject: 'biology',
  reviewStatus: 'review_required',
  topicSlugs: ['body-fluids-and-circulation', 'human-heart'],
  sourceNote: 'Review-required structured NCERT Class XI template — NOT independently approved for student publication.',
  objective:
    'Identify the four chambers, key valves, and major blood vessels of the human heart and trace oxygenated vs deoxygenated blood flow.',
  overview:
    'Human heart. Four-chambered muscular organ. On the anatomical right (viewer left): right atrium at the top and right ventricle below it, separated by the tricuspid valve. On the anatomical left (viewer right): left atrium at the top and thick-walled left ventricle below it, separated by the bicuspid valve. Deoxygenated blood leaves via the pulmonary artery; oxygenated blood returns via the pulmonary vein and leaves via the aorta.',
  spatialRelationships: [
    'Atria are the upper chambers (top region); ventricles are the lower chambers (bottom region).',
    'The right atrium and right ventricle lie on the right half of the heart (viewer left); the left atrium and left ventricle lie on the left half (viewer right).',
    'The tricuspid valve sits directly below the right atrium and above the right ventricle; the bicuspid (mitral) valve sits below the left atrium and above the left ventricle.',
    'The pulmonary artery and aorta exit upward from the ventricles at the top centre.',
  ],
  touchInstructions: [
    'Note the anatomical convention: right side of the heart is on the left side of the diagram.',
    'Locate the two smaller upper chambers (right atrium, left atrium) along the top half.',
    'Move downward to the two larger lower chambers (right ventricle, thicker left ventricle).',
    'Trace the outflow vessels rising above the ventricles: pulmonary artery and aorta.',
  ],
  flowSteps: [
    'Step 1: Deoxygenated blood enters the right atrium from the body.',
    'Step 2: It passes downward through the tricuspid valve into the right ventricle.',
    'Step 3: The right ventricle pumps deoxygenated blood upward through the pulmonary artery to the lungs.',
    'Step 4: Oxygenated blood returns from the lungs via the pulmonary vein into the left atrium.',
    'Step 5: It flows downward through the bicuspid valve into the thick-walled left ventricle.',
    'Step 6: The left ventricle pumps oxygenated blood upward into the aorta for the entire body.',
  ],
  components: [
    {
      id: 'right-atrium',
      number: 1,
      label: 'Right atrium',
      brailleLabel: 'RA',
      aliases: ['right atrium', 'ra', 'upper right chamber'],
      pronunciation: 'Right atrium',
      location: 'Top right half of the heart (viewer left, above right ventricle).',
      description: 'Thin-walled upper receiving chamber on the anatomical right side.',
      functionText: 'Receives deoxygenated blood returning from the body via the vena cava.',
      connections: ['tricuspid-valve', 'right-ventricle'],
    },
    {
      id: 'tricuspid-valve',
      number: 2,
      label: 'Tricuspid valve',
      brailleLabel: 'TV',
      aliases: ['tricuspid valve', 'tricuspid', 'tv'],
      pronunciation: 'Tricuspid valve',
      location: 'Between the right atrium above and the right ventricle below.',
      description: 'Three-cusp atrioventricular valve on the right side.',
      functionText: 'Allows one-way flow from right atrium to right ventricle and prevents backflow.',
      connections: ['right-atrium', 'right-ventricle'],
    },
    {
      id: 'right-ventricle',
      number: 3,
      label: 'Right ventricle',
      brailleLabel: 'RV',
      aliases: ['right ventricle', 'rv', 'lower right chamber'],
      pronunciation: 'Right ventricle',
      location: 'Bottom right half of the heart (viewer left, below right atrium).',
      description: 'Lower pumping chamber on the anatomical right side.',
      functionText: 'Pumps deoxygenated blood upward into the pulmonary artery toward the lungs.',
      connections: ['tricuspid-valve', 'pulmonary-artery'],
    },
    {
      id: 'pulmonary-artery',
      number: 4,
      label: 'Pulmonary artery',
      brailleLabel: 'PA',
      aliases: ['pulmonary artery', 'pa'],
      pronunciation: 'Pulmonary artery',
      location: 'Top centre, rising above the right ventricle toward the lungs.',
      description: 'Major outflow vessel carrying deoxygenated blood away from the heart.',
      functionText: 'Carries deoxygenated blood from the right ventricle to the lungs for oxygenation.',
      connections: ['right-ventricle'],
    },
    {
      id: 'pulmonary-vein',
      number: 5,
      label: 'Pulmonary vein',
      brailleLabel: 'PV',
      aliases: ['pulmonary vein', 'pv'],
      pronunciation: 'Pulmonary vein',
      location: 'Top left half of the heart (viewer right), entering the left atrium.',
      description: 'Vessel returning oxygenated blood from the lungs to the heart.',
      functionText: 'Delivers oxygenated blood from the lungs into the left atrium.',
      connections: ['left-atrium'],
    },
    {
      id: 'left-atrium',
      number: 6,
      label: 'Left atrium',
      brailleLabel: 'LA',
      aliases: ['left atrium', 'la', 'upper left chamber'],
      pronunciation: 'Left atrium',
      location: 'Top left half of the heart (viewer right, above left ventricle).',
      description: 'Thin-walled upper receiving chamber on the anatomical left side.',
      functionText: 'Receives oxygenated blood from the lungs via the pulmonary vein.',
      connections: ['pulmonary-vein', 'left-ventricle'],
    },
    {
      id: 'left-ventricle',
      number: 7,
      label: 'Left ventricle',
      brailleLabel: 'LV',
      aliases: ['left ventricle', 'lv', 'lower left chamber'],
      pronunciation: 'Left ventricle',
      location: 'Bottom left half of the heart (viewer right, below left atrium).',
      description: 'Thickest-walled muscular lower pumping chamber.',
      functionText: 'Pumps oxygenated blood at high pressure into the aorta for systemic circulation.',
      connections: ['left-atrium', 'aorta'],
    },
    {
      id: 'aorta',
      number: 8,
      label: 'Aorta',
      brailleLabel: 'Ao',
      aliases: ['aorta', 'main artery'],
      pronunciation: 'Aorta',
      location: 'Top centre, arching above the left ventricle.',
      description: 'Largest artery in the body exiting the left ventricle.',
      functionText: 'Distributes oxygenated blood from the left ventricle to all body tissues.',
      connections: ['left-ventricle'],
    },
  ],
}

export const HUMAN_EYE_DIAGRAM: ScientificDiagram = {
  id: 'human-eye',
  title: 'Human eye',
  subject: 'biology',
  reviewStatus: 'review_required',
  topicSlugs: ['human-eye', 'neural-control-and-coordination', 'sense-organs'],
  sourceNote: 'Review-required structured NCERT Biology template — NOT independently approved for student publication.',
  objective: 'Identify the main optical and sensory parts of the human eye and trace the path of light from cornea to optic nerve.',
  overview:
    'Human eye. Light enters through the transparent cornea at the front, passes through the pupil controlled by the iris, is focused by the convex crystalline lens whose shape is adjusted by ciliary muscles, and forms an inverted real image on the retina at the back. Photoreceptors convert light into neural impulses carried to the brain by the optic nerve.',
  spatialRelationships: [
    'The cornea, iris, pupil, and lens are in the front (anterior) region of the eye.',
    'The ciliary muscles surround the lens vertically above and below to control accommodation.',
    'The retina lines the back (posterior) inner wall; the optic nerve exits behind the retina.',
  ],
  touchInstructions: [
    'Start at the front curve on the left: locate the cornea.',
    'Move slightly right to find the iris ring and the central pupil opening.',
    'Directly behind the pupil lies the convex lens, supported above and below by ciliary muscles.',
    'Follow the light path straight across the interior to the curved retina along the back wall.',
    'Trace the optic nerve exiting outward from the back of the retina.',
  ],
  flowSteps: [
    'Step 1: Light enters the eye through the transparent cornea (primary refraction).',
    'Step 2: The iris adjusts the diameter of the pupil to control the amount of entering light.',
    'Step 3: The crystalline lens, controlled by ciliary muscles, fine-tunes refraction.',
    'Step 4: A real, inverted image is focused onto the light-sensitive retina.',
    'Step 5: Rods and cones in the retina convert light into electrical signals.',
    'Step 6: The optic nerve transmits these neural signals to the visual cortex of the brain.',
  ],
  components: [
    {
      id: 'cornea',
      number: 1,
      label: 'Cornea',
      brailleLabel: 'Co',
      aliases: ['cornea', 'front layer'],
      pronunciation: 'Cornea',
      location: 'Front outer curve (left edge of diagram).',
      description: 'Transparent dome-shaped anterior membrane.',
      functionText: 'Provides most of the eye’s refracting power and protects inner structures.',
      connections: ['pupil', 'iris'],
    },
    {
      id: 'iris',
      number: 2,
      label: 'Iris',
      brailleLabel: 'Ir',
      aliases: ['iris'],
      pronunciation: 'Iris',
      location: 'Front region, directly behind the cornea and surrounding the pupil.',
      description: 'Coloured muscular diaphragm.',
      functionText: 'Regulates pupil size to control light intensity entering the eye.',
      connections: ['cornea', 'pupil'],
    },
    {
      id: 'pupil',
      number: 3,
      label: 'Pupil',
      brailleLabel: 'Pu',
      aliases: ['pupil', 'aperture'],
      pronunciation: 'Pupil',
      location: 'Centre of the iris, between the cornea and lens.',
      description: 'Adjustable circular opening.',
      functionText: 'Allows controlled light rays to pass toward the crystalline lens.',
      connections: ['iris', 'lens'],
    },
    {
      id: 'lens',
      number: 4,
      label: 'Crystalline lens',
      brailleLabel: 'Ln',
      aliases: ['lens', 'crystalline lens', 'eye lens'],
      pronunciation: 'Crystalline lens',
      location: 'Directly behind the pupil, held by ciliary muscles.',
      description: 'Flexible transparent biconvex structure.',
      functionText: 'Changes curvature (accommodation) to focus near and distant objects on the retina.',
      connections: ['pupil', 'ciliary-muscles', 'retina'],
    },
    {
      id: 'ciliary-muscles',
      number: 5,
      label: 'Ciliary muscles',
      brailleLabel: 'CM',
      aliases: ['ciliary muscles', 'ciliary body', 'muscles'],
      pronunciation: 'Ciliary muscles',
      location: 'Top and bottom directly surrounding the crystalline lens.',
      description: 'Ring of smooth muscle fibres attached via suspensory ligaments.',
      functionText: 'Adjusts the focal length of the lens by altering its thickness.',
      connections: ['lens'],
    },
    {
      id: 'retina',
      number: 6,
      label: 'Retina',
      brailleLabel: 'Re',
      aliases: ['retina', 'back screen'],
      pronunciation: 'Retina',
      location: 'Back inner wall (right side of diagram).',
      description: 'Light-sensitive neural tissue layer containing rods and cones.',
      functionText: 'Captures the focused inverted image and generates electrical impulses.',
      connections: ['lens', 'optic-nerve'],
    },
    {
      id: 'optic-nerve',
      number: 7,
      label: 'Optic nerve',
      brailleLabel: 'ON',
      aliases: ['optic nerve', 'nerve'],
      pronunciation: 'Optic nerve',
      location: 'Exits outward from the back of the retina on the far right.',
      description: 'Bundle of sensory nerve fibres exiting at the blind spot.',
      functionText: 'Carries visual impulses from the retina to the brain.',
      connections: ['retina'],
    },
  ],
}

export const DNA_REPLICATION_DIAGRAM: ScientificDiagram = {
  id: 'dna-replication',
  title: 'DNA replication fork',
  subject: 'biology',
  reviewStatus: 'review_required',
  topicSlugs: ['dna-replication', 'molecular-basis-of-inheritance'],
  sourceNote: 'Review-required structured NCERT Class XII Biology template — NOT independently approved for student publication.',
  objective: 'Identify the enzymes and strands at a semi-conservative DNA replication fork and understand 5-prime to 3-prime synthesis.',
  overview:
    'DNA replication fork. Helicase unwinds the double-stranded template DNA at the fork junction. On the leading strand (top), DNA polymerase synthesizes continuously in the 5-prime to 3-prime direction toward the fork. On the lagging strand (bottom), DNA polymerase synthesizes short Okazaki fragments discontinuously away from the fork, which DNA ligase joins into a continuous backbone.',
  spatialRelationships: [
    'The replication fork junction lies at the centre where helicase separates the two template strands.',
    'The leading strand extends along the top branch toward the fork.',
    'The lagging strand with Okazaki fragments extends along the bottom branch away from the fork.',
    'DNA ligase acts behind the polymerase on the lagging strand to seal nicks.',
  ],
  touchInstructions: [
    'Locate the Y-shaped fork junction in the middle where the double helix separates.',
    'Find helicase directly at the fork apex.',
    'Trace the upper branch (leading strand) showing continuous synthesis in the 5′ to 3′ direction.',
    'Trace the lower branch (lagging strand) showing separate Okazaki fragments linked by DNA ligase.',
  ],
  flowSteps: [
    'Step 1: Helicase unwinds the parental double helix by breaking hydrogen bonds between bases.',
    'Step 2: Two single-stranded template strands are exposed inside the replication fork.',
    'Step 3: On the leading strand, DNA polymerase adds nucleotides continuously in the 5′→3′ direction.',
    'Step 4: On the lagging strand, DNA polymerase synthesizes short Okazaki fragments discontinuously in the 5′→3′ direction.',
    'Step 5: DNA ligase seals the phosphodiester gaps between adjacent Okazaki fragments.',
  ],
  components: [
    {
      id: 'template-strand',
      number: 1,
      label: 'Template strands',
      brailleLabel: 'Tmpl',
      aliases: ['template strand', 'template strands', 'parental strand'],
      pronunciation: 'Parental template strands',
      location: 'Outer rails splitting from the left double helix into top and bottom branches.',
      description: 'Antiparallel original DNA strands guiding complementary base pairing.',
      functionText: 'Serve as blueprints for semi-conservative synthesis of daughter strands.',
      connections: ['helicase', 'leading-strand', 'lagging-strand'],
    },
    {
      id: 'helicase',
      number: 2,
      label: 'Helicase',
      brailleLabel: 'Hel',
      aliases: ['helicase', 'unzipping enzyme'],
      pronunciation: 'Helicase enzyme',
      location: 'At the centre apex of the Y-shaped replication fork.',
      description: 'Unwinding motor enzyme.',
      functionText: 'Breaks hydrogen bonds between complementary nitrogenous bases to separate the strands.',
      connections: ['template-strand', 'replication-fork'],
    },
    {
      id: 'replication-fork',
      number: 3,
      label: 'Replication fork',
      brailleLabel: 'RF',
      aliases: ['replication fork', 'fork', 'junction'],
      pronunciation: 'Replication fork',
      location: 'Central Y-shaped junction.',
      description: 'Active zone where unwound single strands meet the intact helix.',
      functionText: 'Coordinates simultaneous leading and lagging strand synthesis.',
      connections: ['helicase', 'leading-strand', 'lagging-strand'],
    },
    {
      id: 'leading-strand',
      number: 4,
      label: 'Leading strand',
      brailleLabel: '5′→3′',
      aliases: ['leading strand', 'continuous strand'],
      pronunciation: 'Leading strand, synthesized continuously five prime to three prime',
      location: 'Top branch running continuously toward the replication fork.',
      description: 'Continuously synthesized daughter DNA strand.',
      functionText: 'Grows smoothly toward the fork in the 5′→3′ direction.',
      connections: ['replication-fork', 'dna-polymerase'],
    },
    {
      id: 'lagging-strand',
      number: 5,
      label: 'Lagging strand (Okazaki fragments)',
      brailleLabel: 'Lag/Ok',
      aliases: ['lagging strand', 'okazaki fragments', 'okazaki'],
      pronunciation: 'Lagging strand with Okazaki fragments',
      location: 'Bottom branch extending away from the replication fork.',
      description: 'Discontinuously synthesized short DNA segments.',
      functionText: 'Allows antiparallel 5′→3′ synthesis on the opposite template strand.',
      connections: ['replication-fork', 'dna-polymerase', 'dna-ligase'],
    },
    {
      id: 'dna-polymerase',
      number: 6,
      label: 'DNA polymerase',
      brailleLabel: 'Pol',
      aliases: ['dna polymerase', 'polymerase'],
      pronunciation: 'D N A polymerase',
      location: 'Attached to both leading (top) and lagging (bottom) strands inside the fork.',
      description: 'Template-directed nucleic acid synthesizing enzyme.',
      functionText: 'Adds complementary nucleotides strictly in the 5′→3′ direction.',
      connections: ['leading-strand', 'lagging-strand'],
    },
    {
      id: 'dna-ligase',
      number: 7,
      label: 'DNA ligase',
      brailleLabel: 'Lig',
      aliases: ['dna ligase', 'ligase'],
      pronunciation: 'D N A ligase',
      location: 'Bottom right region between adjacent Okazaki fragments.',
      description: 'Backbone-joining enzyme.',
      functionText: 'Seals nicks by forming phosphodiester bonds between Okazaki fragments.',
      connections: ['lagging-strand'],
    },
  ],
}

export const PEDIGREE_CHART_DIAGRAM: ScientificDiagram = {
  id: 'pedigree-chart',
  title: 'Example pedigree chart (2 generations)',
  subject: 'biology',
  reviewStatus: 'review_required',
  topicSlugs: ['pedigree-chart', 'pedigree-analysis', 'principles-of-inheritance-and-variation'],
  sourceNote: 'Illustrative review-required 2-generation Mendelian pedigree example — NOT a clinical diagnosis tool or independently approved content.',
  objective: 'Read standard pedigree symbols (square = male, circle = female, shaded = affected) and trace parent-child relationships across two generations.',
  overview:
    'Example two-generation pedigree chart. Generation I (top row) shows an unaffected carrier male (I-1, square) mated to an unaffected carrier female (I-2, circle). Generation II (bottom row) shows three offspring: an unaffected female (II-1, circle), an unaffected male (II-2, square), and an affected female (II-3, shaded circle), illustrating an autosomal recessive inheritance pattern.',
  spatialRelationships: [
    'Generation I (parents) is on the top row; Generation II (children) is on the bottom row.',
    'A horizontal mating line links I-1 (left) and I-2 (right).',
    'A vertical descent line drops from the mating line to a sibling bracket spanning II-1 (left), II-2 (middle), and II-3 (right).',
  ],
  touchInstructions: [
    'Locate the top row (Generation I): square I-1 on the left, circle I-2 on the right, joined by a horizontal line.',
    'Follow the vertical line straight down from the centre of the mating line to the sibling bar.',
    'Read the bottom row (Generation II) from left to right: II-1 (unshaded circle), II-2 (unshaded square), II-3 (shaded circle).',
  ],
  flowSteps: [
    'Step 1: Check symbols — square represents male, circle represents female, shaded represents affected trait.',
    'Step 2: Examine Generation I — both parents (I-1 and I-2) are unaffected.',
    'Step 3: Examine Generation II — child II-3 is affected despite unaffected parents.',
    'Step 4: Interpretation — a trait skipping a generation from two unaffected parents suggests autosomal recessive inheritance (illustrative example only).',
  ],
  components: [
    {
      id: 'gen1-male',
      number: 1,
      label: 'I-1 (Unaffected male)',
      brailleLabel: 'I-1 □',
      aliases: ['i-1', 'father', 'unaffected male'],
      pronunciation: 'Generation one, individual one, unaffected male (square)',
      location: 'Top left of the pedigree chart.',
      description: 'Unshaded square joined to I-2 by a horizontal mating line.',
      functionText: 'Parent male; unaffected phenotypically (possible carrier in recessive example).',
      connections: ['gen1-female', 'gen2-female-1', 'gen2-male-2', 'gen2-female-3'],
    },
    {
      id: 'gen1-female',
      number: 2,
      label: 'I-2 (Unaffected female)',
      brailleLabel: 'I-2 ○',
      aliases: ['i-2', 'mother', 'unaffected female'],
      pronunciation: 'Generation one, individual two, unaffected female (circle)',
      location: 'Top right of the pedigree chart.',
      description: 'Unshaded circle joined to I-1 by a horizontal mating line.',
      functionText: 'Parent female; unaffected phenotypically (possible carrier in recessive example).',
      connections: ['gen1-male', 'gen2-female-1', 'gen2-male-2', 'gen2-female-3'],
    },
    {
      id: 'gen2-female-1',
      number: 3,
      label: 'II-1 (Unaffected female)',
      brailleLabel: 'II-1 ○',
      aliases: ['ii-1', 'first child', 'daughter'],
      pronunciation: 'Generation two, individual one, unaffected female',
      location: 'Bottom left under the sibling bar.',
      description: 'Unshaded circle.',
      functionText: 'Offspring without the expressed trait.',
      connections: ['gen1-male', 'gen1-female'],
    },
    {
      id: 'gen2-male-2',
      number: 4,
      label: 'II-2 (Unaffected male)',
      brailleLabel: 'II-2 □',
      aliases: ['ii-2', 'second child', 'son'],
      pronunciation: 'Generation two, individual two, unaffected male',
      location: 'Bottom centre under the sibling bar.',
      description: 'Unshaded square.',
      functionText: 'Offspring without the expressed trait.',
      connections: ['gen1-male', 'gen1-female'],
    },
    {
      id: 'gen2-female-3',
      number: 5,
      label: 'II-3 (Affected female)',
      brailleLabel: 'II-3 ●',
      aliases: ['ii-3', 'third child', 'affected female', 'affected child'],
      pronunciation: 'Generation two, individual three, affected female (shaded circle)',
      location: 'Bottom right under the sibling bar.',
      description: 'Shaded circle indicating the trait is expressed.',
      functionText: 'Demonstrates how two unaffected carrier parents can have an affected child in an autosomal recessive pattern.',
      connections: ['gen1-male', 'gen1-female'],
    },
  ],
}

const DIAGRAMS: ScientificDiagram[] = [
  DANIELL_CELL_DIAGRAM,
  HUMAN_HEART_DIAGRAM,
  HUMAN_EYE_DIAGRAM,
  DNA_REPLICATION_DIAGRAM,
  PEDIGREE_CHART_DIAGRAM,
]

export function getDiagramForTopic(
  slugOrTitle: string | undefined | null,
  options?: { includeReview?: boolean },
): ScientificDiagram | null {
  if (!slugOrTitle) return null
  const key = slugOrTitle.trim().toLowerCase()
  const includeReview = options?.includeReview === true
  return (
    DIAGRAMS.find((d) => {
      // Unapproved review-only diagrams are NEVER exposed to student views by default.
      if (d.reviewStatus === 'review_required' && d.id !== 'daniell-cell' && !includeReview) return false
      return (
        d.topicSlugs.includes(key) ||
        (d.id === 'daniell-cell' && /electrochemical cell|daniell cell|cell emf|electrode potential/.test(key)) ||
        (d.id === 'human-heart' && /human heart|cardiac|circulation/.test(key)) ||
        (d.id === 'human-eye' && /human eye|cornea|retina|optic nerve/.test(key)) ||
        (d.id === 'dna-replication' && /dna replication|replication fork|okazaki/.test(key)) ||
        (d.id === 'pedigree-chart' && /pedigree|inheritance chart/.test(key))
      )
    }) ?? null
  )
}
