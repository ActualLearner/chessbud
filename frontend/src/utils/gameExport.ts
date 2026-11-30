import { Chess, DEFAULT_FEN } from "../chess";

export interface PgnExportInput {
  moves: string[];
  startFen?: string | null;
  headers?: Record<string, string | null | undefined>;
  result?: string | null;
}

function pgnDate(date: Date): string {
  const y = String(date.getFullYear());
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}.${m}.${d}`;
}

/**
 * Build a PGN with the seven standard tag pairs (plus SetUp/FEN for games that
 * did not start from the initial position). Moves that fail to replay are
 * dropped from that point on rather than producing an invalid file.
 */
export function buildPgn({ moves, startFen, headers = {}, result }: PgnExportInput, now: Date = new Date()): string {
  const fen = startFen && startFen !== "start" ? startFen : DEFAULT_FEN;
  const game = new Chess(fen);
  const tags: Record<string, string> = {
    Event: "ChessBud game",
    Site: "ChessBud",
    Date: pgnDate(now),
    Round: "-",
    White: "?",
    Black: "?",
    Result: result ?? "*",
  };
  for (const [key, value] of Object.entries(headers)) {
    if (value) tags[key] = value;
  }
  if (fen !== DEFAULT_FEN) {
    tags.SetUp = "1";
    tags.FEN = fen;
  }
  for (const [key, value] of Object.entries(tags)) game.setHeader(key, value);

  for (const san of moves) {
    try {
      game.move(san);
    } catch {
      break;
    }
  }
  return game.pgn();
}

/** File name like "chessbud-2026-11-20-white-vs-engine.pgn". */
export function pgnFilename(parts: string[], now: Date = new Date()): string {
  const slug = parts
    .filter(Boolean)
    .join("-")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const date = pgnDate(now).replace(/\./g, "-");
  return `chessbud-${date}${slug ? `-${slug}` : ""}.pgn`;
}

/** Link that opens a position (and optional move list) on the analysis board. */
export function analysisUrl(startFen: string | null | undefined, moves: string[] = []): string {
  const params = new URLSearchParams();
  if (startFen && startFen !== DEFAULT_FEN && startFen !== "start") params.set("fen", startFen);
  if (moves.length > 0) params.set("moves", moves.join(" "));
  const qs = params.toString();
  return qs ? `/analysis?${qs}` : "/analysis";
}

/** Replay a space-separated SAN list from a position, stopping at the first bad move. */
export function parseMoveParam(startFen: string, param: string | null): string[] {
  if (!param) return [];
  const game = new Chess(startFen);
  const played: string[] = [];
  for (const token of param.trim().split(/\s+/)) {
    try {
      played.push(game.move(token).san);
    } catch {
      break;
    }
  }
  return played;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function downloadText(filename: string, text: string, mime = "application/x-chess-pgn"): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
