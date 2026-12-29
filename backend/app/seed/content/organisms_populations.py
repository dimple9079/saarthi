"""Class XII Biology: Organisms and Populations. Accessible descriptions of ecological graphs and diagrams."""
from app.seed.blocks import definition, example, graph, key_points, lesson, note, table, text

T_POPULATION = lesson(
    "A population is a group of individuals of the same species living in a defined area. Population size changes through births, deaths, immigration and emigration. Growth curves show how resources affect population growth.",
    [
        "Define population attributes and distinguish them from individual attributes.",
        "Explain natality, mortality, immigration and emigration.",
        "Interpret exponential and logistic population growth curves.",
        "Explain carrying capacity and the intrinsic rate of natural increase."
    ],
    [
        text("Abiotic factors and organisms", "Organisms experience abiotic factors such as temperature, water, light and soil. Each species has a range of tolerance for these conditions. The distribution and abundance of organisms depend partly on how well they can survive and reproduce within those ranges."),
        table("Responses to abiotic stress", ["Response", "Meaning", "Example"], [
            ["Regulate", "Maintain internal conditions within limits", "Birds and mammals regulate body temperature"],
            ["Conform", "Internal conditions change with the environment", "Many aquatic invertebrates conform to surrounding temperature"],
            ["Migrate", "Move temporarily to a more favourable area", "Some birds migrate seasonally"],
            ["Suspend", "Reduce activity during unfavourable conditions", "Seeds, spores and some animals enter dormant states"]
        ], "Four broad responses: regulate, conform, migrate and suspend activity. The response depends on the organism and environmental stress."),
        text("Adaptations", "Adaptations are features that improve survival and reproduction in a particular environment. For example, desert plants reduce water loss through features such as thick cuticles and reduced leaves. Kangaroo rats conserve water and can survive with very little free water."),
        definition("Population", "A population is a group of individuals of the same species living in a particular geographical area at a particular time, with the potential to interbreed."),
        table("Population attributes", ["Attribute", "Meaning", "How it is expressed"], [
            ["Population density", "Number of individuals in a given space", "Individuals per square kilometre, or biomass per area"],
            ["Natality", "Birth rate", "New individuals added by reproduction per unit time"],
            ["Mortality", "Death rate", "Individuals lost by death per unit time"],
            ["Sex ratio", "Proportion of males and females", "For example, 40 females per 60 males"],
            ["Age distribution", "Proportion in pre-reproductive, reproductive and post-reproductive groups", "Often shown as an age pyramid"]
        ], "Population attributes describe the group, not a single organism. Density, birth rate, death rate, sex ratio and age distribution are key examples."),
        equation("Exponential population growth", "dN/dt = rN", "Rate of change of population size equals r times N.", [
            {"symbol": "N", "spoken": "N", "meaning": "population size"},
            {"symbol": "r", "spoken": "r", "meaning": "intrinsic rate of natural increase", "unit": "per unit time"},
            {"symbol": "t", "spoken": "t", "meaning": "time"}
        ], "When resources are unlimited and other conditions remain favourable, growth can be exponential. Its integrated form is N at time t equals N zero e to the power r t."),
        equation("Logistic population growth", "dN/dt = rN (K − N) / K", "Rate of change of population size equals r N multiplied by K minus N, divided by K.", [
            {"symbol": "K", "spoken": "K", "meaning": "carrying capacity of the environment"}
        ], "As N approaches K, the factor K minus N approaches zero and net population growth slows."),
        graph("Exponential population growth: J-shaped curve", ("Time", "relative time units"), ("Population size N", "individuals"), "A J-shaped curve that keeps rising as population size grows exponentially.", [
            "At time 0, population size is 10.",
            "At time 1, population size is 20.",
            "At time 2, population size is 40.",
            "At time 5, population size is 320."
        ], [
            "The curve becomes progressively steeper.",
            "The idealised model assumes effectively unlimited resources.",
            "There is no fixed upper limit in the exponential model."
        ], (["Time", "Population size N"], [[0, 10], [1, 20], [2, 40], [3, 80], [4, 160], [5, 320]])),
        graph("Logistic population growth: S-shaped curve", ("Time", "relative time units"), ("Population size N", "individuals"), "An S-shaped curve rises rapidly at first, then slows and levels near carrying capacity K.", [
            "At time 0, population size is 10.",
            "At time 2, population size is 30.",
            "At time 4, population size is 65.",
            "At time 5, population size is 75 and is approaching carrying capacity K of about 80."
        ], [
            "Growth slows as population size approaches K.",
            "The model includes environmental resistance and limited resources.",
            "Carrying capacity is the maximum population size the environment can sustain over time under the stated conditions."
        ], (["Time", "Population size N"], [[0, 10], [1, 18], [2, 30], [3, 48], [4, 65], [5, 75]])),
        example("Population change over one year", "A population begins with 500 individuals. During one year, 80 births, 30 deaths, 20 individuals immigrating and 10 emigrating are recorded. Find the population at the end of the year.", [
            "Start with 500 individuals.",
            "Add births: 500 plus 80 equals 580.",
            "Subtract deaths: 580 minus 30 equals 550.",
            "Add immigration: 550 plus 20 equals 570.",
            "Subtract emigration: 570 minus 10 equals 560."
        ], "The population at the end of the year is 560 individuals."),
        note("common_mistake", "Carrying capacity K is not a universal fixed number for a species. It depends on the environment and available resources."),
        key_points(
            "Population change depends on births, deaths, immigration and emigration.",
            "Exponential growth gives a J-shaped curve under unlimited-resource assumptions.",
            "Logistic growth gives an S-shaped curve and levels near carrying capacity K."
        )
    ]
)

