"""Class XII Mathematics - Matrices and Determinants. Original explanations aligned to NCERT
Mathematics Part I, Chapters 3 (Matrices) and 4 (Determinants), rationalised edition."""
from app.seed.blocks import definition, equation, example, key_points, lesson, matrix, note, table, text, var

T_MATRICES = lesson(
    "A matrix is a rectangular arrangement of numbers in rows and columns. Matrices let us store and combine many numbers at once, and they follow their own rules for addition and multiplication.",
    [
        "State the order of a matrix and identify its elements.",
        "Recognise row, column, square, diagonal, scalar, identity and zero matrices.",
        "Add, subtract and multiply matrices by a scalar.",
        "Multiply two matrices and explain why matrix multiplication is not commutative.",
        "Find the transpose and identify symmetric and skew symmetric matrices.",
    ],
    [
        note("tip", "Matrices are read row by row in SAARTHI. For each matrix you will hear its name, its order, then each row from top to bottom, with elements from left to right."),
        definition("Matrix and order", "A matrix with m rows and n columns has order m by n, written m × n. The element in row i and column j is written a i j."),
        matrix(
            "A",
            [[2, 5, -1], [0, 3, 4]],
            "A is a 2 by 3 matrix. Row 1: 2, 5, minus 1. Row 2: 0, 3, 4.",
            "Here a 1 2 equals 5, the element in row 1, column 2. a 2 3 equals 4.",
        ),
        table(
            "Types of matrices",
            ["Type", "Meaning", "Example, read row by row"],
            [
                ["Column matrix", "Only one column", "Rows: 1; 2; 3. A 3 by 1 matrix."],
                ["Row matrix", "Only one row", "One row: 4, 0, 7. A 1 by 3 matrix."],
                ["Square matrix", "Number of rows equals number of columns", "Row 1: 1, 2. Row 2: 3, 4."],
                ["Diagonal matrix", "Square, and every element off the main diagonal is zero", "Row 1: 5, 0. Row 2: 0, minus 2."],
                ["Scalar matrix", "Diagonal matrix with all diagonal elements equal", "Row 1: 3, 0. Row 2: 0, 3."],
                ["Identity matrix I", "Diagonal matrix with every diagonal element equal to 1", "Row 1: 1, 0. Row 2: 0, 1."],
                ["Zero matrix O", "Every element is zero", "Row 1: 0, 0. Row 2: 0, 0."],
            ],
            "Seven types: column, row, square, diagonal, scalar, identity and zero matrices.",
        ),
        definition("Equality", "Two matrices are equal only if they have the same order and every corresponding element is equal."),
        text(
            "Addition and scalar multiplication",
            "Two matrices can be added only if they have the same order. Add corresponding elements.",
            "To multiply a matrix by a number k, called a scalar, multiply every element by k. Subtraction A minus B means A plus minus 1 times B.",
        ),
        matrix("P", [[1, 2], [3, 4]], "P is a 2 by 2 matrix. Row 1: 1, 2. Row 2: 3, 4."),
        matrix("Q", [[0, 1], [1, 0]], "Q is a 2 by 2 matrix. Row 1: 0, 1. Row 2: 1, 0."),
        example(
            "Adding and scaling",
            "Find P plus Q and 3 P.",
            ["P plus Q: add matching elements. Row 1: 1 plus 0, 2 plus 1, giving 1, 3. Row 2: 3 plus 1, 4 plus 0, giving 4, 4.",
             "3 P: multiply each element by 3. Row 1: 3, 6. Row 2: 9, 12."],
            "P plus Q has rows 1, 3 and 4, 4. 3 P has rows 3, 6 and 9, 12.",
        ),
        text(
            "Matrix multiplication",
            "The product A B is defined only when the number of columns of A equals the number of rows of B. If A is m by n and B is n by p, then A B is m by p.",
            "The element in row i, column j of A B is found by taking row i of A and column j of B, multiplying their elements in pairs, and adding the results.",
        ),
        example(
            "Multiplying P and Q both ways",
            "Find P Q and Q P, and compare them.",
            [
                "P Q, row 1, column 1: row 1 of P is 1, 2; column 1 of Q is 0, 1. 1 times 0 plus 2 times 1 equals 2.",
                "P Q, row 1, column 2: 1 times 1 plus 2 times 0 equals 1.",
                "P Q, row 2: 3 times 0 plus 4 times 1 equals 4, and 3 times 1 plus 4 times 0 equals 3. So P Q has rows 2, 1 and 4, 3.",
                "Q P, row 1: row 1 of Q is 0, 1. With column 1 of P, which is 1, 3: 0 plus 3 equals 3. With column 2 of P, which is 2, 4: 0 plus 4 equals 4.",
                "Q P, row 2: row 2 of Q is 1, 0. Gives 1 and 2. So Q P has rows 3, 4 and 1, 2.",
            ],
            "P Q has rows 2, 1 and 4, 3, while Q P has rows 3, 4 and 1, 2. They are not equal, so matrix multiplication is not commutative in general.",
        ),
        definition("Transpose", "The transpose of A, written A prime or A with a superscript T, is obtained by turning rows into columns. If A is m by n, its transpose is n by m."),
        definition("Symmetric and skew symmetric", "A square matrix A is symmetric if A transpose equals A. It is skew symmetric if A transpose equals minus A; then every diagonal element must be zero."),
        key_points(
            "Order m by n means m rows and n columns.",
            "Add or subtract only matrices of the same order, element by element.",
            "A B exists only when columns of A equal rows of B; in general A B is not equal to B A.",
            "A I equals I A equals A for the identity matrix of matching order.",
            "Transpose swaps rows and columns.",
        ),
    ],
)

