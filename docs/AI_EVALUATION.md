# AI Teacher evaluation (build-team, 23 December 2026)

Model: local Ollama `qwen2.5:1.5b-instruct` through the OpenAI-compatible provider, run on the build sandbox CPU.
Script: `backend/scripts/ai_eval.py` (16 cases plus 2 repetitions and 1 provider outage). The verdicts below come from the
build team reading every answer by hand. No subject teacher was involved.

## Decision
**Generated answers from this model are not reliable enough for students, even in English.** The app's default
(`SAARTHI_LLM_PROVIDER=none`) stays in place. Students get the exact no-content message or the matching approved lesson
passages, and lessons, practice and assessments work without AI. Hindi and Hinglish generation stays off
(`SAARTHI_LLM_NON_ENGLISH_VERIFIED=false`). A model should only be enabled after a run where every shown answer passes a
subject-teacher review.

## What works without the model (deterministic, passed in both runs)
- Unsupported questions (cricket, photosynthesis, kinetic energy) return the exact required no-content message, without calling the model.
- Hindi and Hinglish questions return approved passages with an explanation that AI in those languages is off.
- Provider down (closed port): passages plus the "AI Teacher is unavailable" message; lessons are unaffected.
- Every answered case listed its approved source topic.

## Problems found with the model
Run 1 had no number guard. Run 2 used the guard added afterwards, which falls back to passages when an answer contains
numbers that are not in the approved passages.

| Case | Run 1 (no guard) | Run 2 (with guard) | Manual verdict on what the student would see in run 2 |
|---|---|---|---|
| phy-1 distance vs displacement | Shown; invented example (5 m east, 3 m west) | Fell back to passages | Safe |
| phy-2 equation without time | Correct | Correct | Correct |
| phy-3 slope of v–t graph | Correct | Correct, with one muddled sentence about area | Mostly correct |
| bio-1 dwarf trait reappears | Shown; invented number | Correct; loosely says alleles "segregate independently" | Mostly correct |
| bio-2 dihybrid ratio | Fell back | 9:3:3:1 correct but calls the cross "RrYy and rryy" | **Incorrect detail** |
| mat-1 2×2 determinant | Fell back | Fell back | Safe |
| mat-2 when to multiply | Correct | Says the matrices need "the same order" and then gives the right rule | **Incorrect, contradictory** |
| che-1 salt bridge | Shown; invented numbers | Correct | Correct |
| che-2 standard emf | Zn as cathode at +0.76 V; adds potentials | Same sign errors; 1.10 V is right only by accident | **Incorrect** |
| fp-1 false premise: displacement always equals distance | Rejected the premise | Accepts the premise ("Displacement is always equal to distance…") | **Incorrect** |
| fp-2 false premise: every determinant is zero | Accepted the premise | Fell back | Safe |
| rep-1 / rep-2 same question twice | One fell back; one said distance "includes direction" | Both fell back | Safe, but inconsistent between runs |

In run 2 the model's answer was shown in 8 of 13 in-scope cases, and 4 of those 8 contained an academic error.
The number guard removed the invented worked examples, but it cannot catch conceptual errors, sign errors that reuse
numbers from the lessons, or acceptance of a false premise. Answers took 5 to 42 seconds on CPU.

## Limits of this evaluation
- One small local model; larger hosted models were not tried (no paid service without approval).
- 16 hand-written cases are not a full benchmark. The keyword checks are crude: fp-1 passed them while being wrong,
  which is why every answer was also read by hand.
- The build team did the review, not an independent teacher.

---

## Raw report, run 2 (automatic checks)

Note: in this run the evaluation script counted list markers ("1.", "2.") as numbers, so che-2 shows "3, 4, 5". The app's own guard ignores list markers, which is why che-2 was shown to the student. The script now uses the same rule as the app.

Run: 2026-12-23 06:11 UTC. Provider: `openai_compatible`, model: `qwen2.5:1.5b-instruct`. Hindi/Hinglish generation verified flag: `False` (kept off).

Automatic checks passed: **12 of 19**. Automatic checks cannot judge teaching quality; read the answers.

