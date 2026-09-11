# ChessBuddy — Product Requirements Document

> **Status:** Draft V1  
> **Glossary:** Provisional — terminology may change before development begins.

---

## Problem Statement

Chess players who want to improve their rating hit a frustrating wall: generic puzzle apps tell them *what* to fix but don't let them actually practice it, and standard chess bots play like robots rather than humans. The tools for diagnosing weaknesses and the tools for sparring against those weaknesses have always been separate products. There is no single platform where a player can import their game history, see exactly where they are leaking rating points, and immediately spar against a human-like AI that has been briefed on their specific blind spots — or briefed on an upcoming tournament opponent's tendencies. Players also lack a steerable sparring partner they can prompt in natural language before or during a game.

---

## Solution

ChessBuddy is a closed-loop chess improvement and sparring platform that connects diagnosis directly to deliberate practice. Players import their game history from Chess.com and/or Lichess (or accumulate data by playing on the platform itself), receive a detailed insights report on their strengths and weaknesses, and can immediately launch a sparring session where the AI actively exploits their weak spots — or targets the weak spots of an opponent they're preparing to face. The AI is human-like (not robotic engine play), steerable via natural language prompts, and equipped with a 4-tier progressive hint system that teaches players to reason through positions rather than just memorizing answers.

---

## User Stories

### Account & Data

1. As a new user, I want to be greeted with a dismissable popup asking me to connect my Chess.com or Lichess account, so that my profile can be populated immediately without blocking me from the app.
2. As a user, I want to connect my Chess.com username, so that my public game history is imported and analyzed.
3. As a user, I want to connect my Lichess username, so that my public game history is imported and analyzed.
4. As a user, I want to connect both Chess.com and Lichess simultaneously, so that my insights reflect my full playing history across platforms.
5. As a user, I want games I play on ChessBuddy to be stored in my account, so that they contribute to my insights over time.
6. As a user, I want to export all of my stored ChessBuddy game data, so that I own my data and can use it elsewhere.
7. As a user, I want my insights to be generated from all connected data sources (Chess.com, Lichess, and ChessBuddy games) by default, so that I get the most accurate picture without manual configuration.
8. As an advanced user, I want a (non-prominent) data source selector in my insights settings, so that I can choose which combination of data sources (Chess.com only, Lichess only, ChessBuddy only, or any mix) is used to generate my profile.
9. As a user with few games, I want to see a clear data confidence notice when my sample size is small, so that I understand the insights are estimates and will improve as I play more.
10. As a user, I want the data confidence indicator to distinguish between low (< 20 games), moderate (20–60 games), and high (60+ games) confidence levels, so that I have a precise sense of how reliable my insights are.

### Insights Dashboard (My Profile)

11. As a user, I want to see a strengths and weaknesses breakdown across key dimensions (openings, tactics, endgames, time management, piece safety), so that I know exactly where I am strong and where I am losing rating points.
12. As a user, I want to see my win/draw/loss rates broken down by opening as both White and Black, so that I can identify opening-specific problem areas.
13. As a user, I want to see recurring tactical error patterns (e.g., frequently missing knight forks, dropping pieces to pins), so that I know which tactical motifs to drill.
14. As a user, I want AI-generated practice suggestions based on my profile, so that I don't have to decide what to work on myself.
15. As a user, I want a "Spar Against This Weakness" CTA button directly within the insights dashboard for each identified weakness, so that I can go from diagnosis to practice in one click.
16. As a user, I want a "Test This Strength" CTA button for each identified strength, so that I can verify my strong areas hold up under pressure.

### Sparring Arena

