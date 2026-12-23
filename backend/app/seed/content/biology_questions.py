"""Original practice and assessment questions for Class XII Biology, Principles of Inheritance and Variation.
Every answer was worked out by hand from the approved lesson; self-consistency is checked in tests/test_phase2.py."""
from app.seed.questions import mcq, num

QUESTIONS = {
    "monohybrid-cross": {
        "practice": [
            mcq("f1-tall", "A true-breeding tall pea plant, TT, is crossed with a true-breeding dwarf plant, tt. What are the F1 plants like?",
                ["All tall, genotype Tt", "All dwarf, genotype tt", "Half tall and half dwarf", "3 tall to 1 dwarf"], 0,
                "TT makes only T gametes and tt makes only t gametes, so every F1 plant is Tt. T is dominant, so all F1 plants are tall."),
            num("f2-dwarf-400", "In the F2 generation of a monohybrid cross between tall and dwarf pea plants, 400 plants are grown. About how many are expected to be dwarf?", 100, "plants",
                "The F2 phenotypic ratio is 3 tall to 1 dwarf, so one quarter are dwarf. 400 divided by 4 equals 100.", tolerance=0),
            mcq("f2-genotype-ratio", "What is the genotypic ratio in the F2 generation of a monohybrid cross, Tt crossed with Tt?",
                ["3 to 1", "1 to 2 to 1", "1 to 1", "9 to 3 to 3 to 1"], 1,
                "The Punnett square gives one TT, two Tt and one tt out of four boxes, so the genotypic ratio is 1 to 2 to 1."),
        ],
        "assessment": [
            mcq("test-cross-tt", "A tall plant of unknown genotype is crossed with a dwarf plant, tt. About half the offspring are tall and half are dwarf. What was the genotype of the tall plant?",
                ["TT", "Tt", "tt", "It cannot be known"], 1,
                "A test cross with tt gives all tall offspring if the tall parent is TT, and a 1 to 1 ratio if it is Tt. A 1 to 1 ratio means the tall plant was Tt."),
            mcq("segregation-law", "Which law explains why the dwarf character reappears unchanged in the F2 generation?",
                ["Law of Dominance", "Law of Segregation", "Law of Independent Assortment", "Law of incomplete dominance"], 1,
                "The Law of Segregation says the two alleles do not blend and separate during gamete formation, so tt plants appear again in F2."),
            num("f2-hetero-percent", "In the F2 generation of a monohybrid cross, Tt crossed with Tt, what percentage of plants are heterozygous?", 50, "percent",
                "Two of the four Punnett square boxes are Tt. Two out of four is one half, which is 50 percent.", tolerance=0),
            mcq("which-genotype", "Which of these is a genotype rather than a phenotype?",
                ["Tall", "Dwarf", "Tt", "Round seed"], 2,
                "A genotype is written with allele letters, such as Tt. Tall, dwarf and round seed are observable forms, which are phenotypes."),
            mcq("snapdragon-f2", "In snapdragon flower colour, which shows incomplete dominance, what is the F2 phenotypic ratio of a red and white cross?",
                ["3 red to 1 white", "1 red to 2 pink to 1 white", "All pink", "9 to 3 to 3 to 1"], 1,
                "With incomplete dominance the heterozygote is pink, so the F2 phenotypic ratio matches the genotypic ratio, 1 red to 2 pink to 1 white."),
        ],
    },
    "dihybrid-cross": {
        "practice": [
            mcq("f1-round-yellow", "A true-breeding round yellow plant, RRYY, is crossed with a wrinkled green plant, rryy. What do the F1 seeds look like?",
                ["All round and yellow", "All wrinkled and green", "Round green and wrinkled yellow", "9 to 3 to 3 to 1"], 0,
                "Every F1 plant is RrYy. Round, R, and yellow, Y, are dominant, so all F1 seeds are round and yellow."),
            num("gamete-types", "How many different kinds of gametes does an RrYy plant form?", 4, "kinds",
                "R and r segregate independently of Y and y, giving RY, Ry, rY and ry: four kinds in equal proportion.", tolerance=0),
            mcq("f2-ratio", "What is the F2 phenotypic ratio of Mendel's dihybrid cross?",
                ["3 to 1", "1 to 2 to 1", "9 to 3 to 3 to 1", "1 to 1 to 1 to 1"], 2,
                "Counting the 16 boxes gives 9 round yellow, 3 round green, 3 wrinkled yellow and 1 wrinkled green."),
        ],
        "assessment": [
            num("round-yellow-1600", "From the RrYy self-cross, 1600 F2 seeds are obtained. About how many are expected to be round and yellow?", 900, "seeds",
                "Round yellow is 9 out of 16. 1600 divided by 16 is 100, and 9 times 100 is 900.", tolerance=0),
            num("round-green-1600", "From the same 1600 F2 seeds, about how many are expected to be round and green?", 300, "seeds",
                "Round green is 3 out of 16. 1600 divided by 16 is 100, and 3 times 100 is 300.", tolerance=0),
            mcq("dihybrid-test-cross", "An RrYy plant is crossed with an rryy plant. In what ratio do the four phenotypes appear?",
                ["9 to 3 to 3 to 1", "1 to 1 to 1 to 1", "3 to 1", "All round yellow"], 1,
                "RrYy makes RY, Ry, rY and ry in equal numbers, and rryy makes only ry, so the four phenotypes appear 1 to 1 to 1 to 1."),
            mcq("independent-assortment", "What does the Law of Independent Assortment state?",
                ["Alleles blend in the hybrid", "Segregation of one pair of characters is independent of the other pair", "One allele always hides the other", "Linked genes are always inherited together"], 1,
                "When two pairs of traits are combined in a hybrid, segregation of one pair is independent of the other pair. It holds for unlinked genes."),
            mcq("impossible-gamete", "Which of these cannot be a gamete of an RrYy plant?",
                ["RY", "ry", "Rr", "rY"], 2,
                "Each gamete receives only one allele of each gene, one of R or r and one of Y or y. Rr has two alleles of the same gene, so it is not a gamete."),
        ],
    },
}
