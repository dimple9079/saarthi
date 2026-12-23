"""Original practice and assessment questions for Class XII Mathematics, Matrices and Determinants.
Every answer was worked out by hand; self-consistency is checked in tests/test_phase2.py."""
from app.seed.questions import mcq, num

QUESTIONS = {
    "types-and-operations-of-matrices": {
        "practice": [
            num("elements-3x4", "A matrix has 3 rows and 4 columns. How many elements does it have?", 12, "elements",
                "A matrix of order m by n has m times n elements. 3 times 4 equals 12.", tolerance=0),
            mcq("identity-def", "Which matrix is the identity matrix of order 2?",
                ["Row 1: 1, 0. Row 2: 0, 1.", "Row 1: 1, 1. Row 2: 1, 1.", "Row 1: 0, 0. Row 2: 0, 0.", "Row 1: 0, 1. Row 2: 1, 0."], 0,
                "The identity matrix is a diagonal matrix with every diagonal element equal to 1 and every other element zero."),
            num("a21", "Matrix P has row 1: 1, 2 and row 2: 3, 4. What is the element a 2 1, the element in row 2, column 1?", 3, "",
                "a i j is in row i, column j. Row 2 is 3, 4, and its first element is 3.", tolerance=0),
        ],
        "assessment": [
            mcq("product-order", "A is a 2 by 3 matrix and B is a 3 by 4 matrix. What is the order of A B?",
                ["3 by 3", "2 by 4", "4 by 2", "A B is not defined"], 1,
                "A B is defined because A has 3 columns and B has 3 rows. If A is m by n and B is n by p, A B is m by p, so 2 by 4."),
            num("sum-12", "A has row 1: 2, minus 1 and row 2: 0, 3. B has row 1: 1, 4 and row 2: 5, minus 2. What is the element in row 1, column 2 of A plus B?", 3, "",
                "Add corresponding elements: row 1, column 2 of A is minus 1 and of B is 4. Minus 1 plus 4 equals 3.", tolerance=0),
            num("product-11", "For the same A and B, what is the element in row 1, column 1 of the product A B?", -3, "",
                "Take row 1 of A, which is 2, minus 1, and column 1 of B, which is 1, 5. 2 times 1 plus minus 1 times 5 equals 2 minus 5, which is minus 3.", tolerance=0),
            mcq("transpose-order", "A is a 2 by 3 matrix. What is the order of its transpose?",
                ["2 by 3", "3 by 2", "3 by 3", "2 by 2"], 1,
                "The transpose turns rows into columns, so an m by n matrix becomes n by m. 2 by 3 becomes 3 by 2."),
            mcq("skew-diagonal", "In a skew symmetric matrix, what must every diagonal element be?",
                ["One", "Zero", "Equal to each other but not zero", "Negative"], 1,
                "Skew symmetric means A transpose equals minus A. A diagonal element stays in place under transpose, so it must equal its own negative, which forces it to be zero."),
        ],
    },
    "determinants-and-properties": {
        "practice": [
            num("det-10", "Evaluate the determinant of the matrix with row 1: 3, 2 and row 2: 1, 4.", 10, "",
                "a d minus b c: 3 times 4 is 12, 2 times 1 is 2, and 12 minus 2 equals 10.", tolerance=0),
            mcq("which-has-det", "Which of these matrices has a determinant?",
                ["A 2 by 3 matrix", "A 3 by 1 matrix", "A 3 by 3 matrix", "A 1 by 2 matrix"], 2,
                "Only square matrices have determinants. Of these, only the 3 by 3 matrix is square."),
            num("det-11", "Evaluate the determinant of the matrix with row 1: 2, minus 3 and row 2: 1, 4.", 11, "",
                "a d is 2 times 4, which is 8. b c is minus 3 times 1, which is minus 3. 8 minus minus 3 equals 11.", tolerance=0),
        ],
        "assessment": [
            num("det-zero", "Evaluate the determinant of the matrix with row 1: 5, 2 and row 2: 10, 4.", 0, "",
                "a d is 5 times 4, which is 20. b c is 2 times 10, which is 20. 20 minus 20 equals 0.", tolerance=0),
            mcq("singular-meaning", "A square matrix has determinant zero. What does this tell you?",
                ["It is singular and has no inverse", "It is the identity matrix", "It is non-singular and has an inverse", "It is not a square matrix"], 0,
                "A square matrix with determinant zero is singular. A square matrix has an inverse only if it is non-singular."),
            num("det-3x3-13", "Evaluate the determinant of the 3 by 3 matrix with row 1: 1, 0, 2; row 2: 3, 1, 0; row 3: 0, 2, 1. Expand along row 1.", 13, "",
                "Element 1, sign plus: minor 1 times 1 minus 0 times 2, which is 1. Element 0 contributes nothing. Element 2, sign plus: minor 3 times 2 minus 1 times 0, which is 6, so the term is 12. 1 plus 0 plus 12 equals 13.", tolerance=0),
            num("area-6", "Find the area of the triangle with vertices (0, 0), (4, 0) and (0, 3), in square units.", 6, "square units",
                "One half of the absolute value of: 0 times 0 minus 3, plus 4 times 3 minus 0, plus 0 times 0 minus 0. That is one half of 12, which is 6. Check: base 4, height 3, one half times 4 times 3 is 6.", tolerance=0),
            mcq("cofactor-sign", "In a 3 by 3 determinant, what sign does the cofactor of the element in row 1, column 2 carry?",
                ["Plus", "Minus", "It depends on the element", "Always zero"], 1,
                "The cofactor sign is minus 1 to the power i plus j. For row 1, column 2, i plus j is 3, which is odd, so the sign is minus."),
        ],
    },
}