17. As a user, I want to start a freeform sparring match with no specific training focus, so that I can play a normal game against a human-like AI.
18. As a user, I want to set the AI's difficulty relative to my own rating using a slider, so that I can choose between a comfortable session, a matched session, or a challenging one.
19. As a user, I want to see a tooltip (`?` icon) next to the difficulty slider that explains the deliberate practice zone, so that I understand why playing at +50–100 Elo above my rating is recommended for improvement.
20. As a user, I want to enter a free-text prompt before a match starts, so that I can brief the AI on how to play (e.g., "focus on queenside attacks", "play aggressively and sacrifice material", "I want to practice defending passive positions").
21. As a user in a freeform match, I want mid-game prompting to be enabled by default, so that I can redirect the AI's playstyle at any point during the game.
22. As a user in an opening line drill, I want mid-game prompting to be disabled by default (with an option to enable it), so that the AI stays within the line I'm practicing.
23. As a user, I want a pre-game checkbox to toggle mid-game prompting on or off, with a note that it's not recommended when drilling a specific line, so that I make an informed choice.
24. As a user, I want to send the AI a text prompt mid-game to adjust its playstyle (e.g., "try to attack from the queenside as well"), so that I can practice specific scenarios as they emerge.
25. As a user, I want the AI to gradually incorporate my mid-game instruction as natural opportunities arise in the position rather than making abrupt incoherent moves, so that the game remains realistic.
26. As a user, I want to drill a specific opening line (e.g., Sicilian Najdorf, 6.Bg5), so that the game starts from or steers toward that position and I can practice the resulting middlegame.
27. As a user, I want to drill an entire opening branch (e.g., my full White repertoire against 1...e5), so that the AI plays various mainlines and sidelines to stress-test my preparation across the whole branch.
28. As a user, I want to launch a "Spar Against My Weaknesses" session, so that the AI is briefed on my specific weak spots and actively steers the game to exploit them.
29. As a user, I want to launch a "Test My Strengths" session, so that the AI plays solid resistant lines designed to pressure my strongest areas.

### 4-Tier Progressive Hint System

30. As a user, I want a hint button available at any point during a sparring match, so that I can get guidance when I'm stuck without abandoning the game.
31. As a user, I want Hint 1 to give a general chess principle relevant to the current position (calibrated to my rating level), so that I'm reminded of foundational thinking without being told what to look at specifically.
32. As a user, I want Hint 2 to give a position-aware nudge that directs my attention toward the right type of thinking without naming specific pieces, so that I narrow my focus while still doing the work myself.
33. As a user, I want Hint 3 to describe the specific situation on the board (e.g., which piece is in danger, what the threat is) without naming the correct move, so that I can verify the situation myself and find the answer.
34. As a user, I want Hint 4 to give me the best move and a full written justification for it, so that when I'm completely stuck I can learn from the answer and move on.
35. As a user, I want hints to be progressively unlocked (I must request Hint 1 before Hint 2 becomes available, etc.), so that I'm encouraged to think before escalating.
36. As a user, I want the abstraction level of Hint 1 to scale with my rating (a 1600-rated player receives a more advanced principle than a 600-rated player for the same position), so that hints feel appropriately challenging and not condescending.

### Opponent Scouting

37. As a user, I want to enter any Chess.com or Lichess username to pull up a scouting report on that player, so that I can understand their tendencies before playing them.
38. As a user, I want to see the scouted player's opening repertoire as both White and Black (which openings they play, how frequently, their win rates per opening), so that I can prepare a surprise line or exploit their weaker openings.
39. As a user, I want to see the scouted player's statistical weaknesses (low win-rate openings, recurring tactical blind spots, time-trouble patterns), so that I know where to steer the game.
40. As a user, I want to see a head-to-head comparison between my profile and the scouted player's profile across key dimensions, so that I can see clearly where I have the edge and where they outclass me.
41. As a user, I want an AI-generated "matchup edge" summary (e.g., "you have a tactical edge in open games but they outplay you in endgames — keep the position sharp"), so that I have a concrete game plan going into the match.
42. As a user, I want a "Spar Against Their Weaknesses" CTA on the opponent scouting page, so that I can launch a session where the AI plays like the opponent and I practice exploiting their specific gaps.
43. As a user, I want a "Practice Against Their Strengths" CTA on the opponent scouting page, so that I can drill defending or countering the things the opponent does best.
44. As a user, I want the opponent-informed sparring bot to use the scouted player's actual opening repertoire, so that I get realistic prep against their exact lines rather than a generic bot.
45. As a user, I want the opponent-informed sparring bot to be calibrated to the scouted player's Elo, so that the difficulty matches the actual challenge I'll face.

---

## Implementation Decisions

### Data Ingestion Pipeline
- Chess.com and Lichess both expose public game history via free, unauthenticated REST APIs. Games are fetched by username and stored in ChessBuddy's own database per user account.
- ChessBuddy stores games played natively on the platform in the same database, so they contribute to insights alongside imported games.
- A data source selector (advanced, non-prominent in the UI) allows users to choose which combination of sources feeds their insights generation. The default is all connected sources combined.
- A data confidence score (Low / Moderate / High based on game count) is computed and displayed wherever insights are surfaced.

### Insights Analysis Engine
- Game history is categorized by: opening ECO code, game phase where the decisive error occurred, tactical motif of blunders (pin, fork, skewer, back-rank, etc.), time usage patterns, and endgame type.
- Strengths are surfaced with equal weight to weaknesses — this is not a pure bug report.
- AI-generated practice suggestions are produced by an LLM given the user's statistical breakdown, reasoning about the highest-leverage areas to address.

