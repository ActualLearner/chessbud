export type StudyCategory =
  | "Open Games"
  | "Semi-Open"
  | "Closed Games"
  | "Indian Systems"
  | "Flank & System"
  | "Endgame Reference";

export interface StudyEntry {
  id: string;
  eco: string;
  name: string;
  category: StudyCategory;
  fen: string;
  moves: string[];
  recommendedColor: "white" | "black";
  pawnBreaks: string[];
  whitePlans: string[];
  blackPlans: string[];
  keyTraps: string[];
  summary: string;
}

export const OPENING_STUDY_CATALOG: StudyEntry[] = [
  {
    id: "sicilian-najdorf",
    eco: "B90",
    name: "Sicilian Defense: Najdorf Variation",
    category: "Semi-Open",
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "a6", "Bg5", "e6", "f4"],
    recommendedColor: "black",
    pawnBreaks: ["d5", "b5", "e5", "f5"],
    whitePlans: [
      "Launch kingside pawn storm (g4-g5, f5) after queenside castling.",
      "Pressure the backward d6 pawn and sacrifice on e6/f5 if Black delays development.",
      "Control d5 with pieces and push e5 when Black's king stays in the center.",
    ],
    blackPlans: [
      "Expand on the queenside with ...b5, ...Bb7, and ...Rc8.",
      "Use the half-open c-file and sacrifice the exchange on c3 when justified.",
      "Prepare central counterstrikes ...d5 or ...e5 at the right tactical moment.",
    ],
    keyTraps: [
      "Poisoned Pawn (...Qb6 attacking b2 while eyeing e3/f2 tactics).",
      "6.Bg5 e6 7.f4 h6!? triggers razor-sharp tactical lines on both wings.",
    ],
    summary:
      "The richest battleground in asymmetric chess: White seeks kingside initiative while Black builds structural queenside counterplay.",
  },
  {
    id: "sicilian-dragon",
    eco: "B76",
    name: "Sicilian Defense: Dragon Yugoslav Attack",
    category: "Semi-Open",
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "g6", "Be3", "Bg7", "f3", "O-O", "Qd2", "Nc6", "Bc4"],
    recommendedColor: "black",
    pawnBreaks: ["h4-h5", "d5", "b5"],
    whitePlans: [
      "Trade dark-squared bishops via Bh6 and push h4-h5 to pry open the h-file.",
      "Safeguard the queenside king behind Kb1 and slow down Black's ...Rxc3 sacrifices.",
    ],
    blackPlans: [
      "Activate the g7 dragon bishop down the a1-h8 diagonal and line rooks along the c-file.",
      "Time ...d5 central counterblows or exchange sacrifices ...Rxc3 to shatter White's pawn cover.",
    ],
    keyTraps: [
      "White must watch for ...Qa5 and ...Rxc3! even at the cost of the exchange.",
      "Playing premature h5 without Kb1 often runs into ...Nxh5 ...Qa5 mate threats.",
    ],
    summary:
      "Direct opposite-side castling race where every single tempo along the h- and c-files decides the game.",
  },
  {
    id: "sicilian-alapin",
    eco: "B22",
    name: "Sicilian Defense: Alapin (2.c3)",
    category: "Semi-Open",
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    moves: ["e4", "c5", "c3", "Nf6", "e5", "Nd5", "d4", "cxd4", "Nf3", "Nc6", "cxd4", "d6"],
    recommendedColor: "white",
    pawnBreaks: ["d4", "d5", "f6"],
    whitePlans: [
      "Establish a strong classical d4+e4 pawn center and force an isolated d5 queen's pawn.",
      "Develop pieces harmoniously (Bc4, O-O, Re1, Qe2) toward Black's kingside.",
    ],
    blackPlans: [
      "Strike immediately at White's center with ...d5 or ...Nf6 followed by ...d6.",
      "Pressure White's isolated d4 pawn (if cxd4 ...Nc6) with ...Bg4 and ...Qb6.",
    ],
    keyTraps: [
      "On 2...d5 3.exd5 Qxd5 4.d4, Black must avoid wasting tempos with the queen.",
      "White's 5.Bc4 targets a careless knight on d5.",
    ],
    summary:
      "Side-steps main Open Sicilian theory in favor of clean central control and clear IQP plans.",
  },
  {
    id: "caro-kann-advance",
    eco: "B12",
    name: "Caro-Kann Defense: Advance Variation",
    category: "Semi-Open",
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    moves: ["e4", "c6", "d4", "d5", "e5", "Bf5", "Nf3", "e6", "Be2", "c5"],
    recommendedColor: "black",
    pawnBreaks: ["c5", "f6", "h4-h5"],
    whitePlans: [
      "Gain kingside space with e5 and attack the f5 bishop via g4/Nh4 ideas (Tal Attack).",
      "Press the queenside light squares once Black invests in ...c5.",
    ],
    blackPlans: [
      "Solve the c8 bishop early by developing ...Bf5 before ...e6.",
      "Undermine White's central chain with ...c5 and later ...f6.",
    ],
    keyTraps: [
      "Early h4 can trap the f5 bishop if Black forgets ...h5 or ...h6!",
      "Playing ...c5 immediately on move 3 before ...Bf5 yields equality in different Pawn structures.",
    ],
    summary:
      "Sound structural battle where Black trades off the light-squared bishop cleanly and chips away at d4.",
  },
  {
    id: "french-winawer",
    eco: "C18",
    name: "French Defense: Winawer Variation",
    category: "Semi-Open",
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    moves: ["e4", "e6", "d4", "d5", "Nc3", "Bb4", "e5", "c5", "a3", "Bxc3+", "bxc3", "Ne7"],
    recommendedColor: "black",
    pawnBreaks: ["c5", "f6", "f4"],
    whitePlans: [
      "Exploit the dark-square holes via Qg4 targeting g7 and h7.",
      "Activate the dark-squared bishop along a3-f8 to cripple Black's castling.",
    ],
    blackPlans: [
      "Play against White's doubled c-pawns and pressure c3/c4.",
      "Blockade on the dark squares (...Qa5, ...Bd7, ...Qa4) before White crashes through on the kingside.",
    ],
    keyTraps: [
      "Qg4 frequently forks g7 and the knight's defense; Black must choose between ...Kf8 and ...O-O counterattacks.",
    ],
    summary:
      "Sharpest French battleground trading Black's dark-squared bishop for structural damage against White's queenside.",
  },
  {
    id: "italian-giuoco-piano",
    eco: "C54",
    name: "Italian Game: Giuoco Piano",
    category: "Open Games",
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "c3", "Nf6", "d3", "d6", "O-O", "a6", "Bb3"],
    recommendedColor: "white",
    pawnBreaks: ["d4", "d5", "b4"],
    whitePlans: [
      "Play d3, Re1, Nbd2-f1-g3 maneuver to build slow kingside pressure.",
      "Prepare c3-d4 at the ideal moment when Black overextends.",
    ],
    blackPlans: [
      "Retreat ...Ba7 and preserve flexibility with ...a6, ...O-O, and ...h6.",
      "Strike back with ...d5 once White removes control over the center.",
    ],
    keyTraps: [
      "Capturing prematurely on e4 after 4.d4 cxd4 can invite 5.e5 tactics if unprepared.",
    ],
    summary:
      "Modern grandmaster favorite combining deep piece maneuvering with crisp central breaks.",
  },
  {
    id: "ruy-lopez-morphy",
    eco: "C78",
    name: "Ruy Lopez: Closed Spanish",
    category: "Open Games",
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6", "O-O", "Be7", "Re1", "b5", "Bb3", "d6", "c3", "O-O"],
    recommendedColor: "white",
    pawnBreaks: ["d4", "d5", "c5"],
    whitePlans: [
      "Complete h3, d4, and Nbd2-f1-g3-f5 maneuvering.",
      "Contest the a-file with a4 after Black commits ...b5.",
    ],
    blackPlans: [
      "Choose between Chigorin (...Na5 ...c5), Breyer (...Nb8-d7), or Marshall (...d5 gambit).",
      "Generate queenside counterplay with ...c5 and ...c4 or challenge the center via ...exd4.",
    ],
    keyTraps: [
      "Noah's Ark Trap: catching White's light-squared bishop on b3 with ...c5 and ...c4!",
      "After O-O, 8...O-O allows Marshall Attack on 9.c3 d5!",
    ],
    summary:
      "The classic strategic test of chess mastery combining slow tension with sudden kingside storms.",
  },
  {
    id: "ruy-lopez-berlin",
    eco: "C67",
    name: "Ruy Lopez: Berlin Endgame",
    category: "Open Games",
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "Nf6", "O-O", "Nxe4", "d4", "Nd6", "Bxc6", "dxc6", "dxe5", "Nf5", "Qxd8+", "Kxd8"],
    recommendedColor: "black",
    pawnBreaks: ["e6", "h5", "c5"],
    whitePlans: [
      "Push the 4-vs-3 kingside pawn majority cleanly without allowing Black's bishop pair to shine.",
      "Trade down strategically if Black over-pushes queenside pawns.",
    ],
    blackPlans: [
      "Use the bishop pair and compact structure to clamp down on e5.",
      "Centralize the king to e8/e6 and mobilize rooks on open files.",
    ],
    keyTraps: [
      "5.O-O Nxe4 6.Re1 Nd6 7.Nxe5! Be7 leads to tactical complications around e7.",
    ],
    summary:
      "Queenless middlegame powerhouse testing technique: White holds the healthier majority, Black holds the two bishops.",
  },
  {
    id: "scotch-game",
    eco: "C45",
    name: "Scotch Game: Classical (4...Bc5)",
    category: "Open Games",
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    moves: ["e4", "e5", "Nf3", "Nc6", "d4", "exd4", "Nxd4", "Bc5", "Be3", "Qf6", "c3", "Nge7"],
    recommendedColor: "white",
    pawnBreaks: ["f4", "d5", "b4"],
    whitePlans: [
      "Maintain the extra central space and expand with Bc4, O-O, and f4.",
      "Attack Black's e5 pawn square deficit and open central lines.",
    ],
    blackPlans: [
      "Target d4 immediately with ...Bc5, ...Qf6, and ...Nge7.",
      "Undermine White's d4 foothold with ...d5 breaks once kingside development completes.",
    ],
    keyTraps: [
      "Playing Nxc6 bxc6 lets Black recapture toward the center and unleash fast piece activity.",
    ],
    summary:
      "Immediate open central battle bypassing Ruy Lopez maneuvering for clean tactical play.",
  },
  {
    id: "qgd-orthodox",
    eco: "D63",
    name: "Queen's Gambit Declined: Orthodox",
    category: "Closed Games",
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    moves: ["d4", "d5", "c4", "e6", "Nc3", "Nf6", "Bg5", "Be7", "e3", "O-O", "Nf3", "Nbd7", "Rc1"],
    recommendedColor: "white",
    pawnBreaks: ["e4", "b4-b5", "c5"],
    whitePlans: [
      "Execute the queenside Minority Attack (a3, b4-b5) in Carlsbad structures (after cxd5 exd5).",
      "Time central break e3-e4 cleanly after completing development.",
    ],
    blackPlans: [
      "Release the c8 bishop via ...c5 or ...e5 pawn breaks after ...Re8 and ...Nf8.",
      "Meet Minority Attack with ...Ne4 trades and kingside counterplay.",
    ],
    keyTraps: [
      "Black must know why 4...Nbd7 allows cxd5 exd5 Nxd5?! only fails in certain move orders — watch Elephant Trap!",
    ],
    summary:
      "Classical d4 cornerstone teaching Carlsbad pawn structures, minority attacks, and central freeing breaks.",
  },
  {
    id: "slav-defense",
    eco: "D15",
    name: "Slav Defense: Mainline (4...a6 / 4...dxc4)",
    category: "Closed Games",
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    moves: ["d4", "d5", "c4", "c6", "Nf3", "Nf6", "Nc3", "dxc4", "a4", "Bf5"],
    recommendedColor: "black",
    pawnBreaks: ["e4", "e5", "c5"],
    whitePlans: [
      "Prevent ...b5 with a4, then play Ne5 and f3-e4 to dominate the center.",
      "Regain c4 cleanly with e3 and Bxc4 while eyeing e4.",
    ],
    blackPlans: [
      "Develop the light-squared bishop cleanly to f5 or g4 BEFORE shutting it in with ...e6.",
      "Hold central dark squares (...e6, ...Bb4, ...Nbd7) and strike back with ...c5 or ...e5.",
    ],
    keyTraps: [
      "Without a4, Black easily holds the c4 pawn permanently with ...b5!",
    ],
    summary:
      "Rock-solid d4 defense that preserves Black's light-squared bishop activity.",
  },
  {
    id: "london-system",
    eco: "D02",
    name: "London System",
    category: "Flank & System",
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    moves: ["d4", "d5", "Nf3", "Nf6", "Bf4", "e6", "e3", "Bd6", "Bg3", "O-O", "Nbd2"],
    recommendedColor: "white",
    pawnBreaks: ["c4", "e4", "c5"],
    whitePlans: [
      "Anchor a strong knight on e5 supported by f4/d4 pyramid.",
      "Attack kingside if Black trades on g3 (opening the h-file for the rook!).",
    ],
    blackPlans: [
      "Challenge the d4 base early with ...c5 and ...Qb6 attacking b2.",
      "Contest the h7-b1 diagonal with ...Bd6 or ...Nh5 to neutralize the f4 bishop.",
    ],
    keyTraps: [
      "Carelessly recapturing hxg3 allows attacks against castled kings, whereas playing ...Nc6 without ...c5 stalls Black's counterplay.",
    ],
    summary:
      "Flexible pyramid system offering reliable development, kingside attacking potential, and e5 outpost mastery.",
  },
  {
    id: "kings-indian",
    eco: "E97",
    name: "King's Indian Defense: Mar del Plata",
    category: "Indian Systems",
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    moves: ["d4", "Nf6", "c4", "g6", "Nc3", "Bg7", "e4", "d6", "Nf3", "O-O", "Be2", "e5", "O-O", "Nc6", "d5", "Ne7"],
    recommendedColor: "black",
    pawnBreaks: ["c4-c5", "f7-f5", "g7-g5-g4"],
    whitePlans: [
      "Storm the queenside with Ne1-d3, c5, cxd6, and Rc1 infiltration down the c-file.",
      "Keep Black's king attack slow by clamping down on g4.",
    ],
    blackPlans: [
      "Reroute knights (...Ne8 or ...Nd7) to play ...f5 and launch ...f4, ...g5-g4 mating attack.",
      "Sacrifice a minor piece on h3 or g4 once pawns lock open kingside files.",
    ],
    keyTraps: [
      "White's queenside breakthrough is often faster by moves, while Black's kingside attack hits the king directly!",
    ],
    summary:
      "Classic pawn-chain confrontation where White attacks the queenside and Black attacks White's king.",
  },
  {
    id: "nimzo-indian",
    eco: "E46",
    name: "Nimzo-Indian Defense: Rubinstein",
    category: "Indian Systems",
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    moves: ["d4", "Nf6", "c4", "e6", "Nc3", "Bb4", "e3", "O-O", "Nge2", "d5"],
    recommendedColor: "black",
    pawnBreaks: ["c5", "e4", "dxc4"],
    whitePlans: [
      "Avoid doubled c-pawns via Nge2, push a3, and expand in the center with e4.",
      "Use the bishop pair to dominate dark squares if Black hands over b4.",
    ],
    blackPlans: [
      "Fight for central e4 square control and attack doubled c4 pawns in Samisch structures.",
      "Vary cleanly between ...d5, ...c5, and ...b6 setups depending on White's third/fourth move.",
    ],
    keyTraps: [
      "Watch for ...c5 creating light-square paralysis against c4 when White fails to protect d4/e4.",
    ],
    summary:
      "Hyper-flexible master defense pinning the c3 knight to conquer e4 and dictate pawn structure.",
  },
  {
    id: "english-reversed-sicilian",
    eco: "A22",
    name: "English Opening: Reversed Sicilian",
    category: "Flank & System",
    fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    moves: ["c4", "e5", "Nc3", "Nf6", "g3", "d5", "cxd5", "Nxd5", "Bg2", "Nb6"],
    recommendedColor: "white",
    pawnBreaks: ["d4", "b4", "f5"],
    whitePlans: [
      "Fianchetto the bishop on g2 and exert long-diagonal pressure toward d5 and b7.",
      "Expand with b4, Rb1, and d3/a4 against Black's knight on b6.",
    ],
    blackPlans: [
      "Retain active central piece play with ...Nc6, ...Be7, ...Be6, and ...f6.",
      "Look for ...Nd4 jumps or kingside ...h5/...Qd7 attacking chances.",
    ],
    keyTraps: [
      "Be alert to ...Be6 and ...Qd7 trading off White's fianchetto g2 dragon bishop!",
    ],
    summary:
      "Sicilian Dragon structures played with White a full tempo ahead.",
  },
  {
    id: "endgame-lucena",
    eco: "END",
    name: "Endgame Reference: Lucena Position",
    category: "Endgame Reference",
    fen: "1K1k4/1P6/8/8/8/8/4R3/2r5 w - - 0 1",
    moves: ["Rd2+", "Ke7", "Rd4", "Rc2", "Ka7", "Ra2+", "Kb6", "Rb2+", "Kc6", "Rc2+", "Kb5", "Rb2+", "Rb4"],
    recommendedColor: "white",
    pawnBreaks: [],
    whitePlans: [
      "Cut off the opposing king first (`Rd2+` forces `...Ke7`), then lift the rook to the 4th rank (`Rd4`) to build the bridge.",
      "March the king toward the rook and block checks on the 4th rank (`Rb4`).",
    ],
    blackPlans: [
      "Harass White's king from behind with endless checks once the pawn isn't blocked.",
      "Prevent White's king from emerging if White skips building the 4th-rank shield.",
    ],
    keyTraps: [
      "Simply moving Ka7 immediately lets Black stay checking forever from a2/b2 unless you prepare the 4th-rank shield!",
    ],
    summary:
      "The fundamental winning rook+pawn endgame technique you must master to convert extra-pawn rook endings.",
  },
  {
    id: "endgame-philidor",
    eco: "END",
    name: "Endgame Reference: Philidor 3rd-Rank Defense",
    category: "Endgame Reference",
    fen: "4k3/8/8/4PK2/R7/8/8/4r3 b - - 0 1",
    moves: ["Re2", "Ke6", "Kf8", "Ra8+", "Kg7", "Ke7", "Rxe5+"],
    recommendedColor: "black",
    pawnBreaks: ["e6"],
    whitePlans: [
      "Push the pawn to the 6th rank to fight for Lucena if Black abandons the 3rd rank prematurely.",
    ],
    blackPlans: [
      "Hold the rook passively on the 3rd (or 6th for Black) rank to deny White's king forward squares.",
      "Switch behind the pawn (`Re1`/`Rb1`) with relentless vertical checks the moment White pushes e6!",
    ],
    keyTraps: [
      "Dropping behind the pawn BEFORE White advances e6 lets White gain shelter right in front of the pawn!",
    ],
    summary:
      "The essential drawing method in inferior rook+pawn endgames via 3rd-rank blockade + back-rank checks.",
  },
];
