"""Draft questions for Class XI Chemistry: Chemical Bonding; require independent subject review."""
from app.seed.questions import mcq, num
QUESTIONS = {
 "lewis-structures-and-octet": {
  "practice": [
   mcq("water-lone-pairs", "How many lone pairs are present on the oxygen atom in a simple Lewis structure of H₂O?", ["One", "Two", "Three", "Four"], 1, "Oxygen has six valence electrons. It forms two O–H bonds and retains two lone pairs."),
   num("water-valence-electrons", "How many total valence electrons are present in one H₂O molecule?", 8, "electrons", "Oxygen contributes six and two hydrogen atoms contribute one each, giving eight.", tolerance=0),
  ],
  "assessment": [
   mcq("methane-bonds", "How many single covalent bonds does the carbon atom form in CH₄?", ["One", "Two", "Three", "Four"], 3, "Carbon shares one electron pair with each of four hydrogen atoms."),
   mcq("octet-exception", "Which molecule is commonly described as electron-deficient and an octet-rule exception?", ["CH₄", "NH₃", "BF₃", "H₂O"], 2, "Boron in BF₃ has only six electrons around it in the simple Lewis structure."),
  ],
 },
 "vsepr-and-molecular-shapes": {
  "practice": [
   mcq("co2-shape", "What is the molecular shape of CO₂?", ["Bent", "Linear", "Tetrahedral", "Trigonal pyramidal"], 1, "Carbon has two bonding domains and no lone pairs; they arrange 180 degrees apart."),
   mcq("nh3-shape", "What is the molecular shape of NH₃?", ["Trigonal planar", "Linear", "Trigonal pyramidal", "Bent"], 2, "Nitrogen has three bonding pairs and one lone pair, giving a trigonal pyramidal molecular shape."),
  ],
  "assessment": [
   mcq("water-angle", "Which approximate H–O–H bond angle is associated with a water molecule?", ["180°", "120°", "109.5°", "104.5°"], 3, "Two lone pairs on oxygen compress the bond angle to approximately 104.5 degrees."),
   mcq("lone-pair-repulsion", "Which statement about lone pairs in VSEPR theory is correct?", ["They occupy no space", "They repel less than bonding pairs", "They generally repel more strongly than bonding pairs", "They do not affect bond angles"], 2, "Lone pairs generally exert stronger repulsion and can compress bond angles."),
  ],
 },
}