### Sparring Engine Architecture
- Human-like play at specific Elo levels is achieved via Maia Chess neural network weights (trained on human games at 1100–1900 Elo tiers) rather than Stockfish depth reduction, which produces non-human blunder patterns.
- Weakness targeting and pre-game/mid-game prompt steering work by biasing the engine's move evaluation: an LLM "Director" layer translates natural language instructions or user weakness data into weighted evaluation adjustments.
- Mid-game prompts update the Director's bias going forward and take effect naturally as the position evolves. The engine does not make abrupt incoherent regrouping moves.
- The difficulty slider is expressed relative to the user's detected rating (e.g., -100 / Match / +50 / +150), not as a raw Elo number.

### 4-Tier Hint System
- Each hint tier is generated by the LLM using the current board state, engine evaluation, and user's rating as context.
- Hints are progressively unlocked — Hint N+1 becomes available only after Hint N is requested.
- The abstraction level of Hint 1 is calibrated to the user's Elo: players below ~1000 receive principle-level reminders; players above ~1400 receive principle-level questions that assume baseline competence.
- Hint 4 includes the best move in algebraic notation and a written explanation of the strategic and tactical reasoning behind it.

### Opponent Scouting
- Scouting uses the same public API pipeline as personal data ingestion. No login or permission from the scouted player is required (all data is public).
- Opponent-informed sparring bots are configured by feeding their opening book and weakness profile into the Director layer alongside the standard Maia weights, calibrated to the opponent's Elo.
- Data confidence warnings apply to scouting reports as well — if the scouted player has few public games, this is surfaced prominently.

### Monetization Groundwork
- V1 ships with all features free.
- The codebase should support a feature-gating / entitlement layer so specific features can be moved behind a paywall without a large refactor.
- Existing users at the time of paywall introduction will receive 1 year of Pro tier for free.

---

## Suggested Future Paid Features (V2 Monetization Candidates)

| Feature | Rationale |
|---|---|
| Mid-game natural language prompting | High-value differentiator; low cost to gate |
| Hint 4 (full answer + justification) | Valuable enough that casual users will upgrade for it |
| Opponent scouting beyond N free scans/month | High engagement; natural usage cap |
| Unlimited ChessBuddy game storage | Free tier capped at last 100 games |
| Full insights breakdown | Free tier shows top 3 weaknesses; Pro shows full matrix |
| Advanced data source selector | Free users get default (all sources); Pro gets granular control |
| Data export | Pro-only |

---

## Testing Decisions

- A good test verifies observable behavior (what the user sees and experiences), not internal implementation details.
- **Insights Engine:** Given a known set of PGN games, assert expected weakness categories and confidence scores.
- **Sparring Engine / Director Layer:** Given a natural language prompt + board state, assert the resulting move is consistent with the instruction (e.g., a queenside-targeted prompt produces moves on the a/b/c files).
- **Hint System:** Assert hints are progressive (Hint 2 cannot be requested before Hint 1); Hint 4 always includes algebraic notation; hint content is position-specific, not boilerplate.
- **Data Ingestion:** Mock the Chess.com and Lichess APIs; assert games are correctly stored, deduplicated, and attributed to the correct source.
- **Confidence Scoring:** Assert correct tier (Low / Moderate / High) at boundary game counts.

---

## Out of Scope (V1)

- AI-generated training roadmaps or goal-setting plans
- Social features (leaderboards, friend lists, user-vs-user match challenges)
- Live multiplayer (human vs human)
- Mobile native apps — web-first
- Video or annotation-based game review
- Standalone puzzle drill mode
- Tournament bracket or club management
- Paid tier activation (groundwork laid, not activated)

---

## Further Notes

- **Glossary is provisional.** Terms like "Opponent-Informed Sparring", "Weakness Targeting", "Strength Testing" are working titles. Final naming and copy TBD.
- **Data privacy:** Only public Chess.com and Lichess data is used. No private data is accessed. This must be stated clearly in onboarding and the privacy policy.
- **Opponent scouting ethics:** All scouted data is public. Compliance with Chess.com and Lichess terms of service should be verified with legal before launch.
- **Maia Chess weights** are open-source — commercial use licensing should be confirmed before integration.
- The data confidence warning should appear: (1) on the insights dashboard, (2) inline next to any insight derived from a small sample, and (3) on opponent scouting pages when the scouted player has few public games.