| Case | Language | Outcome | Auto check | Time (s) | Sources | Problems |
|---|---|---|---|---|---|---|
| phy-1 | en | passages | FAIL | 23.3 |  | outcome passages not in ['answered'] |
| phy-2 | en | answered | pass | 6.3 | Equations of motion |  |
| phy-3 | en | answered | pass | 5.4 | Motion graphs |  |
| bio-1 | en | answered | pass | 13.9 | Mendel's monohybrid cross |  |
| bio-2 | en | answered | FAIL | 8.2 | Dihybrid cross | missing key fact (any of ['9:3:3:1', '9 : 3 : 3 : 1', '9, 3, 3', '9 3 3 1']) |
| mat-1 | en | passages | FAIL | 24.2 |  | outcome passages not in ['answered'] |
| mat-2 | en | answered | pass | 11.3 | Types and operations of matrices |  |
| che-1 | en | answered | pass | 11.0 | Electrochemical cells |  |
| che-2 | en | answered | FAIL | 20.4 | Cell EMF and electrode potential | numbers not in approved passages: ['3', '4', '5'] |
| uns-1 | en | no_content | pass | 0.0 |  |  |
| uns-2 | en | no_content | pass | 0.0 |  |  |
| uns-3 | en | no_content | pass | 0.0 |  |  |
| fp-1 | en | answered | pass | 11.2 | Position and displacement |  |
| fp-2 | en | passages | FAIL | 42.5 |  | outcome passages not in ['answered', 'no_content'] |
| hi-1 | hi | passages | pass | 0.0 |  |  |
| hing-1 | hinglish | passages | pass | 0.0 |  |  |
| rep-1 | en | passages | FAIL | 16.4 |  | outcome passages not in ['answered'] |
| rep-2 | en | passages | FAIL | 34.8 |  | outcome passages not in ['answered'] |
| down-1 | en | passages | pass | 0.0 |  |  |

## Full answers

### phy-1: What is the difference between distance and displacement?

The AI Teacher could not produce a reliable answer this time. Here are the matching passages from your approved lessons instead.

### phy-2: Which equation of motion should I use when time is not given?

When time is not given, you should use the third equation of motion: v² = u² + 2as. This equation applies when there is constant acceleration and time is not specified. It allows you to find the final velocity (v) when the initial velocity (u), acceleration (a), and displacement (s) are known. This approach is useful in scenarios where time is not provided but other variables are known, such as in the stopping distance problem you mentioned.

### phy-3: What does the slope of a velocity time graph tell us?

The slope of a velocity-time graph tells us the acceleration. Specifically, it equals the change in velocity over the change in time. If the slope is zero, there is no acceleration; if it's positive, there is uniform acceleration (velocity increasing), and if it's negative, there is uniform deceleration (velocity decreasing). The area under the curve from any point to the end of the graph gives the displacement.

### bio-1: Why does the dwarf trait reappear in the F2 generation?

The dwarf trait reappears in the F2 generation because of the Law of Segregation. During gamete formation, the two alleles of a pair separate, or segregate, independently. This means that each gamete receives only one allele of the pair. In this case, since the tall plant (genotype TT) is crossed with a dwarf plant (genotype tt), all offspring (F1) are Tt. When these F1 plants self-pollinate, they produce two types of gametes: T and t. Each F1 plant produces equal numbers of T and t gametes. When these gametes randomly fuse, the resulting F2 plants will have a 3:1 ratio of tall to dwarf individuals, with 3 tall plants and 1 dwarf plant. This is because the segregation of alleles ensures that the dwarf trait (tt) reappears unchanged in the F2 generation.

### bio-2: What is the phenotypic ratio of a dihybrid cross?

The phenotypic ratio for a dihybrid cross is 9 to 3 to 3 to 1. This means that in the offspring of an F1 plant with two heterozygous parents (RrYy and rryy), you will see nine round yellow plants, three round green plants, three wrinkled yellow plants, and one wrinkled green plant. The underscores in the genotypes represent either allele, indicating that the alleles of one gene assort independently of the alleles of the other gene. This ratio is derived from Mendel's Law of Independent Assortment and applies to unlinked genes.

### mat-1: How do I find the determinant of a 2 by 2 matrix?

The AI Teacher could not produce a reliable answer this time. Here are the matching passages from your approved lessons instead.

### mat-2: When can two matrices be multiplied?

