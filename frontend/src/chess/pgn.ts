import type { ParsedPgn, PgnMoveMeta } from './types';

function parseClockSeconds(comment: string): number | undefined {
  const match = /\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/.exec(comment);
  if (!match) return undefined;
  const h = Number(match[1] ?? 0);
  const m = Number(match[2] ?? 0);
  const s = Number(match[3] ?? 0);
  return h * 3600 + m * 60 + s;
}

function parseEvalCp(comment: string): number | undefined {
  const match = /\[%eval\s+([+-]?\d+(?:\.\d+)?|#[-+]?\d+)\]/.exec(comment);
  if (!match) return undefined;
  const val = match[1] ?? '';
  if (val.startsWith('#')) {
    return val.includes('-') ? -10000 : 10000;
  }
  return Math.round(Number(val) * 100);
}

const RESULT_TOKENS = new Set(['1-0', '0-1', '1/2-1/2', '*']);

export function parsePgnText(rawPgn: string): ParsedPgn {
  const headers: Record<string, string> = {};
  const lines = rawPgn.replace(/\r\n/g, '\n').split('\n');
  const bodyLines: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    const headerMatch = /^\[([A-Za-z0-9_]+)\s+"((?:[^"\\]|\\.)*)"\]$/.exec(trimmed);
    if (headerMatch && bodyLines.length === 0) {
      const key = headerMatch[1];
      const val = (headerMatch[2] ?? '').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
      if (key) headers[key] = val;
    } else {
      bodyLines.push(line);
    }
  }

  const body = bodyLines.join(' ');
  const moves: PgnMoveMeta[] = [];
  let result = headers.Result ?? '*';

  let i = 0;
  let currentMoveNum = 1;
  let variationDepth = 0;

  while (i < body.length) {
    const ch = body[i] ?? '';

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Line comment starting with ;
    if (ch === ';') {
      while (i < body.length && body[i] !== '\n') i++;
      continue;
    }

    // Nested variations (...) - skip cleanly while tracking depth
    if (ch === '(') {
      variationDepth++;
      i++;
      continue;
    }
    if (ch === ')') {
      if (variationDepth > 0) variationDepth--;
      i++;
      continue;
    }

    // Brace comment {...}
    if (ch === '{') {
      const endIdx = body.indexOf('}', i + 1);
      const comment = endIdx === -1 ? body.slice(i + 1) : body.slice(i + 1, endIdx);
      i = endIdx === -1 ? body.length : endIdx + 1;

      if (variationDepth === 0 && moves.length > 0) {
        const last = moves[moves.length - 1];
        if (last) {
          last.comments.push(comment.trim());
          const clk = parseClockSeconds(comment);
          if (clk !== undefined) last.clockSeconds = clk;
          const ev = parseEvalCp(comment);
          if (ev !== undefined) last.evalCp = ev;
        }
      }
      continue;
    }

    if (variationDepth > 0) {
      i++;
      continue;
    }

    // Read token until whitespace or special delimiter
    const start = i;
    while (i < body.length && !/[\s{}()]/.test(body[i] ?? '')) {
      i++;
    }
    const token = body.slice(start, i);
    if (!token) continue;

    if (RESULT_TOKENS.has(token)) {
      result = token;
      continue;
    }

    // Move number prefix like "1." or "12..." or "12...Nf6"
    const numOnly = /^(\d+)\.+$/.exec(token);
    if (numOnly) {
      currentMoveNum = Number(numOnly[1]);
      continue;
    }

    let sanToken = token;
    const inlineNum = /^(\d+)\.+(.+)$/.exec(token);
    if (inlineNum) {
      currentMoveNum = Number(inlineNum[1]);
      sanToken = inlineNum[2] ?? '';
    }

    // NAG token like $1, $4
    if (/^\$\d+$/.test(sanToken)) {
      const last = moves[moves.length - 1];
      if (last) last.nags.push(sanToken);
      continue;
    }

    if (!sanToken) continue;

    // Extract trailing NAG glyphs if attached? Keep !/? for stripSanAnnotations, record if needed
    moves.push({
      moveNumber: currentMoveNum,
      san: sanToken,
      comments: [],
      nags: [],
    });
  }

  return { headers, moves, result };
}

export function formatPgnText(
  headers: Record<string, string>,
  sans: string[],
  result = '*',
  commentsByPly?: Record<number, string>
): string {
  const headerLines = Object.entries(headers).map(([k, v]) => {
    const escaped = v.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    return `[${k} "${escaped}"]`;
  });

  const parts: string[] = [];
  for (let i = 0; i < sans.length; i++) {
    const san = sans[i];
    if (!san) continue;
    if (i % 2 === 0) {
      parts.push(`${String(Math.floor(i / 2) + 1)}.`);
    }
    parts.push(san);
    const comment = commentsByPly?.[i + 1];
    if (comment) {
      parts.push(`{${comment}}`);
    }
  }
  parts.push(result);

  const movetext = parts.join(' ');
  return headerLines.length > 0 ? `${headerLines.join('\n')}\n\n${movetext}` : movetext;
}