T_DET = lesson(
    "Every square matrix has a number associated with it called its determinant. Determinants tell us whether a matrix has an inverse, and they can be used to find the area of a triangle from its vertices.",
    [
        "Evaluate the determinant of a 2 by 2 and a 3 by 3 matrix.",
        "Find minors and cofactors.",
        "Use a determinant to find the area of a triangle.",
        "Know when a matrix is singular.",
    ],
    [
        definition("Determinant", "For a square matrix A, its determinant is a number written det A or with vertical bars around the elements, read as determinant of A. Only square matrices have determinants."),
        equation(
            "Determinant of a 2 by 2 matrix",
            "|a b; c d| = ad − bc",
            "The determinant of the 2 by 2 matrix with row 1: a, b and row 2: c, d equals a d minus b c.",
            [var("a, d", "a, d", "elements on the main diagonal"), var("b, c", "b, c", "elements on the other diagonal")],
            "Multiply down the main diagonal, then subtract the product of the other diagonal.",
        ),
        example(
            "A 2 by 2 determinant",
            "Evaluate the determinant of the matrix with row 1: 4, 3 and row 2: 2, 5.",
            ["a d equals 4 times 5, which is 20.", "b c equals 3 times 2, which is 6.", "20 minus 6 equals 14."],
            "The determinant equals 14.",
        ),
        definition("Minor and cofactor", "The minor M i j of an element is the determinant left after deleting its row i and column j. The cofactor A i j equals minus 1 to the power i plus j, times M i j. So the sign pattern for a 3 by 3 matrix, row by row, is: plus, minus, plus; minus, plus, minus; plus, minus, plus."),
        equation(
            "Expansion of a 3 by 3 determinant along row 1",
            "Δ = a₁₁A₁₁ + a₁₂A₁₂ + a₁₃A₁₃",
            "Delta equals a 1 1 times its cofactor, plus a 1 2 times its cofactor, plus a 1 3 times its cofactor.",
            [var("a₁ⱼ", "a 1 j", "element in row 1, column j"), var("A₁ⱼ", "capital A 1 j", "cofactor of that element")],
            "You may expand along any row or column; the answer is the same. Choosing a row or column with zeros saves work.",
        ),
        matrix("M", [[1, 2, 3], [0, 1, 4], [5, 6, 0]], "M is a 3 by 3 matrix. Row 1: 1, 2, 3. Row 2: 0, 1, 4. Row 3: 5, 6, 0."),
        example(
            "A 3 by 3 determinant",
            "Evaluate det M by expanding along row 1.",
            [
                "Element 1, sign plus. Delete row 1 and column 1, leaving row 1: 1, 4 and row 2: 6, 0. Its determinant is 1 times 0 minus 4 times 6, which is minus 24. Term: plus 1 times minus 24, equal to minus 24.",
                "Element 2, sign minus. Delete row 1 and column 2, leaving row 1: 0, 4 and row 2: 5, 0. Determinant: 0 minus 20, which is minus 20. Term: minus 2 times minus 20, equal to plus 40.",
                "Element 3, sign plus. Delete row 1 and column 3, leaving row 1: 0, 1 and row 2: 5, 6. Determinant: 0 minus 5, which is minus 5. Term: plus 3 times minus 5, equal to minus 15.",
                "Add the terms: minus 24 plus 40 minus 15 equals 1.",
            ],
            "det M equals 1.",
        ),
        definition("Singular matrix", "A square matrix is singular if its determinant is zero and non-singular otherwise. A square matrix has an inverse if and only if it is non-singular."),
        equation(
            "Area of a triangle",
            "Area = ½ |x₁(y₂ − y₃) + x₂(y₃ − y₁) + x₃(y₁ − y₂)|",
            "Area equals one half of the absolute value of the determinant with rows: x 1, y 1, 1; x 2, y 2, 1; x 3, y 3, 1. Expanded, this is one half the absolute value of x 1 times y 2 minus y 3, plus x 2 times y 3 minus y 1, plus x 3 times y 1 minus y 2.",
            [var("(x₁, y₁), (x₂, y₂), (x₃, y₃)", "x 1 y 1, x 2 y 2, x 3 y 3", "coordinates of the three vertices")],
            "Take the absolute value because area cannot be negative. If the determinant is zero, the three points are collinear, lying on one line.",
        ),
        example(
            "Area from vertices",
            "Find the area of the triangle with vertices (1, 0), (6, 0) and (4, 3).",
            [
                "x 1 times y 2 minus y 3: 1 times 0 minus 3, which is minus 3.",
                "x 2 times y 3 minus y 1: 6 times 3 minus 0, which is 18.",
                "x 3 times y 1 minus y 2: 4 times 0 minus 0, which is 0.",
                "Sum: minus 3 plus 18 plus 0 equals 15. Half of the absolute value: 7.5.",
                "Check: the base from (1, 0) to (6, 0) is 5 units and the height is 3 units, so the area is one half times 5 times 3, which is 7.5.",
            ],
            "The area is 7.5 square units.",
        ),
        note(
            "syllabus",
            "The general properties of determinants, such as the effect of swapping two rows, are not part of the rationalised NCERT textbook and the current CBSE Class XII syllabus for this chapter. "
            "The three results below are given as enrichment only, to help you check your answers.",
        ),
        table(
            "Enrichment: useful results about determinants",
            ["Result", "Statement"],
            [
                ["Transpose", "det of A transpose equals det A."],
                ["Identical rows", "If two rows, or two columns, are identical, the determinant is zero."],
                ["Scalar multiple", "For a square matrix A of order n, det of k A equals k to the power n times det A."],
            ],
            "Three enrichment results: transpose keeps the determinant the same; identical rows give zero; scaling an n by n matrix by k multiplies the determinant by k to the power n.",
        ),
        key_points(
            "2 by 2 determinant: a d minus b c.",
            "3 by 3 determinant: expand along a row or column using cofactors with the alternating sign pattern.",
            "Determinant zero means singular: no inverse.",
            "Area of triangle equals one half the absolute value of the vertex determinant; zero means collinear points.",
        ),
    ],
)

TOPICS = {"types-and-operations-of-matrices": T_MATRICES, "determinants-and-properties": T_DET}

SOURCES = [
    {
        "title": "Mathematics Part I, Textbook for Class XII, Chapter 3: Matrices",
        "publisher": "NCERT",
        "detail": "Rationalised edition (2023-24 onward). Explanations and examples in SAARTHI are original.",
        "url": "https://ncert.nic.in/textbook/pdf/lemh103.pdf",
    },
    {
        "title": "Mathematics Part I, Textbook for Class XII, Chapter 4: Determinants",
        "publisher": "NCERT",
        "detail": "Rationalised edition (2023-24 onward). Explanations and examples in SAARTHI are original.",
        "url": "https://ncert.nic.in/textbook/pdf/lemh104.pdf",
    },
    {
        "title": "CBSE Senior Secondary Curriculum, Mathematics (Class XII), Unit II: Algebra",
        "publisher": "CBSE",
        "detail": "Syllabus scope reference.",
        "url": "https://cbseacademic.nic.in/curriculum_2026.html",
    },
]