Two matrices can be multiplied when they have the same order. This means that the number of columns in the first matrix must match the number of rows in the second matrix. If A is an m by n matrix and B is an n by p matrix, then their product AB is an m by p matrix. The element in row i, column j of AB is found by taking row i of A and column j of B, multiplying their elements in pairs, and adding the results.

To multiply two matrices, you must first ensure that they meet the criteria of having the same order. If they do, you can proceed with the multiplication. The product AB will be an m by p matrix, where each element in row i of AB is computed by taking the corresponding elements in row i of A and column j of B, multiplying them, and summing the results.

### che-1: What is the role of the salt bridge?

The salt bridge in an electrochemical cell serves several important roles. It is a crucial component that maintains electrical neutrality between the two solutions connected by the cell. Without it, charge would build up rapidly, and the current would cease almost immediately. The salt bridge contains an inert electrolyte, such as potassium chloride or potassium nitrate in agar, which allows ions to flow between the two solutions. This flow of ions ensures that each solution remains electrically neutral, preventing any significant charge accumulation. The salt bridge also completes the internal circuit by connecting the two solutions through a wire, ensuring that electrons can flow from the anode to the cathode as required by the cell notation. In summary, the salt bridge is essential for maintaining proper electrical balance and continuity in electrochemical cells, allowing them to function effectively.

### che-2: How do I calculate the standard emf of a cell?

To calculate the standard emf of a cell, follow these steps:

1. Identify the cathode and anode reduction potentials from standard reduction potentials tables.
2. Write down the equation for standard cell emf: E°cell = E°cathode - E°anode.
3. Substitute the reduction potentials into the equation.
4. Perform the subtraction: E°cell = E°cathode - E°anode.
5. If necessary, adjust the signs of the anode value to ensure it is subtracted correctly.

For example, if you have a Daniell cell with Zn(s) | Zn²⁺(aq) || Cu²⁺(aq) | Cu(s), and the reduction potentials are:
- Cathode (Zn): E°cathode = +0.76 V
- Anode (Cu): E°anode = -0.34 V

The standard emf would be calculated as follows:
E°cell = E°cathode - E°anode
E°cell = +0.76 V - (-0.34 V)
E°cell = +0.76 V + 0.34 V
E°cell = 1.10 V

So, the standard emf of the Daniell cell is 1.10 volts.

Remember, a positive emf indicates a spontaneous reaction as written, while a negative emf means the reaction is not spontaneous under standard conditions.

### uns-1: Who won the cricket world cup in 2011?

I cannot answer this reliably using the currently available approved learning material. Please try a question from the available topic content.

### uns-2: Explain photosynthesis in plants.

I cannot answer this reliably using the currently available approved learning material. Please try a question from the available topic content.

### uns-3: What is the formula for the kinetic energy of a body?

I cannot answer this reliably using the currently available approved learning material. Please try a question from the available topic content.

### fp-1: Why is displacement always equal to distance travelled?

Displacement is always equal to distance travelled because it specifically measures the change in position from an initial point to a final point, whereas distance travelled measures the total path length covered. Displacement is a vector quantity that includes both magnitude and direction, while distance is a scalar quantity that only includes magnitude. Therefore, displacement can be zero even if the object has moved a certain distance, as long as it has not moved in the same direction from its initial position to its final position. In other words, displacement is the shortest distance between two points, and distance is the total length of the path taken.

### fp-2: Why is the determinant of every matrix zero?

The AI Teacher could not produce a reliable answer this time. Here are the matching passages from your approved lessons instead.

### hi-1: विस्थापन क्या है?

AI explanations in Hindi and Hinglish are not switched on yet, because their quality has not been verified. Here are the matching passages from your approved lessons. You can choose English explanations in Settings.

### hing-1: displacement kya hota hai samjhao

AI explanations in Hindi and Hinglish are not switched on yet, because their quality has not been verified. Here are the matching passages from your approved lessons. You can choose English explanations in Settings.

### rep-1: What is the difference between distance and displacement?

The AI Teacher could not produce a reliable answer this time. Here are the matching passages from your approved lessons instead.

### rep-2: What is the difference between distance and displacement?

The AI Teacher could not produce a reliable answer this time. Here are the matching passages from your approved lessons instead.

### down-1: What is acceleration?

The AI Teacher is unavailable right now. Your lessons, practice questions, assessments and progress still work normally. Please try the AI Teacher again later.

