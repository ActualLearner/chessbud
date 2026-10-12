export function formatEvalLabel(centipawns: number | null, mate: number | null): string {
  if (mate !== null) {
    if (mate === 0) return "Mate";
    return mate > 0 ? `+M${String(mate)}` : `-M${String(Math.abs(mate))}`;
  }
  if (centipawns === null) return "0.0";
  const roundedTenths = Math.round(centipawns / 10) / 10;
  if (Math.abs(roundedTenths) < 0.05) return "0.0";
  return roundedTenths > 0 ? `+${roundedTenths.toFixed(1)}` : roundedTenths.toFixed(1);
}

export function computeWhiteFillPercent(centipawns: number | null, mate: number | null): number {
  if (mate !== null) {
    return mate > 0 ? 98 : 2;
  }
  if (centipawns === null) return 50;
  // Smooth saturating sigmoid across +-600 centipawns
  const advantage = 50 + 45 * Math.tanh(centipawns / 400);
  return Math.max(4, Math.min(96, Math.round(advantage)));
}
