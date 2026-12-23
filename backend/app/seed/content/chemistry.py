"""Class XII Chemistry - Electrochemistry. Original explanations aligned to NCERT Chemistry Part I,
Chapter 2 (rationalised edition)."""
from app.seed.blocks import definition, equation, example, key_points, lesson, note, table, text, var

T_CELLS = lesson(
    "An electrochemical cell converts the chemical energy of a spontaneous redox reaction into electrical energy, or uses electrical energy to drive a non-spontaneous reaction. "
    "The Daniell cell is the standard example of a galvanic cell.",
    [
        "Distinguish galvanic and electrolytic cells.",
        "Describe the Daniell cell, its electrodes and its overall reaction.",
        "Identify anode and cathode, and the direction of electron flow.",
        "Explain the role of a salt bridge.",
        "Write cell notation.",
    ],
    [
        definition("Galvanic (voltaic) cell", "A cell in which a spontaneous redox reaction produces electrical energy."),
        definition("Electrolytic cell", "A cell in which external electrical energy drives a non-spontaneous chemical reaction, as in electrolysis."),
        text(
            "The Daniell cell",
            "A zinc rod dips in zinc sulphate solution, and a copper rod dips in copper sulphate solution. The two solutions are connected by a salt bridge, and the two rods are connected by a wire through a voltmeter.",
            "Zinc atoms lose electrons and enter the solution as zinc ions. The electrons travel through the wire to the copper rod, where copper ions from the solution gain them and are deposited as copper metal.",
        ),
        equation(
            "Oxidation half reaction at the anode",
            "Zn(s) → Zn²⁺(aq) + 2e⁻",
            "Solid zinc gives zinc two plus ion in aqueous solution plus two electrons.",
            [var("Zn(s)", "zinc solid", "zinc electrode"), var("e⁻", "electron", "electron released")],
        ),
        equation(
            "Reduction half reaction at the cathode",
            "Cu²⁺(aq) + 2e⁻ → Cu(s)",
            "Copper two plus ion in aqueous solution plus two electrons gives solid copper.",
            [var("Cu²⁺(aq)", "copper two plus, aqueous", "copper ions in solution")],
        ),
        equation(
            "Overall cell reaction",
            "Zn(s) + Cu²⁺(aq) → Zn²⁺(aq) + Cu(s)",
            "Solid zinc plus aqueous copper two plus ion gives aqueous zinc two plus ion plus solid copper.",
            [],
            "When the solutions are 1 molar, the Daniell cell gives a potential of 1.10 volts.",
        ),
        table(
            "Electrodes of a galvanic cell",
            ["Electrode", "Process", "Sign in a galvanic cell", "In the Daniell cell"],
            [["Anode", "Oxidation, loses electrons", "Negative", "Zinc"], ["Cathode", "Reduction, gains electrons", "Positive", "Copper"]],
            "Anode: oxidation, negative, zinc. Cathode: reduction, positive, copper. Electrons flow in the external wire from anode to cathode; conventional current flows from cathode to anode.",
        ),
        text(
            "Salt bridge",
            "A salt bridge is usually an inverted U tube filled with a gel of an inert electrolyte such as potassium chloride or potassium nitrate in agar.",
            "It completes the internal circuit by letting ions move between the two solutions, and it keeps each solution electrically neutral. Without it, charge builds up and the current stops almost immediately.",
        ),
        equation(
            "Cell notation for the Daniell cell",
            "Zn(s) | Zn²⁺(aq) || Cu²⁺(aq) | Cu(s)",
            "Zinc solid, single line, zinc two plus aqueous, double line, copper two plus aqueous, single line, copper solid.",
            [],
            "The anode is written on the left and the cathode on the right. A single vertical line shows a boundary between phases, such as metal and solution. A double vertical line shows the salt bridge.",
        ),
        example(
            "Reading cell notation",
            "For the cell Mg(s) | Mg²⁺(aq) || Ag⁺(aq) | Ag(s), identify the anode, the cathode and the overall reaction.",
            ["Left side is the anode: magnesium is oxidised, Mg gives Mg two plus plus 2 electrons.", "Right side is the cathode: silver ions are reduced, Ag plus plus 1 electron gives Ag.", "Balance electrons: multiply the silver half reaction by 2."],
            "Anode magnesium, cathode silver. Overall: Mg(s) plus 2 Ag⁺(aq) gives Mg²⁺(aq) plus 2 Ag(s).",
        ),
        note("common_mistake", "The signs of anode and cathode are opposite in electrolytic cells: there the anode is positive. The definitions, oxidation at anode and reduction at cathode, never change."),
        key_points(
            "Galvanic cell: spontaneous reaction produces electricity. Electrolytic cell: electricity drives a reaction.",
            "Anode is where oxidation happens; cathode is where reduction happens.",
            "In a galvanic cell electrons flow through the wire from anode to cathode.",
            "The salt bridge completes the circuit and maintains electrical neutrality.",
            "Cell notation: anode on the left, cathode on the right, double line for the salt bridge.",
        ),
    ],
)

