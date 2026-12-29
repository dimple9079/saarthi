"""Rationalised NCERT/CBSE curriculum structure and selected showcase chapters.
New showcase chapters enter under-development until an independent subject review approves them."""

SUBJECTS = [
    ("physics", "Physics", "भौतिकी", 1),
    ("chemistry", "Chemistry", "रसायन विज्ञान", 2),
    ("mathematics", "Mathematics", "गणित", 3),
    ("biology", "Biology", "जीव विज्ञान", 4),
]

CHAPTERS = {
    ("physics", 11): [
        "Units and Measurement", "Motion in a Straight Line", "Motion in a Plane", "Laws of Motion",
        "Work, Energy and Power", "System of Particles and Rotational Motion", "Gravitation",
        "Mechanical Properties of Solids", "Mechanical Properties of Fluids", "Thermal Properties of Matter",
        "Thermodynamics", "Kinetic Theory", "Oscillations", "Waves",
    ],
    ("physics", 12): [
        "Electric Charges and Fields", "Electrostatic Potential and Capacitance", "Current Electricity",
        "Moving Charges and Magnetism", "Magnetism and Matter", "Electromagnetic Induction", "Alternating Current",
        "Electromagnetic Waves", "Ray Optics and Optical Instruments", "Wave Optics",
        "Dual Nature of Radiation and Matter", "Atoms", "Nuclei", "Semiconductor Electronics",
    ],
    ("chemistry", 11): [
        "Some Basic Concepts of Chemistry", "Structure of Atom", "Classification of Elements and Periodicity in Properties",
        "Chemical Bonding and Molecular Structure", "Thermodynamics", "Equilibrium", "Redox Reactions",
        "Organic Chemistry: Some Basic Principles and Techniques", "Hydrocarbons",
    ],
    ("chemistry", 12): [
        "Solutions", "Electrochemistry", "Chemical Kinetics", "The d- and f-Block Elements", "Coordination Compounds",
        "Haloalkanes and Haloarenes", "Alcohols, Phenols and Ethers", "Aldehydes, Ketones and Carboxylic Acids",
        "Amines", "Biomolecules",
    ],
    ("mathematics", 11): [
        "Sets", "Relations and Functions", "Trigonometric Functions", "Complex Numbers and Quadratic Equations",
        "Linear Inequalities", "Permutations and Combinations", "Binomial Theorem", "Sequences and Series",
        "Straight Lines", "Conic Sections", "Introduction to Three Dimensional Geometry", "Limits and Derivatives",
        "Statistics", "Probability",
    ],
    # NCERT Chapters 3 (Matrices) and 4 (Determinants) are presented together as one showcase chapter.
    ("mathematics", 12): [
        "Relations and Functions", "Inverse Trigonometric Functions", "Matrices and Determinants", None,
        "Continuity and Differentiability", "Applications of Derivatives", "Integrals", "Application of Integrals",
        "Differential Equations", "Vector Algebra", "Three Dimensional Geometry", "Linear Programming", "Probability",
    ],
    ("biology", 11): [
        "The Living World", "Biological Classification", "Plant Kingdom", "Animal Kingdom",
        "Morphology of Flowering Plants", "Anatomy of Flowering Plants", "Structural Organisation in Animals",
        "Cell: The Unit of Life", "Biomolecules", "Cell Cycle and Cell Division", "Photosynthesis in Higher Plants",
        "Respiration in Plants", "Plant Growth and Development", "Breathing and Exchange of Gases",
        "Body Fluids and Circulation", "Excretory Products and their Elimination", "Locomotion and Movement",
        "Neural Control and Coordination", "Chemical Coordination and Integration",
    ],
    ("biology", 12): [
        "Sexual Reproduction in Flowering Plants", "Human Reproduction", "Reproductive Health",
        "Principles of Inheritance and Variation", "Molecular Basis of Inheritance", "Evolution",
        "Human Health and Disease", "Microbes in Human Welfare", "Biotechnology: Principles and Processes",
        "Biotechnology and its Applications", "Organisms and Populations", "Ecosystem",
        "Biodiversity and its Conservation",
    ],
}

