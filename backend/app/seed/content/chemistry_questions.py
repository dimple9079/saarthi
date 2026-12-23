"""Original practice and assessment questions for Class XII Chemistry, Electrochemistry.
Standard potentials are taken from the approved lesson table (Zn −0.76 V, H 0 V, Cu +0.34 V, Ag +0.80 V).
Every answer was worked out by hand; self-consistency is checked in tests/test_phase2.py."""
from app.seed.questions import mcq, num

QUESTIONS = {
    "electrochemical-cells": {
        "practice": [
            mcq("anode-process", "What happens at the anode of a galvanic cell?",
                ["Reduction", "Oxidation", "Both oxidation and reduction", "Neither; it only conducts"], 1,
                "Oxidation always takes place at the anode and reduction at the cathode. In the Daniell cell, zinc is oxidised at the anode."),
            mcq("salt-bridge-role", "What is the main job of the salt bridge?",
                ["To supply electrons to the cathode", "To complete the internal circuit and keep each solution electrically neutral", "To speed up the reaction as a catalyst", "To stop ions from moving"], 1,
                "The salt bridge lets ions move between the two solutions, completing the circuit and preventing charge from building up."),
            num("zn-electrons", "In the anode half reaction Zn(s) gives Zn²⁺(aq) plus electrons, how many electrons are released per zinc atom?", 2, "electrons",
                "Zinc goes from charge 0 to charge plus 2, so each zinc atom releases 2 electrons.", tolerance=0),
        ],
        "assessment": [
            mcq("notation-left", "In cell notation such as Zn(s) | Zn²⁺(aq) || Cu²⁺(aq) | Cu(s), which electrode is written on the left?",
                ["The cathode", "The anode", "The salt bridge", "The more positive electrode"], 1,
                "By convention the anode is written on the left and the cathode on the right. The double vertical line is the salt bridge."),
            mcq("electron-flow", "In a galvanic cell, in which direction do electrons flow through the external wire?",
                ["From cathode to anode", "From anode to cathode", "Through the salt bridge", "They do not flow"], 1,
                "Electrons are released by oxidation at the anode and travel through the wire to the cathode. Conventional current flows the other way."),
            mcq("daniell-cathode", "In the Daniell cell, which electrode is the cathode?",
                ["Zinc", "Copper", "The salt bridge", "The voltmeter"], 1,
                "Copper ions gain electrons and are deposited as copper on the copper rod, so copper is where reduction happens: the cathode."),
            mcq("electrolytic-def", "What is an electrolytic cell?",
                ["A cell in which a spontaneous reaction produces electricity", "A cell in which external electrical energy drives a non-spontaneous reaction", "A cell with no electrodes", "Another name for the Daniell cell"], 1,
                "In an electrolytic cell, electrical energy from outside drives a non-spontaneous reaction, as in electrolysis. A galvanic cell does the opposite."),
            num("mg-ag-ratio", "For the cell Mg(s) | Mg²⁺(aq) || Ag⁺(aq) | Ag(s), how many silver ions are reduced for each magnesium atom oxidised in the balanced overall reaction?", 2, "silver ions",
                "Magnesium releases 2 electrons and each silver ion takes 1 electron, so the silver half reaction is multiplied by 2: Mg plus 2 Ag⁺ gives Mg²⁺ plus 2 Ag.", tolerance=0),
        ],
    },
    "cell-emf-and-electrode-potential": {
        "practice": [
            num("she-zero", "What is the standard electrode potential assigned to the standard hydrogen electrode, in volts?", 0, "V",
                "By convention the standard hydrogen electrode is assigned zero volts at all temperatures, and other potentials are measured against it.", tolerance=0.001),
            num("zn-ag-emf", "Using the table, Zn minus 0.76 volts and Ag plus 0.80 volts, find the standard emf of Zn(s) | Zn²⁺(aq) || Ag⁺(aq) | Ag(s), in volts.", 1.56, "V",
                "E naught cell equals E naught cathode minus E naught anode: 0.80 minus minus 0.76, which is 0.80 plus 0.76, equal to 1.56 volts.", tolerance=0.01),
            mcq("strongest-oxidant", "From the table of standard reduction potentials, which ion is the strongest oxidising agent?",
                ["Zn²⁺", "H⁺", "Cu²⁺", "Ag⁺"], 3,
                "A more positive reduction potential means a greater tendency to be reduced. Ag⁺ has the most positive value, plus 0.80 volts."),
        ],
        "assessment": [
            num("cu-ag-emf", "Find the standard emf of Cu(s) | Cu²⁺(aq) || Ag⁺(aq) | Ag(s), in volts, using Cu plus 0.34 volts and Ag plus 0.80 volts.", 0.46, "V",
                "E naught cell equals E naught right minus E naught left: 0.80 minus 0.34 equals 0.46 volts.", tolerance=0.01),
            num("nernst-104", "Calculate the emf of a Daniell cell at 298 K when the zinc ion concentration is 1 molar and the copper ion concentration is 0.01 molar. Give your answer in volts to two decimal places.", 1.04, "V",
                "E cell equals 1.10 minus 0.059 over 2 times log of 1 divided by 0.01. log of 100 is 2, so E cell equals 1.10 minus 0.0295 times 2, which is 1.10 minus 0.059, about 1.04 volts.", tolerance=0.01),
            mcq("positive-emf", "A cell has a positive standard emf. What does this tell you about the cell reaction as written?",
                ["Delta r G naught is negative, so the reaction is spontaneous", "Delta r G naught is positive, so the reaction is non-spontaneous", "The reaction is at equilibrium", "Nothing about spontaneity"], 0,
                "Delta r G naught equals minus n F E naught cell. A positive E naught cell makes Delta r G naught negative, so the reaction is spontaneous."),
            mcq("equilibrium-emf", "What is the emf of a galvanic cell when its reaction has reached equilibrium?",
                ["1.10 volts", "Zero", "Equal to E naught cell", "Infinite"], 1,
                "At equilibrium the cell can do no more work, so E cell becomes zero. Setting E cell to zero in the Nernst equation gives the equilibrium constant."),
            num("zn-she-emf", "Find the standard emf of Zn(s) | Zn²⁺(aq) || H⁺(aq) | H₂(g) | Pt, in volts.", 0.76, "V",
                "The hydrogen electrode on the right is the cathode with 0 volts; zinc on the left is the anode with minus 0.76 volts. 0 minus minus 0.76 equals 0.76 volts.", tolerance=0.01),
        ],
    },
}