T_EMF = lesson(
    "The potential difference between the two electrodes of a galvanic cell is its cell potential, called its electromotive force, or emf, when no current is drawn. "
    "Standard electrode potentials, measured against the standard hydrogen electrode, let us calculate the emf of any cell, and the Nernst equation shows how emf changes with concentration.",
    [
        "Define electrode potential and standard electrode potential.",
        "Describe the standard hydrogen electrode.",
        "Calculate standard cell emf from standard reduction potentials.",
        "Use the Nernst equation at 298 K.",
        "Relate standard emf to Gibbs energy and the equilibrium constant.",
    ],
    [
        definition("Electrode potential", "The potential difference that develops between an electrode and its electrolyte. When all species are at unit concentration, 1 molar, gases at 1 bar, and the temperature is 298 K, it is called the standard electrode potential, E°."),
        definition("Standard hydrogen electrode (SHE)", "A platinum electrode coated with platinum black, dipped in an acidic solution with hydrogen ion concentration 1 molar, with pure hydrogen gas at 1 bar bubbled through it. Its standard potential is assigned the value zero volts at all temperatures. All other electrode potentials are measured against it."),
        text(
            "Reduction potentials",
            "By IUPAC convention, standard electrode potentials are listed as reduction potentials. A more positive value means a greater tendency to be reduced, so the species is a stronger oxidising agent. A more negative value means the metal is more easily oxidised.",
        ),
        table(
            "Selected standard reduction potentials at 298 K",
            ["Half reaction", "E° in volts"],
            [["Zn²⁺ + 2e⁻ → Zn", "−0.76"], ["2H⁺ + 2e⁻ → H₂", "0.00"], ["Cu²⁺ + 2e⁻ → Cu", "+0.34"], ["Ag⁺ + e⁻ → Ag", "+0.80"]],
            "Zinc minus 0.76 volts; hydrogen 0 volts; copper plus 0.34 volts; silver plus 0.80 volts.",
        ),
        equation(
            "Standard cell emf",
            "E°cell = E°cathode − E°anode = E°right − E°left",
            "E naught cell equals E naught cathode minus E naught anode, which is the same as E naught right minus E naught left.",
            [var("E°cell", "E naught cell", "standard emf of the cell", "volt (V)"), var("E°cathode", "E naught cathode", "standard reduction potential of the cathode", "V"), var("E°anode", "E naught anode", "standard reduction potential of the anode", "V")],
            "Use reduction potentials for both electrodes; do not reverse the sign of the anode value before subtracting. A positive E°cell means the cell reaction is spontaneous as written.",
        ),
        example(
            "emf of the Daniell cell",
            "Find the standard emf of Zn(s) | Zn²⁺(aq) || Cu²⁺(aq) | Cu(s).",
            ["Cathode, right: copper, E° equals plus 0.34 volts. Anode, left: zinc, E° equals minus 0.76 volts.", "E°cell equals 0.34 minus minus 0.76, which is 0.34 plus 0.76, equal to 1.10 volts."],
            "Standard emf is 1.10 volts.",
        ),
        equation(
            "Nernst equation for an electrode",
            "E(Mⁿ⁺/M) = E°(Mⁿ⁺/M) − (RT / nF) ln(1 / [Mⁿ⁺])",
            "E for the M n plus over M electrode equals E naught minus R T over n F, times the natural log of 1 over the concentration of M n plus.",
            [var("R", "R", "gas constant, 8.314", "J K⁻¹ mol⁻¹"), var("T", "T", "temperature", "kelvin (K)"), var("n", "n", "number of electrons transferred"), var("F", "F", "Faraday constant, 96487", "C mol⁻¹")],
            "At 298 K, 2.303 R T over F is about 0.059 volts, so the equation becomes E equals E naught minus 0.059 over n, times log base 10 of 1 over the ion concentration.",
        ),
        equation(
            "Nernst equation for the Daniell cell at 298 K",
            "Ecell = E°cell − (0.059 / 2) log([Zn²⁺] / [Cu²⁺])",
            "E cell equals E naught cell minus 0.059 over 2, times log base 10 of the concentration of zinc ions divided by the concentration of copper ions.",
            [var("[Zn²⁺]", "concentration of zinc ions", "molar concentration of Zn²⁺", "mol L⁻¹"), var("[Cu²⁺]", "concentration of copper ions", "molar concentration of Cu²⁺", "mol L⁻¹")],
            "Increasing the copper ion concentration, or decreasing the zinc ion concentration, increases the emf.",
        ),
        example(
            "Using the Nernst equation",
            "Calculate the emf of a Daniell cell at 298 K when zinc ion concentration is 0.1 molar and copper ion concentration is 1 molar.",
            ["E°cell equals 1.10 volts and n equals 2.", "Ratio of zinc to copper ion concentration equals 0.1 divided by 1, which is 0.1. log of 0.1 equals minus 1.", "Ecell equals 1.10 minus 0.0295 times minus 1, which is 1.10 plus 0.0295."],
            "Ecell is about 1.13 volts.",
        ),
        equation(
            "Gibbs energy and equilibrium constant",
            "ΔrG° = −nFE°cell ;  E°cell = (0.059 / n) log Kc (at 298 K)",
            "Delta r G naught equals minus n F E naught cell. Also, at 298 K, E naught cell equals 0.059 over n, times log base 10 of K c.",
            [var("ΔrG°", "delta r G naught", "standard Gibbs energy change of reaction", "J mol⁻¹"), var("Kc", "K c", "equilibrium constant")],
            "A positive E°cell gives a negative ΔrG°, so the reaction is spontaneous. For the Daniell cell, ΔrG° equals minus 2 times 96487 times 1.10, about minus 212 kilojoules per mole.",
        ),
        note("tip", "At equilibrium the cell can do no more work, so Ecell becomes zero. That is why the Nernst equation with Ecell equal to zero gives the equilibrium constant."),
        key_points(
            "Standard hydrogen electrode has E° equal to zero by convention.",
            "E°cell equals E°cathode minus E°anode, using reduction potentials.",
            "At 298 K the Nernst factor is 0.059 divided by n.",
            "Daniell cell: E°cell equals 1.10 volts.",
            "ΔrG° equals minus n F E°cell; positive emf means spontaneous reaction.",
        ),
    ],
)

TOPICS = {"electrochemical-cells": T_CELLS, "cell-emf-and-electrode-potential": T_EMF}

SOURCES = [
    {
        "title": "Chemistry Part I, Textbook for Class XII, Chapter 2: Electrochemistry",
        "publisher": "NCERT",
        "detail": "Rationalised edition (2023-24 onward). Standard potentials and constants as tabulated in NCERT; explanations and examples in SAARTHI are original.",
        "url": "https://ncert.nic.in/textbook/pdf/lech102.pdf",
    },
    {
        "title": "CBSE Senior Secondary Curriculum, Chemistry (Class XII): Electrochemistry",
        "publisher": "CBSE",
        "detail": "Syllabus scope reference.",
        "url": "https://cbseacademic.nic.in/curriculum_2026.html",
    },
]
