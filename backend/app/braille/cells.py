"""Braille cell helpers: dot numbers <-> Unicode braille <-> North American Braille ASCII (BRF)."""

# Index = dot bitmask (dot1=1, dot2=2, dot3=4, dot4=8, dot5=16, dot6=32). Standard NABCC/BRF table.
BRF_CHARS = " A1B'K2L@CIF/MSP\"E3H9O6R^DJG>NTQ,*5<-U8V.%[$+X!&;:4\\0Z7(_?W]#Y)="
BLANK = "\u2800"


def cell(dots: str) -> str:
    """'1345' -> '⠝'. Empty string -> blank cell."""
    mask = 0
    for d in dots:
        mask |= 1 << (int(d) - 1)
    return chr(0x2800 + mask)


def cells(*groups: str) -> str:
    return "".join(cell(g) for g in groups)


def is_six_dot(ch: str) -> bool:
    return 0x2800 <= ord(ch) <= 0x283F


def to_brf(unicode_braille: str) -> str:
    """Convert six-dot Unicode braille to BRF ASCII. Spaces/newlines/form feeds pass through."""
    out = []
    for ch in unicode_braille:
        if ch in "\n\f":
            out.append(ch)
        elif ch == " ":
            out.append(" ")
        elif is_six_dot(ch):
            out.append(BRF_CHARS[ord(ch) - 0x2800])
        else:
            raise ValueError(f"Not a six-dot braille cell: {ch!r}")
    return "".join(out)


def dots_of(ch: str) -> str:
    """'⠝' -> '1345' (used for tactile rendering)."""
    mask = ord(ch) - 0x2800
    return "".join(str(i + 1) for i in range(6) if mask & (1 << i))


LETTERS = {
    "a": "1", "b": "12", "c": "14", "d": "145", "e": "15", "f": "124", "g": "1245", "h": "125",
    "i": "24", "j": "245", "k": "13", "l": "123", "m": "134", "n": "1345", "o": "135", "p": "1234",
    "q": "12345", "r": "1235", "s": "234", "t": "2345", "u": "136", "v": "1236", "w": "2456",
    "x": "1346", "y": "13456", "z": "1356",
}
