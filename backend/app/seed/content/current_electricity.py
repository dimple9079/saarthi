"""Class XII Physics: Current Electricity. Original structured lessons for accessible review."""
from app.seed.blocks import definition, equation, example, graph, key_points, lesson, note, table, text, var

T_CURRENT = lesson(
    "Electric current describes the rate of flow of electric charge. In a metallic conductor, an applied electric field produces a small average drift of free electrons. Ohm's law relates current and potential difference for an ohmic conductor at constant physical conditions.",
    ["Define electric current and its SI unit.", "Explain conventional current and electron drift direction.", "State and apply Ohm's law.", "Interpret the slope of a current-voltage graph."],
    [
        definition("Electric current", "Electric current is the amount of charge crossing a cross-section per unit time. Its SI unit is the ampere; one ampere is one coulomb per second."),
        equation("Current", "I = ΔQ / Δt", "I equals change in charge divided by the time interval.", [var("I", "I", "electric current", "ampere (A)"), var("ΔQ", "delta Q", "charge crossing the cross-section", "coulomb (C)"), var("Δt", "delta t", "time interval", "second (s)")]),
        text("Direction of current and electron drift", "In a metal, mobile electrons drift opposite to the direction of the electric field. Conventional current is defined in the direction in which positive charge would move, so it is opposite to electron drift in a metal.", "The drift speed is usually much smaller than the random thermal speeds of electrons. The electric signal through a circuit is established by the electric field, not by one electron travelling from the battery to the bulb."),
        definition("Ohm's law", "For a conductor whose temperature and other physical conditions remain constant, the potential difference across it is directly proportional to the current through it. The ratio V divided by I is its resistance."),
        equation("Ohm's law", "V = IR", "V equals I multiplied by R.", [var("V", "V", "potential difference", "volt (V)"), var("I", "I", "current", "ampere (A)"), var("R", "R", "resistance", "ohm (Ω)")], "A larger resistance gives a smaller current for the same applied voltage."),
        example("Current through a resistor", "A 5 ohm resistor is connected across a 2 volt source. Find the current.", ["Use I = V/R.", "I = 2/5 ampere = 0.4 ampere."], "The current is 0.4 ampere."),
        graph("Current-voltage graph for a 5 ohm ohmic resistor", ("Potential difference V", "volt (V)"), ("Current I", "ampere (A)"), "A straight line through the origin, rising uniformly. The horizontal axis is voltage and the vertical axis is current.", ["At 0 volt, current is 0 ampere.", "At 1 volt, current is 0.2 ampere.", "At 2 volts, current is 0.4 ampere.", "At 3 volts, current is 0.6 ampere."], ["The graph is linear and passes through the origin, so current is proportional to voltage.", "The slope ΔI/ΔV is 0.2 ampere per volt. Since I/V = 1/R, this slope is the reciprocal of resistance; R is 5 ohms.", "A steeper I-versus-V line means a lower resistance."], (["Voltage (V)", "Current (A)"], [[0, 0], [1, 0.2], [2, 0.4], [3, 0.6]])),
        note("common_mistake", "The slope of an I-versus-V graph is 1/R, not R. The slope of a V-versus-I graph is R."),
        key_points("Current is charge per unit time: I = ΔQ/Δt.", "Conventional current and electron drift have opposite directions in a metal.", "Ohm's law applies when physical conditions, especially temperature, remain constant.", "For an I-versus-V graph, slope equals 1/R."),
    ],
)

T_RESISTANCE = lesson(
    "Resistance depends on the material and dimensions of a conductor. Resistivity is a material property, while series and parallel combinations determine the equivalent resistance of a network.",
    ["Relate resistance to length and cross-sectional area.", "Define resistivity and state its SI unit.", "Calculate equivalent resistance in series and parallel.", "Describe how temperature affects metallic resistance."],
    [
        equation("Resistance of a uniform conductor", "R = ρL/A", "R equals rho multiplied by L, divided by A.", [var("R", "R", "resistance", "ohm (Ω)"), var("ρ", "rho", "resistivity of the material", "ohm metre (Ω m)"), var("L", "L", "length of the conductor", "metre (m)"), var("A", "A", "cross-sectional area", "square metre (m²)")], "For the same material and cross-section, doubling the length doubles resistance. For the same material and length, doubling the area halves resistance."),
        definition("Resistivity", "Resistivity is the resistance of a material specimen of unit length and unit cross-sectional area. It depends on the material and temperature, not on the specimen's particular length or area."),
        table("How dimensions affect resistance", ["Change, same material", "Effect on resistance"], [["Length becomes twice", "Resistance becomes twice"], ["Area becomes twice", "Resistance becomes half"], ["Length and area both become twice", "Resistance remains unchanged"]], "Resistance is directly proportional to length and inversely proportional to cross-sectional area."),
        equation("Resistors in series", "Rₛ = R₁ + R₂ + ...", "Equivalent series resistance equals the sum of the individual resistances.", [var("Rₛ", "R s", "equivalent series resistance", "ohm (Ω)"), var("R₁, R₂", "R one, R two", "individual resistances", "ohm (Ω)")], "The same current flows through every series resistor; the supply voltage is shared."),
        equation("Two resistors in parallel", "1/Rₚ = 1/R₁ + 1/R₂", "One divided by equivalent parallel resistance equals one over R one plus one over R two.", [var("Rₚ", "R p", "equivalent parallel resistance", "ohm (Ω)")], "The potential difference across each parallel branch is the same; current divides between branches."),
        example("Series and parallel comparison", "Two 6 ohm resistors are connected first in series and then in parallel. Find the equivalent resistance in each case.", ["Series: 6 + 6 = 12 ohms.", "Parallel: 1/R = 1/6 + 1/6 = 2/6, so R = 3 ohms."], "The series equivalent is 12 ohms; the parallel equivalent is 3 ohms."),
        text("Temperature dependence", "For a metallic conductor over a moderate temperature range, resistance generally increases as temperature rises. Increased lattice vibrations cause more frequent scattering of conduction electrons. The simple linear approximation is R(T) = R₀[1 + α(T − T₀)], where α is the temperature coefficient near the reference temperature."),
        key_points("R = ρL/A: longer conductors have greater resistance; thicker conductors have smaller resistance.", "Resistivity is a material property with SI unit ohm metre.", "Series: same current and resistances add. Parallel: same voltage and reciprocals add.", "For ordinary metals, resistance usually increases with temperature."),
    ],
)

TOPICS = {"current-and-ohms-law": T_CURRENT, "resistance-and-resistivity": T_RESISTANCE}
SOURCES = [
    {"title": "Physics Textbook for Class XII, chapter Current Electricity", "publisher": "NCERT", "detail": "Official textbook portal; chapter scope and definitions. SAARTHI explanations and examples are original.", "url": "https://ncert.nic.in/textbook.php"},
    {"title": "Senior Secondary Curriculum 2026-27, Physics", "publisher": "CBSE", "detail": "Curriculum alignment reference.", "url": "https://cbseacademic.nic.in/web_material/CurriculumMain27/SecPart2/Physics_SecP2_2026-27.pdf"},
]
