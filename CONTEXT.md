# ChessBud — Domain Context

## What is ChessBud?

ChessBud (chessbud.me) is a closed-loop chess improvement and sparring platform. Players connect their Chess.com and/or Lichess accounts, receive an insights report on their strengths and weaknesses, and spar against a human-like AI that has been briefed on those specific blind spots — or on an opponent they are preparing to face.

## Ubiquitous Language

> **Note:** This glossary is provisional. Terms may be renamed before or during development.

| Term | Definition |
| --- | --- |
| **Player** | A registered ChessBud user. |
| **Profile** | The aggregated statistical picture of a Player derived from their game history across all connected data sources. |
| **Data Source** | A provider of game history: Chess.com, Lichess, or ChessBud itself (games played on the platform). |
| **Insights** | The computed strengths and weaknesses breakdown derived from a Player's Profile. |
| **Confidence Score** | A Low / Moderate / High rating indicating how statistically reliable a Player's Insights are, based on sample size (< 20 / 20–60 / 60+ games). |
| **Sparring Session** | A live game played by the Player against the ChessBud AI. |
| **Sparring Mode** | The configuration of a Sparring Session: Freeform, Opening Drill, Weakness Targeting, or Strength Testing. |
| **Weakness Targeting** | A Sparring Mode in which the AI is briefed on the Player's specific weak spots and steers the game to exploit them. |
| **Strength Testing** | A Sparring Mode in which the AI plays solid resistant lines designed to pressure the Player's strongest areas. |
| **Opening Drill** | A Sparring Mode in which the game starts from or steers toward a specific opening line or branch. |
| **Director** | The LLM layer that translates natural language prompts and Profile data into move evaluation biases for the chess engine. |
| **Pre-Game Prompt** | A free-text instruction the Player writes before a Sparring Session to influence the AI's playstyle. |
| **Mid-Game Prompt** | A free-text instruction sent during a Sparring Session to gradually redirect the AI's move preferences. |
| **Hint** | One of four progressively specific coaching nudges available to the Player during a Sparring Session. |
| **Opponent Scouting** | The feature that fetches and analyses a third party's public game history to produce a scouting report and enable Opponent-Informed Sparring. |
| **Scouted Player** | The third party whose public game history is being analysed in Opponent Scouting. |
| **Opponent-Informed Sparring** | A Sparring Session where the AI is configured using the Scouted Player's opening repertoire and calibrated to their Elo. |
| **Ghost** | Informal name for the Opponent-Informed Sparring bot. |
| **Relative Difficulty** | The AI's Elo expressed as an offset from the Player's own rating (e.g. +50, -100, Match). |
