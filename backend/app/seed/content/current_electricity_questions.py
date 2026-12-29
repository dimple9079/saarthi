"""Draft questions for Class XII Physics: Current Electricity; require independent subject review."""
from app.seed.questions import mcq, num
QUESTIONS = {
 "current-and-ohms-law": {
  "practice": [
   mcq("current-unit", "Which quantity is equal to one coulomb of charge flowing per second?", ["One ampere", "One volt", "One ohm", "One watt"], 0, "Current is charge per unit time. One coulomb per second is one ampere."),
   num("current-charge", "A charge of 12 coulombs passes a wire cross-section in 3 seconds. Find the current in amperes.", 4, "A", "I = Q/t = 12/3 = 4 amperes.", tolerance=0),
  ],
  "assessment": [
   mcq("electron-direction", "In a metallic wire, conventional current is directed:", ["Along electron drift", "Opposite to electron drift", "Perpendicular to electron drift", "Randomly"], 1, "Electrons are negatively charged, so their drift is opposite to conventional current."),
   num("ohm-current", "A 10 ohm resistor is connected to 5 volts. Find current in amperes.", 0.5, "A", "I = V/R = 5/10 = 0.5 ampere.", tolerance=0),
  ],
 },
 "resistance-and-resistivity": {
  "practice": [
   mcq("length-resistance", "If the length of a uniform wire is doubled while its material and area stay unchanged, its resistance:", ["Halves", "Doubles", "Becomes four times", "Does not change"], 1, "R = rho L/A, so resistance is directly proportional to length."),
   num("series-resistance", "Two resistors of 4 ohms and 7 ohms are connected in series. Find equivalent resistance in ohms.", 11, "ohm", "Series resistances add: 4 + 7 = 11 ohms.", tolerance=0),
  ],
  "assessment": [
   mcq("resistivity-unit", "What is the SI unit of resistivity?", ["Ohm", "Ohm metre", "Ohm per metre", "Siemens"], 1, "From R = rho L/A, resistivity has unit ohm metre."),
   num("parallel-resistance", "Two 8 ohm resistors are connected in parallel. Find equivalent resistance in ohms.", 4, "ohm", "For two equal resistors in parallel, equivalent resistance is half of either resistance: 4 ohms.", tolerance=0),
  ],
 },
}
