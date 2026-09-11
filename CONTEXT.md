# ChessBud

A closed-loop chess improvement and sparring platform. Players connect their Chess.com and/or Lichess accounts, receive an insights report on their strengths and weaknesses, and spar against a human-like AI briefed on those blind spots — or on an upcoming tournament opponent.

## Language

### Players & Profiles

**Player**: A registered ChessBud user.
_Avoid_: User, member, account

**Profile**: The aggregated statistical picture of a Player derived from their game history across all connected Data Sources.
_Avoid_: Account data, user stats

**Data Source**: A provider of game history — Chess.com, Lichess, or ChessBud itself (games played on the platform).
_Avoid_: Platform, provider, integration

**Confidence Score**: A Low / Moderate / High rating indicating how statistically reliable a Player's Insights are, based on sample size (< 20 / 20–60 / 60+ games).
_Avoid_: Accuracy, reliability score

### Insights

**Insights**: The computed strengths and weaknesses breakdown derived from a Player's Profile.
_Avoid_: Analytics, stats, report

### Sparring

**Sparring Session**: A live game played by the Player against the ChessBud AI.
_Avoid_: Game, match, practice game

**Sparring Mode**: The configuration of a Sparring Session — one of: Freeform, Opening Drill, Weakness Targeting, or Strength Testing.
_Avoid_: Game mode, type

**Freeform**: A Sparring Mode with no specific training focus. The Player sets a Relative Difficulty and optional Pre-Game Prompt.
_Avoid_: Standard game, open game

**Weakness Targeting**: A Sparring Mode in which the Director briefs the engine on the Player's specific weak spots and steers the game to exploit them.
_Avoid_: Weakness mode, exploit mode

**Strength Testing**: A Sparring Mode in which the engine plays solid resistant lines to pressure the Player's strongest areas.
_Avoid_: Strength mode

**Opening Drill**: A Sparring Mode in which the game starts from or steers toward a specific opening line or branch.
_Avoid_: Opening practice, line drill

**Relative Difficulty**: The engine's Elo expressed as an offset from the Player's own rating (e.g. +50, -100, Match).
_Avoid_: Difficulty level, AI strength

### AI & Engine

**Director**: The LLM layer (Google Gemini) that translates natural language prompts and Profile data into move evaluation biases for the chess engine. It does not play moves itself.
_Avoid_: AI, model, coach

**Pre-Game Prompt**: A free-text instruction written by the Player before a Sparring Session to influence the Director's initial bias.
_Avoid_: Opening prompt, game prompt

**Mid-Game Prompt**: A free-text instruction sent during a Sparring Session to gradually redirect the Director's move evaluation bias. Takes effect as natural positional opportunities arise.
_Avoid_: In-game chat, mid-game instruction

**Hint**: One of four progressively specific coaching nudges available to the Player during a Sparring Session. Hint 4 reveals the best move and its full justification.
_Avoid_: Tip, suggestion, move hint

### Opponent Scouting

**Opponent Scouting**: The feature that fetches and analyses a third party's public game history to produce a scouting report and enable Opponent-Informed Sparring.
_Avoid_: Player lookup, opponent analysis

**Scouted Player**: The third party whose public game history is being analysed in Opponent Scouting.
_Avoid_: Opponent, target

**Opponent-Informed Sparring**: A Sparring Session where the Director is configured using the Scouted Player's opening repertoire and calibrated to their Elo.
_Avoid_: Ghost mode, opponent clone

**Ghost**: Informal shorthand for the Opponent-Informed Sparring bot. Acceptable in UI copy and internal discussion; avoid in code identifiers.
