"""Class XII Biology - Principles of Inheritance and Variation. Original explanations aligned to
NCERT Biology Class XII, Chapter 4 (rationalised edition) and CBSE Unit VII Genetics and Evolution."""
from app.seed.blocks import definition, example, key_points, lesson, note, table, text

T_MONO = lesson(
    "Gregor Mendel crossed garden pea plants that differed in one character, such as tall and dwarf stem. "
    "From the counts in the next two generations he concluded that each character is controlled by a pair of factors, now called genes, which separate when gametes form.",
    [
        "Explain why Mendel chose the garden pea and true-breeding lines.",
        "Use correct terms: gene, allele, dominant, recessive, genotype, phenotype, homozygous, heterozygous.",
        "Work out a monohybrid cross with a Punnett square and state the 3 to 1 and 1 to 2 to 1 ratios.",
        "State the Law of Dominance and the Law of Segregation, and explain a test cross.",
    ],
    [
        text(
            "Mendel's experiments",
            "Between 1856 and 1863 Mendel carried out hybridisation experiments on garden pea, Pisum sativum. "
            "Peas were suitable because they have many clearly contrasting forms of characters, they normally self-pollinate, and they can be cross-pollinated by hand.",
            "He started with true-breeding lines: plants that, on self-pollination for several generations, always produced the same form of the character. "
            "He studied seven pairs of contrasting characters, including tall versus dwarf stem, round versus wrinkled seed, and yellow versus green seed colour.",
        ),
        definition("Gene and allele", "A gene is a unit of inheritance that controls a character. Alleles are the alternative forms of the same gene, for example T for tall and t for dwarf."),
        definition("Dominant and recessive", "A dominant allele shows its effect even when only one copy is present. A recessive allele shows its effect only when both copies are recessive."),
        definition("Genotype and phenotype", "Genotype is the genetic make-up, written with letters such as TT, Tt or tt. Phenotype is the observable form, such as tall or dwarf."),
        definition("Homozygous and heterozygous", "Homozygous means both alleles are the same, TT or tt. Heterozygous means the two alleles are different, Tt."),
        text(
            "The monohybrid cross: tall crossed with dwarf",
            "Parental generation: a true-breeding tall plant, genotype TT, is crossed with a true-breeding dwarf plant, genotype tt.",
            "Each TT parent makes only T gametes; each tt parent makes only t gametes. Every first filial, or F1, plant is therefore Tt, and all of them are tall. The dwarf form does not appear in F1.",
            "When F1 plants are self-pollinated, each produces two kinds of gametes, T and t, in equal numbers. Random fusion of these gametes produces the second filial, or F2, generation.",
        ),
        table(
            "Punnett square for F1 self-pollination, Tt crossed with Tt",
            ["Gametes", "Male gamete T", "Male gamete t"],
            [["Female gamete T", "TT, tall", "Tt, tall"], ["Female gamete t", "Tt, tall", "tt, dwarf"]],
            "Four equally likely boxes: one TT, two Tt and one tt. Three of the four are tall and one is dwarf.",
        ),
        table(
            "Ratios in the F2 generation of a monohybrid cross",
            ["Ratio type", "Result"],
            [["Phenotypic ratio", "3 tall to 1 dwarf"], ["Genotypic ratio", "1 TT to 2 Tt to 1 tt"]],
            "Phenotype ratio 3 to 1. Genotype ratio 1 to 2 to 1.",
        ),
        definition("Law of Dominance", "Characters are controlled by discrete units called factors that occur in pairs. In a dissimilar pair, one member, the dominant one, expresses itself and the other, the recessive one, does not. This explains why F1 resembles only one parent and why F2 shows a 3 to 1 ratio."),
        definition("Law of Segregation", "The two alleles of a pair do not blend. They separate, or segregate, during gamete formation, so each gamete receives only one allele of the pair. This is why the dwarf character reappears unchanged in F2."),
        text(
            "Test cross",
            "A tall plant could be TT or Tt; both look the same. To find out, it is crossed with a recessive homozygous plant, tt. This is called a test cross.",
            "If all offspring are tall, the tall plant was TT. If about half are tall and half are dwarf, a 1 to 1 ratio, the tall plant was Tt.",
        ),
        example(
            "Predicting a test cross",
            "A tall pea plant of genotype Tt is crossed with a dwarf plant tt. What fraction of the offspring will be dwarf?",
            ["Tt produces gametes T and t in equal numbers. tt produces only t.", "Offspring: T with t gives Tt, tall. t with t gives tt, dwarf.", "So half are Tt and half are tt."],
            "One half, or 50 percent, of the offspring will be dwarf. The ratio is 1 tall to 1 dwarf.",
        ),
        note(
            "tip",
            "Not every gene shows complete dominance. In incomplete dominance, as in flower colour of snapdragon, a red and white cross gives pink F1 plants, and the F2 phenotypic ratio is 1 red to 2 pink to 1 white, the same as the genotypic ratio.",
        ),
        key_points(
            "Mendel used true-breeding pea lines with contrasting characters.",
            "Monohybrid F1: all show the dominant form. F2 phenotypic ratio 3 to 1; genotypic ratio 1 to 2 to 1.",
            "Law of Dominance and Law of Segregation come from monohybrid crosses.",
            "A test cross with the homozygous recessive reveals an unknown genotype.",
        ),
    ],
)

