"""Class XII Chemistry: Chemical Kinetics. Original accessible lessons with verbal graph descriptions."""
from app.seed.blocks import definition, equation, example, graph, key_points, lesson, note, table, text, var

T_RATE_LAWS = lesson(
    "Chemical kinetics studies reaction rates and the factors that affect them. Concentration-time graphs and integrated rate equations help identify zero-order and first-order reactions.",
    [
        "Define average and instantaneous reaction rate.",
        "Distinguish order from molecularity.",
        "Use integrated rate equations for zero-order and first-order reactions.",
        "Interpret concentration-time and logarithmic concentration-time graphs.",
        "Calculate half-life for zero-order and first-order reactions."
    ],
    [
        definition("Rate of reaction", "For a reactant A, its concentration decreases with time, so the rate is written as minus d[A] by dt. For a product, whose concentration increases, the rate is positive d[P] by dt."),
        definition("Order of reaction", "The overall order is the sum of the powers of concentration terms in the experimentally determined rate law. It is determined experimentally and need not equal the balanced equation coefficients."),
        definition("Molecularity", "Molecularity is the number of reacting species that collide in a single elementary step. It is a positive integer and is defined only for an elementary step. Unlike order, it is not obtained by fitting an overall experimental rate law."),
        text("Factors affecting reaction rate", "Reaction rate can depend on reactant concentration, pressure for gaseous reactants, temperature, surface area of solid reactants and the presence of a catalyst. Increasing concentration or gas pressure generally increases collision frequency. Finely divided solids expose more surface area. A catalyst offers an alternative pathway with lower activation energy."),
        table("Zero-order and first-order comparison", ["Feature", "Zero order", "First order"], [
            ["Rate law", "Rate = k", "Rate = k[A]"],
            ["Integrated form", "[A] = [A]0 − kt", "ln[A] = ln[A]0 − kt"],
            ["Straight-line graph", "[A] against t", "ln[A] against t"],
            ["Slope", "−k", "−k"],
            ["Half-life", "[A]0 / 2k", "0.693 / k"]
        ], "Zero order: rate is independent of reactant concentration. First order: rate is proportional to concentration. Their straight-line plots use different vertical axes."),
        equation("Zero-order integrated rate equation", "[A]t = [A]0 − kt", "A concentration at time t equals initial A concentration minus k times t.", [
            var("[A]t", "A at time t", "concentration at time t", "mol per litre"),
            var("[A]0", "A at zero", "initial concentration", "mol per litre"),
            var("k", "k", "zero-order rate constant", "mol per litre per second"),
            var("t", "t", "elapsed time", "second")
        ]),
        graph("Zero-order concentration versus time", ("Time t", "second (s)"), ("Concentration [A]", "mol L⁻¹"), "A straight line slopes down from the initial concentration and reaches zero; its slope is minus k.", [
            "At t equals 0 seconds, concentration is 0.80 mol per litre.",
            "At t equals 10 seconds, concentration is 0.60 mol per litre.",
            "At t equals 20 seconds, concentration is 0.40 mol per litre.",
            "The concentration falls by 0.20 mol per litre every 10 seconds."
        ], [
            "A straight line indicates zero-order kinetics for this plot.",
            "The slope is minus 0.02 mol per litre per second, so k is 0.02 mol per litre per second.",
            "The line reaches zero concentration at 40 seconds in this idealised example."
        ], (["Time (s)", "Concentration (mol L⁻¹)"], [[0, 0.8], [10, 0.6], [20, 0.4], [30, 0.2], [40, 0.0]])),
        equation("First-order integrated rate equation", "ln[A]t = ln[A]0 − kt", "Natural log of concentration at time t equals natural log of initial concentration minus k times t.", [
            var("k", "k", "first-order rate constant", "s⁻¹"),
            var("t", "t", "elapsed time", "second")
        ]),
        graph("First-order logarithmic concentration versus time", ("Time t", "second (s)"), ("ln([A]/[A]0)", "dimensionless"), "A straight line slopes down; its slope is minus k.", [
            "At t equals 0 seconds, ln[A] is ln(1), which is 0 for the chosen normalised concentration.",
            "At t equals 10 seconds, ln[A] is minus 0.5.",
            "At t equals 20 seconds, ln[A] is minus 1.0."
        ], [
            "A straight line in ln[A] versus time supports first-order kinetics.",
            "The slope is minus 0.05 per second, so k is 0.05 per second.",
            "A plot of log base 10 of [A] against time has slope minus k divided by 2.303."
        ], (["Time (s)", "ln([A]/[A]0)"], [[0, 0], [10, -0.5], [20, -1.0], [30, -1.5]])),
        example("Half-life of a first-order reaction", "A first-order reaction has rate constant 0.0231 per minute. Calculate its half-life.", [
            "For a first-order reaction, t half equals 0.693 divided by k.",
            "Substitute k equals 0.0231 per minute.",
            "0.693 divided by 0.0231 equals 30 minutes."
        ], "The half-life is 30 minutes. For a first-order reaction it does not depend on the initial concentration."),
        note("common_mistake", "Do not identify reaction order from the balanced chemical equation alone. The order comes from the experimentally determined rate law."),
        key_points(
            "Zero order: rate equals k; [A] versus time is a straight line with slope minus k.",
            "First order: rate equals k[A]; ln[A] versus time is a straight line with slope minus k.",
            "First-order half-life is 0.693 divided by k and is independent of initial concentration."
        )
    ]
)

