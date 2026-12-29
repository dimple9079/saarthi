"""Class XI Chemistry: Chemical Bonding and Molecular Structure. Accessible, structured draft lessons."""
from app.seed.blocks import definition, example, key_points, lesson, note, table, text

T_LEWIS = lesson(
 "A Lewis representation shows valence electrons as dots and shared electron pairs as covalent bonds. The octet rule is a useful introductory pattern, but it has important exceptions.",
 ["Count valence electrons for simple molecules and ions.", "Explain ionic and covalent bonding.", "Use Lewis structures to show shared and lone pairs.", "Recognise common octet-rule exceptions."],
 [
  definition("Ionic bond", "An ionic bond is the electrostatic attraction between oppositely charged ions, commonly formed after electron transfer from one atom to another."),
  definition("Covalent bond", "A covalent bond forms when atoms share one or more pairs of electrons. A shared pair is represented by a line between the atoms in a Lewis structure."),
  definition("Octet rule", "Many main-group atoms tend to form bonds so that they have eight electrons in their valence shell, resembling a noble-gas configuration. Hydrogen follows a duet pattern with two electrons."),
  text("Reading a Lewis structure", "For water, H₂O, oxygen is the central atom. It forms one shared pair with each hydrogen and retains two lone pairs. A spoken diagram description is: oxygen at the centre; one single bond to hydrogen on the left; one single bond to hydrogen on the right; two lone pairs remain on oxygen.", "For carbon dioxide, CO₂, carbon is central and forms a double bond to each oxygen. The structure is O equals C equals O. Each oxygen has two lone pairs; carbon has four shared pairs around it."),
  table("Simple Lewis-structure descriptions", ["Species", "Bonding description", "Lone pairs on central atom"], [["H₂O", "Two O–H single bonds", "Two"], ["NH₃", "Three N–H single bonds", "One"], ["CH₄", "Four C–H single bonds", "Zero"], ["CO₂", "Two C=O double bonds", "Zero"]], "Water has two bonds and two lone pairs on oxygen; ammonia has three bonds and one lone pair on nitrogen; methane has four bonds and no central lone pair; carbon dioxide has two double bonds around carbon."),
  note("common_mistake", "The octet rule is not universal. Electron-deficient molecules such as BF₃, odd-electron species such as NO, and expanded-valence descriptions in some compounds do not fit the simple octet pattern."),
  example("Valence electrons in water", "How many valence electrons are present in one H₂O molecule?", ["Oxygen contributes 6 valence electrons.", "Each of the two hydrogen atoms contributes 1.", "Total = 6 + 1 + 1 = 8 valence electrons."], "H₂O has 8 valence electrons in total. Two pairs are shared in O–H bonds and two pairs remain as lone pairs on oxygen."),
  key_points("Lewis dots represent valence electrons; a line represents one shared electron pair.", "Ionic bonding involves attraction between oppositely charged ions.", "Covalent bonding involves shared electron pairs.", "Hydrogen follows a duet; the octet rule has recognised exceptions."),
 ],
)

T_VSEPR = lesson(
 "VSEPR theory predicts molecular shape by considering repulsion between electron domains around a central atom. Lone pairs generally repel more strongly than bonding pairs and can reduce bond angles.",
 ["State the basic VSEPR idea.", "Count bonding and lone-pair domains around a central atom.", "Identify common molecular shapes and approximate bond angles.", "Explain why lone pairs change molecular geometry."],
 [
  definition("Electron-domain repulsion", "Electron domains around a central atom arrange themselves as far apart as possible to reduce repulsion. A single, double or triple bond counts as one domain for the basic shape prediction."),
  table("Common molecular shapes", ["Molecule", "Domains around central atom", "Molecular shape", "Approximate bond angle"], [["CO₂", "2 bonding, 0 lone pairs", "Linear", "180°"], ["BF₃", "3 bonding, 0 lone pairs", "Trigonal planar", "120°"], ["CH₄", "4 bonding, 0 lone pairs", "Tetrahedral", "109.5°"], ["NH₃", "3 bonding, 1 lone pair", "Trigonal pyramidal", "107°"], ["H₂O", "2 bonding, 2 lone pairs", "Bent or V-shaped", "104.5°"]], "Carbon dioxide is linear; boron trifluoride is trigonal planar; methane is tetrahedral; ammonia is trigonal pyramidal; water is bent."),
  text("Spatial descriptions for a blind learner", "Linear means the two outer atoms lie in opposite directions from the central atom, making one straight line. Trigonal planar means three outer atoms are arranged around the central atom in one flat plane, separated by about 120 degrees.", "Tetrahedral means four outer atoms point toward the four corners of a tetrahedron around the central atom. Trigonal pyramidal has three bonded atoms forming a triangular base and the central atom above that base. Bent means the two bonds form a V rather than a straight line."),
  text("Why bond angles decrease", "Methane has four bonding pairs and an ideal tetrahedral angle of about 109.5 degrees. Ammonia has one lone pair, which repels more strongly and compresses the H–N–H angle to about 107 degrees. Water has two lone pairs, so its H–O–H angle is compressed further to about 104.5 degrees."),
  example("Predicting the shape of ammonia", "Predict the shape of NH₃ using VSEPR theory.", ["Nitrogen is the central atom.", "Nitrogen forms three N–H bonds and retains one lone pair.", "There are four electron domains, with one lone pair.", "The electron-domain arrangement is tetrahedral; the molecular shape considering atom positions is trigonal pyramidal."], "NH₃ is trigonal pyramidal, with an H–N–H angle of approximately 107 degrees."),
  key_points("Count electron domains around the central atom.", "Lone pairs occupy space and generally repel more strongly than bonding pairs.", "Molecular shape names describe the positions of atoms, not lone pairs.", "Typical shapes: linear, trigonal planar, tetrahedral, trigonal pyramidal and bent."),
 ],
)

TOPICS = {"lewis-structures-and-octet": T_LEWIS, "vsepr-and-molecular-shapes": T_VSEPR}
SOURCES = [
 {"title": "Chemistry Textbook for Class XI, chapter Chemical Bonding and Molecular Structure", "publisher": "NCERT", "detail": "Official textbook portal; chapter concepts and terminology. SAARTHI explanations are original.", "url": "https://ncert.nic.in/textbook.php"},
 {"title": "Senior Secondary Curriculum 2026-27, Chemistry", "publisher": "CBSE", "detail": "Curriculum alignment reference.", "url": "https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart2/Chemistry_SecP2_2026-27.pdf"},
]
