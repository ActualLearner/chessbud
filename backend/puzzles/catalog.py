from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class CuratedPuzzleTemplate:
    title: str
    motif: str
    difficulty: str
    rating: int
    fen: str
    solution_moves: list[str]
    hint_text: str
    explanation: str


CURATED_PUZZLES: list[CuratedPuzzleTemplate] = [
    CuratedPuzzleTemplate(
        title="Back-Rank Execution",
        motif="Back-Rank Mate",
        difficulty="Beginner",
        rating=950,
        fen="6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1",
        solution_moves=["Rd8#"],
        hint_text="Black's king is trapped behind an unmoved f7-g7-h7 pawn shield.",
        explanation="1. Rd8# exploits the undefended 8th rank for immediate checkmate.",
    ),
    CuratedPuzzleTemplate(
        title="Arabian Rook & Knight Mate",
        motif="Checkmate Pattern",
        difficulty="Beginner",
        rating=1050,
        fen="7k/R7/5N2/8/8/8/6PP/6K1 w - - 0 1",
        solution_moves=["Rh7#"],
        hint_text="Your knight covers g8 and defends h7 simultaneously.",
        explanation="1. Rh7# delivers classic Arabian Mate supported by the f6 knight.",
    ),
    CuratedPuzzleTemplate(
        title="Back-Rank Deflection",
        motif="Deflection",
        difficulty="Intermediate",
        rating=1350,
        fen="2r3k1/5ppp/8/8/3Q4/8/3R1PPP/6K1 w - - 0 1",
        solution_moves=["Qd8+", "Rxd8", "Rxd8#"],
        hint_text="Lure the c8 rook off the back rank before recapturing.",
        explanation="1. Qd8+ forces 1...Rxd8, overloading the rook so 2. Rxd8# is checkmate.",
    ),
    CuratedPuzzleTemplate(
        title="Smothered Mate Sequence",
        motif="Smothered Mate",
        difficulty="Advanced",
        rating=1720,
        fen="5rk1/5Npp/8/8/8/1Q6/6PP/6K1 w - - 0 1",
        solution_moves=["Nh6+", "Kh8", "Qg8+", "Rxg8", "Nf7#"],
        hint_text=(
            "Check with the knight first to force Kh8, then clear the corner with a sacrifice."
        ),
        explanation=(
            "1. Nh6+ Kh8 2. Qg8+! Rxg8 3. Nf7# traps Black's king behind its own rook and pawns."
        ),
    ),
    CuratedPuzzleTemplate(
        title="Knight Royal Fork",
        motif="Knight Fork",
        difficulty="Beginner",
        rating=1150,
        fen="2q1k3/8/8/1N6/8/8/5PPP/6K1 w - - 0 1",
        solution_moves=["Nd6+", "Kf8", "Nxc8"],
        hint_text="Search for a knight check that lands within jumping distance of c8.",
        explanation="1. Nd6+ forks the king on e8 and queen on c8, winning the queen cleanly.",
    ),
    CuratedPuzzleTemplate(
        title="Protected Rook Skewer",
        motif="Skewer",
        difficulty="Intermediate",
        rating=1420,
        fen="8/8/4k2q/1P6/8/R7/8/6K1 w - - 0 1",
        solution_moves=["Ra6+", "Kd5", "Rxh6"],
        hint_text=(
            "Align your rook behind an outpost pawn to attack king and queen on the 6th rank."
        ),
        explanation="1. Ra6+ checks the king along the 6th rank while protected by the b5 pawn.",
    ),
    CuratedPuzzleTemplate(
        title="Bishop Skewers the Corner Rook",
        motif="Skewer",
        difficulty="Beginner",
        rating=1180,
        fen="6r1/5k2/8/8/8/1B6/5PPP/6K1 w - - 0 1",
        solution_moves=["Bc4+", "Kf6", "Bxg8"],
        hint_text="Step your bishop onto the a2-g8 diagonal with tempo.",
        explanation="1. Bc4+ skewers Black's king on f7 against the unprotected g8 rook.",
    ),
    CuratedPuzzleTemplate(
        title="Supported File Pin",
        motif="Pin",
        difficulty="Intermediate",
        rating=1380,
        fen="3k4/5ppp/8/8/3q2B1/8/5PPP/R5K1 w - - 0 1",
        solution_moves=["Rd1", "Qxd1+", "Bxd1"],
        hint_text="Use your g4 bishop as an anchor to pin the queen along the d-file.",
        explanation="1. Rd1 pins the black queen directly to the king on d8 while defended by Bg4.",
    ),
    CuratedPuzzleTemplate(
        title="Discovered Check Wins Queen",
        motif="Discovered Attack",
        difficulty="Intermediate",
        rating=1520,
        fen="4k3/5ppp/7q/4B3/8/8/5PPP/4R1K1 w - - 0 1",
        solution_moves=["Bf4+", "Qe6", "Rxe6+"],
        hint_text="Move the bishop off the e-file so your rook checks while attacking the queen.",
        explanation="1. Bf4+ unleashes a discovered check from Re1 and attacks the h6 queen.",
    ),
    CuratedPuzzleTemplate(
        title="Classical Greek Gift Sacrifice",
        motif="Kingside Attack",
        difficulty="Advanced",
        rating=1680,
        fen="rnbq1rk1/ppp2ppp/4p3/3pP3/3P4/3B1N2/PPP2PPP/RNBQK2R w KQ - 0 1",
        solution_moves=["Bxh7+", "Kxh7", "Ng5+"],
        hint_text=(
            "Black lacks a knight on f6; check whether h7 is vulnerable to a bishop sacrifice."
        ),
        explanation=(
            "1. Bxh7+ Kxh7 2. Ng5+ brings the knight and queen into a decisive kingside storm."
        ),
    ),
    CuratedPuzzleTemplate(
        title="Lucena Bridge Technique",
        motif="Rook Endgame",
        difficulty="Advanced",
        rating=1820,
        fen="1K1k4/1P6/8/8/8/8/4R3/2r5 w - - 0 1",
        solution_moves=["Rd2+", "Ke7", "Rd4"],
        hint_text=(
            "Drive the enemy king away by one file, then place your rook on the 4th rank."
        ),
        explanation=(
            "1. Rd2+ Ke7 2. Rd4 prepares the classic 4th-rank shield to escort the b7 pawn."
        ),
    ),
    CuratedPuzzleTemplate(
        title="Pawn Breakthrough in King & Pawn Ending",
        motif="Pawn Endgame",
        difficulty="Intermediate",
        rating=1550,
        fen="8/5ppp/8/5PPP/8/8/4K2k/8 w - - 0 1",
        solution_moves=["g6", "hxg6", "f6"],
        hint_text=(
            "Sacrifice pawns symmetrically to force one pawn past Black's three defenders."
        ),
        explanation=(
            "1. g6 opens lines decisively; after 1...hxg6 2. f6 creates an unstoppable passed pawn."
        ),
    ),
]