T_DI = lesson(
    "A dihybrid cross follows two characters at once. Mendel's results showed that, for the genes he studied, the alleles of one gene are sorted into gametes independently of the alleles of the other gene.",
    [
        "Set up a dihybrid cross between round yellow and wrinkled green pea plants.",
        "List the four types of gametes from a double heterozygote.",
        "Derive the 9 to 3 to 3 to 1 ratio.",
        "State the Law of Independent Assortment and its limitation.",
    ],
    [
        text(
            "The cross",
            "Seed shape: round, R, is dominant over wrinkled, r. Seed colour: yellow, Y, is dominant over green, y.",
            "Parental generation: a true-breeding round yellow plant, RRYY, is crossed with a true-breeding wrinkled green plant, rryy. "
            "The first parent makes only RY gametes and the second only ry gametes, so every F1 plant is RrYy, and all F1 seeds are round and yellow.",
        ),
        text(
            "Gametes of the F1 plant",
            "Because R and r segregate independently of Y and y, an RrYy plant forms four kinds of gametes in equal proportion: RY, Ry, rY and ry. Each makes up one quarter of the gametes.",
        ),
        table(
            "Punnett square for F1 self-pollination, RrYy crossed with RrYy. Rows are female gametes, columns are male gametes.",
            ["Gametes", "RY", "Ry", "rY", "ry"],
            [
                ["RY", "RRYY", "RRYy", "RrYY", "RrYy"],
                ["Ry", "RRYy", "RRyy", "RrYy", "Rryy"],
                ["rY", "RrYY", "RrYy", "rrYY", "rrYy"],
                ["ry", "RrYy", "Rryy", "rrYy", "rryy"],
            ],
            "A 4 by 4 grid with 16 equally likely boxes. Any box with at least one R is round; any box with at least one Y is yellow. "
            "Counting gives 9 round yellow, 3 round green, 3 wrinkled yellow and 1 wrinkled green.",
        ),
        table(
            "F2 phenotypes of the dihybrid cross",
            ["Phenotype", "Genotype pattern", "Number out of 16"],
            [["Round yellow", "R_Y_", "9"], ["Round green", "R_yy", "3"], ["Wrinkled yellow", "rrY_", "3"], ["Wrinkled green", "rryy", "1"]],
            "Phenotypic ratio 9 to 3 to 3 to 1. The underscore means either allele.",
        ),
        text(
            "A shortcut using probability",
            "Each character on its own still gives 3 to 1. Round is 3 out of 4 and yellow is 3 out of 4. Because they assort independently, multiply: round and yellow equals 3 by 4 times 3 by 4, which is 9 by 16. "
            "Round green equals 3 by 4 times 1 by 4, which is 3 by 16. Wrinkled yellow is also 3 by 16. Wrinkled green equals 1 by 4 times 1 by 4, which is 1 by 16.",
        ),
        definition("Law of Independent Assortment", "When two pairs of traits are combined in a hybrid, segregation of one pair of characters is independent of the other pair."),
        example(
            "Dihybrid test cross",
            "An F1 plant RrYy is crossed with a wrinkled green plant rryy. What phenotypes appear and in what ratio?",
            ["RrYy makes gametes RY, Ry, rY and ry in equal numbers. rryy makes only ry.", "Offspring: RrYy round yellow, Rryy round green, rrYy wrinkled yellow, rryy wrinkled green."],
            "Four phenotypes in the ratio 1 to 1 to 1 to 1.",
        ),
        example(
            "Using the ratio with real numbers",
            "If 1600 F2 seeds are obtained from the RrYy self-cross, about how many are expected to be wrinkled green?",
            ["Wrinkled green is 1 out of 16.", "1600 divided by 16 equals 100."],
            "About 100 seeds are expected to be wrinkled green.",
        ),
        note(
            "syllabus",
            "Independent assortment holds for genes on different chromosomes, or far apart on the same chromosome. Genes close together on one chromosome are linked and tend to be inherited together, which Morgan showed in fruit flies. Linkage is covered later in the same chapter.",
        ),
        key_points(
            "Dihybrid F1, RrYy, is round yellow.",
            "F1 forms four gamete types, RY, Ry, rY, ry, in equal proportion.",
            "F2 phenotypic ratio is 9 to 3 to 3 to 1.",
            "Dihybrid test cross gives 1 to 1 to 1 to 1.",
            "Law of Independent Assortment applies to unlinked genes.",
        ),
    ],
)

TOPICS = {"monohybrid-cross": T_MONO, "dihybrid-cross": T_DI}

SOURCES = [
    {
        "title": "Biology, Textbook for Class XII, Chapter 4: Principles of Inheritance and Variation",
        "publisher": "NCERT",
        "detail": "Rationalised edition (2023-24 onward). Used for curriculum alignment; explanations and examples in SAARTHI are original.",
        "url": "https://ncert.nic.in/textbook/pdf/lebo104.pdf",
    },
    {
        "title": "CBSE Senior Secondary Curriculum, Biology (Class XII), Unit VII: Genetics and Evolution",
        "publisher": "CBSE",
        "detail": "Syllabus scope reference.",
        "url": "https://cbseacademic.nic.in/curriculum_2026.html",
    },
]