T_INTERACTIONS = lesson(
    "Species in a community interact in different ways. The effect on each partner can be positive, negative or neutral. Population age structure also gives clues about whether a population is growing, stable or declining.",
    [
        "Classify major interspecific interactions using plus, minus and zero effects.",
        "Give examples of mutualism, competition, predation, parasitism and commensalism.",
        "Interpret expanding, stable and declining age pyramids.",
        "Explain how population structure can indicate future population trends."
    ],
    [
        table("Interspecific interactions", ["Interaction", "Effect", "Example"], [
            ["Mutualism", "+ / +", "Lichen: alga and fungus benefit each other"],
            ["Competition", "− / −", "Two species compete for the same limited resource"],
            ["Predation", "+ / −", "A tiger captures and eats a deer"],
            ["Parasitism", "+ / −", "A tapeworm obtains nutrients from its host"],
            ["Commensalism", "+ / 0", "An orchid grows on a mango tree without harming it"],
            ["Amensalism", "− / 0", "One species is inhibited while the other is unaffected"]
        ], "Plus means benefit, minus means harm, and zero means no significant effect. Mutualism benefits both; competition harms both; commensalism benefits one without affecting the other."),
        text("Reading an age pyramid", "An age pyramid groups a population into pre-reproductive, reproductive and post-reproductive individuals. A broad base indicates many young individuals; a narrow base indicates fewer young individuals."),
        graph("Expanding population age profile", ("Age group index (1 to 3)", "group"), ("Population share", "percent"), "A three-bar profile represented as points: pre-reproductive is 40 percent, reproductive is 40 percent, and post-reproductive is 20 percent.", [
            "Age group 1, pre-reproductive: 40 percent.",
            "Age group 2, reproductive: 40 percent.",
            "Age group 3, post-reproductive: 20 percent."
        ], [
            "The pre-reproductive group forms a broad base.",
            "The profile suggests an expanding population when the pattern persists."
        ], (["Age group index (1 to 3)", "Population share (%)"], [[1, 40], [2, 40], [3, 20]])),
        table("Comparing age-structure profiles", ["Profile", "Pre-reproductive (%)", "Reproductive (%)", "Post-reproductive (%)"], [
            ["Expanding", 40, 40, 20],
            ["Stable", 33, 34, 33],
            ["Declining", 20, 45, 35]
        ], "Expanding: 40, 40, 20 percent. Stable: 33, 34, 33 percent. Declining: 20, 45, 35 percent. These are schematic teaching examples, not measured population data."),
        example("Classifying an interaction", "A bird eats ticks from the body of a large mammal. The bird gains food and the mammal loses parasites. Classify the interaction.", [
            "The bird receives food, so it benefits.",
            "The mammal has fewer parasites, so it also benefits.",
            "Both partners benefit, which is represented by plus and plus."
        ], "This is mutualism, represented by + / +."),
        note("tip", "For a spoken age-pyramid description, identify the three age groups first, then compare the width or percentage of each group. Do not rely on colour alone."),
        key_points(
            "The signs plus, minus and zero describe the effect on each interacting species.",
            "Mutualism is plus/plus; competition is minus/minus; commensalism is plus/zero.",
            "A broad pre-reproductive base indicates an expanding age structure; a narrow base may indicate decline."
        )
    ]
)

TOPICS = {"population-growth-and-attributes": T_POPULATION, "species-interactions-and-age-structure": T_INTERACTIONS}
SOURCES = [
    {"title": "Biology, Class XII, Organisms and Populations", "publisher": "NCERT", "detail": "Curriculum alignment reference; SAARTHI explanations and examples are original.", "url": "https://ncert.nic.in/textbook.php"},
    {"title": "CBSE Senior Secondary Curriculum 2026-27, Biology", "publisher": "CBSE", "detail": "Syllabus scope reference.", "url": "https://cbseacademic.nic.in/curriculum_2026.html"}
]