# Showcase chapters: (subject, class, chapter title) -> metadata and topics (slug, title, title_hi)
SHOWCASE = {
    ("physics", 11, "Motion in a Straight Line"): {
        "title_hi": "सरल रेखा में गति",
        "unit_label": "Unit II: Kinematics",
        "textbook_reference": "NCERT Physics Part I, Class XI, Chapter 2",
        "summary": "Describing motion along a straight line: position, displacement, velocity, acceleration, the kinematic equations and motion graphs.",
        "module": "physics",
        "questions_module": "physics_questions",
        "topics": [
            ("position-and-displacement", "Position and displacement", "स्थिति और विस्थापन"),
            ("speed-and-velocity", "Speed and velocity", "चाल और वेग"),
            ("acceleration", "Acceleration", "त्वरण"),
            ("equations-of-motion", "Equations of motion", "गति के समीकरण"),
            ("motion-graphs", "Motion graphs", "गति के ग्राफ"),
        ],
        "review_notes": {
            "position-and-displacement": "Rationalised NCERT Chapter 2 introduces position and displacement briefly within 2.1 to 2.2 rather than as a separate section; topic retained as foundation for the CBSE syllabus items 'frame of reference' and 'motion in a straight line'.",
        },
    },
    ("mathematics", 12, "Applications of Derivatives"): {
        "title_hi": "अवकलज के अनुप्रयोग",
        "unit_label": "Unit III: Calculus",
        "textbook_reference": "NCERT Mathematics Part I, Class XII, Applications of Derivatives",
        "summary": "Rates of change, increasing and decreasing functions, tangents, and local maxima and minima with accessible graph interpretation.",
        "module": "applications_derivatives",
        "questions_module": "applications_derivatives_questions",
        "topics": [
            ("rates-of-change", "Rates of change and tangent slope", "परिवर्तन की दर और स्पर्शरेखा की ढाल"),
            ("increasing-decreasing-extrema", "Increasing, decreasing and extrema", "वर्धमान, ह्रासमान और चरम मान"),
        ],
        "review_notes": {},
    },
    ("chemistry", 12, "Chemical Kinetics"): {
        "title_hi": "रासायनिक बलगतिकी",
        "unit_label": "Unit III: Chemical Kinetics",
        "textbook_reference": "NCERT Chemistry Part I, Class XII, Chemical Kinetics",
        "summary": "Reaction rates, rate laws, zero-order and first-order integrated equations, half-life and Arrhenius plots.",
        "module": "chemical_kinetics",
        "questions_module": "chemical_kinetics_questions",
        "topics": [
            ("rate-laws-and-graphs", "Rate laws, integrated equations and graphs", "वेग नियम, समाकलित समीकरण और ग्राफ"),
            ("arrhenius-and-activation-energy", "Arrhenius equation and activation energy", "आरेनियस समीकरण और सक्रियण ऊर्जा"),
        ],
        "review_notes": {},
    },
    ("biology", 12, "Organisms and Populations"): {
        "title_hi": "जीव और समष्टियाँ",
        "unit_label": "Unit X: Ecology and Environment",
        "textbook_reference": "NCERT Biology, Class XII, Organisms and Populations",
        "summary": "Population attributes, exponential and logistic growth curves, species interactions and age-structure profiles.",
        "module": "organisms_populations",
        "questions_module": "organisms_populations_questions",
        "topics": [
            ("population-growth-and-attributes", "Population attributes and growth curves", "समष्टि के लक्षण और वृद्धि वक्र"),
            ("species-interactions-and-age-structure", "Species interactions and age structure", "जातियों के बीच अंतःक्रिया और आयु संरचना"),
        ],
        "review_notes": {},
    },
}

SHOWCASE.update({
    ("physics", 12, "Current Electricity"): {
        "title_hi": "विद्युत धारा",
        "unit_label": "Unit II: Current Electricity",
        "textbook_reference": "NCERT Physics, Class XII, Current Electricity",
        "summary": "Electric current, drift velocity, Ohm's law, resistivity, series and parallel resistance, and temperature dependence, with spoken interpretations of current-voltage graphs.",
        "module": "current_electricity",
        "questions_module": "current_electricity_questions",
        "requires_independent_review": True,
        "topics": [
            ("current-and-ohms-law", "Electric current and Ohm's law", "विद्युत धारा और ओम का नियम"),
            ("resistance-and-resistivity", "Resistance, resistivity and temperature", "प्रतिरोध, प्रतिरोधकता और तापमान"),
        ],
        "review_notes": {},
    },
    ("mathematics", 11, "Straight Lines"): {
        "title_hi": "सरल रेखाएँ",
        "unit_label": "Unit III: Coordinate Geometry",
        "textbook_reference": "NCERT Mathematics, Class XI, Straight Lines",
        "summary": "Slope, angle of inclination, line equations and intercepts, taught through coordinate descriptions and accessible graph data.",
        "module": "straight_lines",
        "questions_module": "straight_lines_questions",
        "requires_independent_review": True,
        "topics": [
            ("slope-and-inclination", "Slope and angle of inclination", "ढाल और झुकाव कोण"),
            ("equations-and-intercepts", "Equations and intercepts of a line", "रेखा के समीकरण और अंतःखंड"),
        ],
        "review_notes": {},
    },
    ("chemistry", 11, "Chemical Bonding and Molecular Structure"): {
        "title_hi": "रासायनिक बंधन और आणविक संरचना",
        "unit_label": "Unit IV: Chemical Bonding and Molecular Structure",
        "textbook_reference": "NCERT Chemistry, Class XI, Chemical Bonding and Molecular Structure",
        "summary": "Lewis structures, the octet rule, VSEPR shapes, bond polarity and molecular geometry with structured, spoken diagram descriptions.",
        "module": "chemical_bonding",
        "questions_module": "chemical_bonding_questions",
        "requires_independent_review": True,
        "topics": [
            ("lewis-structures-and-octet", "Lewis structures and the octet rule", "लुईस संरचनाएँ और अष्टक नियम"),
            ("vsepr-and-molecular-shapes", "VSEPR theory and molecular shapes", "VSEPR सिद्धांत और अणुओं की आकृतियाँ"),
        ],
        "review_notes": {},
    },
    ("biology", 11, "Cell: The Unit of Life"): {
        "title_hi": "कोशिका: जीवन की इकाई",
        "unit_label": "Unit III: Cell Structure and Function",
        "textbook_reference": "NCERT Biology, Class XI, Cell: The Unit of Life",
        "summary": "Cell theory, prokaryotic and eukaryotic organisation, membrane-bound organelles and their functions, with accessible spatial descriptions.",
        "module": "cell_unit",
        "questions_module": "cell_unit_questions",
        "requires_independent_review": True,
        "topics": [
            ("cell-theory-and-cell-types", "Cell theory and cell types", "कोशिका सिद्धांत और कोशिका के प्रकार"),
            ("organelles-and-functions", "Cell organelles and their functions", "कोशिकांग और उनके कार्य"),
        ],
        "review_notes": {},
    },
})

SYLLABUS_SESSION = "2026-27"
