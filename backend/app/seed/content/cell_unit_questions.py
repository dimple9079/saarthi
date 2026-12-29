"""Draft questions for Class XI Biology: Cell: The Unit of Life; require independent subject review."""
from app.seed.questions import mcq
QUESTIONS = {
 "cell-theory-and-cell-types": {
  "practice": [
   mcq("prokaryote-nucleus", "Which feature is absent in a typical prokaryotic cell?", ["Plasma membrane", "Ribosomes", "Membrane-bound nucleus", "Cytoplasm"], 2, "Prokaryotic cells have a nucleoid rather than a membrane-bound nucleus."),
   mcq("cell-unit", "According to cell theory, the basic structural and functional unit of life is the:", ["Organ", "Cell", "Tissue", "Organelle"], 1, "Cell theory identifies the cell as the basic structural and functional unit of life."),
  ],
  "assessment": [
   mcq("eukaryotic-organelle", "Which structure is characteristic of eukaryotic cells but absent as a membrane-bound compartment in prokaryotes?", ["Nucleus", "Ribosome", "Plasma membrane", "Cytoplasm"], 0, "Eukaryotic cells contain a membrane-bound nucleus; prokaryotes have a nucleoid."),
   mcq("cell-origin", "The classical cell theory states that new cells arise from:", ["Non-living matter in every generation", "Pre-existing cells", "Only from nuclei", "Chloroplasts"], 1, "Virchow's contribution is commonly expressed as cells arise from pre-existing cells."),
  ],
 },
 "organelles-and-functions": {
  "practice": [
   mcq("mitochondria-function", "Which organelle is a major site of ATP production during aerobic respiration?", ["Golgi apparatus", "Mitochondrion", "Lysosome", "Vacuole"], 1, "Mitochondria carry out important stages of aerobic respiration and ATP production."),
   mcq("rough-er", "Ribosomes attached to the surface of which organelle give it a rough appearance?", ["Smooth ER", "Rough ER", "Golgi apparatus", "Lysosome"], 1, "Rough endoplasmic reticulum has ribosomes attached to its cytosolic surface."),
  ],
  "assessment": [
   mcq("chloroplast-grana", "Stacks of thylakoids in a chloroplast are called:", ["Cristae", "Grana", "Cisternae", "Nucleoli"], 1, "Thylakoids are arranged in stacks called grana."),
   mcq("golgi-function", "Which organelle modifies, sorts and packages many cellular products?", ["Golgi apparatus", "Mitochondrion", "Nucleoid", "Ribosome"], 0, "The Golgi apparatus modifies, sorts and packages molecules for their destinations."),
  ],
 },
}