T_ARRHENIUS = lesson(
    "The rate constant usually increases with temperature because a larger fraction of molecules can cross the activation-energy barrier. The Arrhenius equation quantifies this dependence.",
    [
        "Explain activation energy and the temperature dependence of rate constant.",
        "Use the Arrhenius equation in logarithmic form.",
        "Interpret a plot of ln k against reciprocal temperature.",
        "Calculate activation energy from two rate constants at two temperatures."
    ],
    [
        definition("Activation energy", "Activation energy is the minimum energy barrier that reacting molecules must overcome to reach the activated complex. A catalyst provides an alternative pathway with lower activation energy."),
        text("Collision theory", "In collision theory, reacting particles must collide with sufficient energy to overcome the activation energy and with a suitable orientation. Not every collision produces a reaction. Raising temperature increases the fraction of particles with sufficient energy. The frequency factor A in the Arrhenius equation reflects collision frequency and orientation effects."),
        equation("Arrhenius equation", "k = A e^(−Ea/RT)", "k equals A multiplied by exponential of minus E a divided by R T.", [
            var("k", "k", "rate constant"),
            var("A", "A", "frequency factor, with the same units as k"),
            var("Ea", "E a", "activation energy", "joule per mole"),
            var("R", "R", "gas constant", "8.314 joule per mole per kelvin"),
            var("T", "T", "absolute temperature", "kelvin")
        ], "Temperature must be in kelvin. A larger activation energy gives a stronger temperature dependence, all else equal."),
        equation("Logarithmic Arrhenius form", "ln k = ln A − Ea/(RT)", "Natural log of k equals natural log of A minus E a divided by R T.", [
            var("ln k", "natural log of k", "natural logarithm of rate constant"),
            var("1/T", "one over T", "reciprocal absolute temperature", "per kelvin")
        ], "On a graph of ln k on the vertical axis against 1/T on the horizontal axis, the slope is minus Ea divided by R."),
        graph("Arrhenius plot", ("Reciprocal temperature 1/T", "K⁻¹"), ("Natural log of rate constant ln k", "dimensionless after a consistent reference unit"), "A straight line slopes down from left to right; the slope is negative and equals minus activation energy divided by R.", [
            "At 1/T equals 0.0030 per kelvin, ln k equals 1.0.",
            "At 1/T equals 0.0035 per kelvin, ln k equals 0.0.",
            "At 1/T equals 0.0040 per kelvin, ln k equals minus 1.0."
        ], [
            "The negative slope means the rate constant decreases as reciprocal temperature increases.",
            "Equivalently, the rate constant increases when temperature increases.",
            "The magnitude of the slope multiplied by R gives activation energy."
        ], (["1/T (K⁻¹)", "ln k"], [[0.0030, 1.0], [0.0035, 0.0], [0.0040, -1.0]])),
        example("Comparing rate constants at two temperatures", "A reaction has activation energy 50.0 kilojoules per mole. Estimate ln(k2/k1) when temperature rises from 300 kelvin to 310 kelvin. Use R = 8.314 joule per mole per kelvin.", [
            "Use ln(k2/k1) equals Ea divided by R, multiplied by (1/T1 minus 1/T2).",
            "Convert activation energy: 50.0 kilojoules per mole equals 50000 joules per mole.",
            "One over 300 minus one over 310 equals 10 divided by 93000 per kelvin.",
            "50000 divided by 8.314, multiplied by 10 divided by 93000, is approximately 0.647."
        ], "ln(k2/k1) is approximately 0.647. Therefore k2 is larger than k1 by a factor of e to the power 0.647, approximately 1.91."),
        note("tip", "Use kelvin, not degrees Celsius, in Arrhenius calculations. Convert kilojoules to joules when using R = 8.314 joules per mole per kelvin."),
        key_points(
            "Arrhenius equation: k equals A e to the power minus Ea over RT.",
            "ln k versus 1/T is a straight line with slope minus Ea over R.",
            "A catalyst lowers the activation energy by providing an alternative pathway."
        )
    ]
)

TOPICS = {"rate-laws-and-graphs": T_RATE_LAWS, "arrhenius-and-activation-energy": T_ARRHENIUS}
SOURCES = [
    {"title": "Chemistry Part I, Class XII, Chemical Kinetics", "publisher": "NCERT", "detail": "Curriculum alignment reference; SAARTHI explanations and worked examples are original.", "url": "https://ncert.nic.in/textbook.php"},
    {"title": "CBSE Senior Secondary Curriculum 2026-27, Chemistry", "publisher": "CBSE", "detail": "Syllabus scope reference: reaction rate, factors, integrated rate equations, temperature dependence and collision theory.", "url": "https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart2/Chemistry_SecP2_2026-27.pdf"}
]
