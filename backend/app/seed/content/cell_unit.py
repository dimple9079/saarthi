"""Class XI Biology: Cell: The Unit of Life. Accessible structured draft lessons."""
from app.seed.blocks import definition, key_points, lesson, note, table, text

T_CELL_TYPES = lesson(
 "The cell is the basic structural and functional unit of life. Cell theory explains the common cellular basis of organisms, while prokaryotic and eukaryotic cells differ in the organisation of their genetic material and membrane-bound compartments.",
 ["State the main points of cell theory.", "Distinguish prokaryotic and eukaryotic cells.", "Describe the basic organisation of a typical cell.", "Relate cell structures to their functions."],
 [
  definition("Cell", "A cell is the basic structural and functional unit of living organisms. Organisms may consist of one cell or many cells."),
  text("Cell theory", "The classical cell theory states that living organisms are composed of cells and cell products, the cell is the basic unit of life, and new cells arise from pre-existing cells by cell division. The theory was developed through the work of Schleiden, Schwann and Virchow."),
  table("Prokaryotic and eukaryotic cells", ["Feature", "Prokaryotic cell", "Eukaryotic cell"], [["Nuclear region", "Nucleoid; no membrane-bound nucleus", "Membrane-bound nucleus"], ["Membrane-bound organelles", "Absent", "Present in typical cells"], ["Genetic material", "Usually a circular DNA molecule in the nucleoid; additional plasmids may occur", "Linear chromosomes inside the nucleus"], ["Ribosomes", "70S", "80S in cytoplasm; 70S in mitochondria and plastids"], ["Typical examples", "Bacteria and archaea", "Protists, fungi, plants and animals"]], "Prokaryotes lack a membrane-bound nucleus and typical membrane-bound organelles. Eukaryotes have a nucleus and compartmentalised organelles."),
  text("Spatial description of a typical eukaryotic cell", "Imagine the cell as a bounded three-dimensional space. The plasma membrane forms its outer boundary. Cytoplasm fills the region inside. The nucleus is a large membrane-bound compartment, usually not at the exact edge, and contains chromosomes. Other organelles are distributed through the cytoplasm; their positions vary by cell type."),
  note("common_mistake", "Not every eukaryotic cell has the same shape or every organelle. Mature mammalian red blood cells, for example, lack a nucleus. Plant cells commonly have a cell wall, plastids and a large central vacuole; animal cells do not have a cellulose cell wall."),
  key_points("Cells are the basic structural and functional units of life.", "Classical cell theory includes the idea that new cells arise from pre-existing cells.", "Prokaryotic cells lack a membrane-bound nucleus; eukaryotic cells have one.", "Cell structures vary with organism and function."),
 ],
)

T_ORGANELLES = lesson(
 "Eukaryotic cells contain specialised organelles. Each organelle has a structure suited to its role, and the organelles work together to maintain the cell.",
 ["Describe the plasma membrane and nucleus.", "Match major organelles with their functions.", "Compare rough and smooth endoplasmic reticulum.", "Explain the roles of mitochondria, plastids, Golgi apparatus and lysosomes."],
 [
  table("Major cell organelles and their functions", ["Organelle", "Accessible structural description", "Main function"], [["Nucleus", "A membrane-bound compartment containing chromatin and a nucleolus", "Stores most genetic information and helps control cell activities"], ["Mitochondrion", "Usually oval, with an inner membrane folded into cristae", "Aerobic respiration and ATP production"], ["Rough endoplasmic reticulum", "Membrane network with ribosomes on its surface", "Synthesis and processing of many proteins"], ["Smooth endoplasmic reticulum", "Membrane network without attached ribosomes", "Lipid synthesis and roles in detoxification"], ["Golgi apparatus", "Stacks of flattened membrane-bound sacs", "Modifies, sorts and packages molecules"], ["Lysosome", "Small membrane-bound sac containing digestive enzymes", "Intracellular digestion and recycling"], ["Chloroplast", "Plastid with internal thylakoid membranes; stacks are called grana", "Photosynthesis in plants and algae"], ["Vacuole", "Membrane-bound compartment; plant cells often have a large central one", "Storage and maintenance of turgor in plant cells"]], "The nucleus stores genetic information; mitochondria make much of the cell's ATP; endoplasmic reticulum helps make proteins and lipids; Golgi modifies and packages; lysosomes digest; chloroplasts photosynthesise; vacuoles store materials and help maintain turgor."),
  definition("Plasma membrane", "The plasma membrane is a selectively permeable boundary made mainly of a phospholipid bilayer with embedded proteins. It regulates movement of substances into and out of the cell."),
  text("Membrane organisation", "In the fluid mosaic model, phospholipids form a flexible bilayer. Their hydrophilic heads face the watery environments on either side, while hydrophobic tails face inward toward one another. Proteins are embedded in or associated with the bilayer and perform transport, receptor and other functions."),
  text("Mitochondrion: spoken diagram", "A mitochondrion has an outer membrane and a highly folded inner membrane. The folds are called cristae. The compartment enclosed by the inner membrane is the matrix. The folds increase membrane surface area for processes involved in ATP production."),
  text("Chloroplast: spoken diagram", "A chloroplast is surrounded by an envelope of two membranes. Inside is the stroma. Flattened membrane sacs called thylakoids are arranged in stacks called grana; connecting lamellae link the stacks. The thylakoid membranes contain chlorophyll and are the site of the light-dependent reactions."),
  key_points("The plasma membrane is selectively permeable and follows the fluid mosaic model.", "Mitochondrial cristae are folds of the inner membrane.", "Rough ER has ribosomes; smooth ER does not.", "Golgi modifies and packages; lysosomes digest; chloroplasts carry out photosynthesis."),
 ],
)

TOPICS = {"cell-theory-and-cell-types": T_CELL_TYPES, "organelles-and-functions": T_ORGANELLES}
SOURCES = [
 {"title": "Biology Textbook for Class XI, chapter Cell: The Unit of Life", "publisher": "NCERT", "detail": "Official textbook portal; cell structures and terminology. SAARTHI descriptions are original.", "url": "https://ncert.nic.in/textbook.php"},
 {"title": "Senior Secondary Curriculum 2026-27, Biology", "publisher": "CBSE", "detail": "Curriculum alignment reference.", "url": "https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart2/Biology_SecP2_2026-27.pdf"},
]
