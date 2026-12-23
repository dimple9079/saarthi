"""Curriculum structure: chapter lists follow the rationalised NCERT textbooks (2023-24 onward),
which the CBSE senior secondary curriculum continues to prescribe. Only the four showcase
chapters have topics with content; everything else is structure only (coming soon)."""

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
        "Continuity and Differentiability", "Application of Derivatives", "Integrals", "Application of Integrals",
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
    ("biology", 12, "Principles of Inheritance and Variation"): {
        "title_hi": "वंशागति तथा विविधता के सिद्धांत",
        "unit_label": "Unit VII: Genetics and Evolution",
        "textbook_reference": "NCERT Biology, Class XII, Chapter 4",
        "summary": "Mendel's experiments on garden pea and the laws of inheritance from monohybrid and dihybrid crosses.",
        "module": "biology",
        "questions_module": "biology_questions",
        "topics": [
            ("monohybrid-cross", "Mendel's monohybrid cross", "मेंडल का एकसंकर क्रॉस"),
            ("dihybrid-cross", "Dihybrid cross", "द्विसंकर क्रॉस"),
        ],
        "review_notes": {},
    },
    ("mathematics", 12, "Matrices and Determinants"): {
        "title_hi": "आव्यूह और सारणिक",
        "unit_label": "Unit II: Algebra",
        "textbook_reference": "NCERT Mathematics Part I, Class XII, Chapters 3 and 4",
        "summary": "Types of matrices and matrix operations; evaluating determinants and using them for area and invertibility.",
        "module": "maths",
        "questions_module": "maths_questions",
        "topics": [
            ("types-and-operations-of-matrices", "Types and operations of matrices", "आव्यूहों के प्रकार और संक्रियाएँ"),
            ("determinants-and-properties", "Determinants and their properties", "सारणिक और उनके गुणधर्म"),
        ],
        "review_notes": {
            "determinants-and-properties": "General properties of determinants are outside the rationalised NCERT text and current CBSE syllabus; presented only as clearly labelled enrichment.",
        },
    },
    ("chemistry", 12, "Electrochemistry"): {
        "title_hi": "वैद्युतरसायन",
        "unit_label": None,
        "textbook_reference": "NCERT Chemistry Part I, Class XII, Chapter 2",
        "summary": "Galvanic cells, electrode potentials, cell emf and the Nernst equation.",
        "module": "chemistry",
        "questions_module": "chemistry_questions",
        "topics": [
            ("electrochemical-cells", "Electrochemical cells", "वैद्युतरासायनिक सेल"),
            ("cell-emf-and-electrode-potential", "Cell EMF and electrode potential", "सेल विद्युत वाहक बल और इलेक्ट्रोड विभव"),
        ],
        "review_notes": {},
    },
}

SYLLABUS_SESSION = "2026-27"
