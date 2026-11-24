/** Short relative time such as "5 min ago" or "3 d ago". */
export function formatTimeAgo(iso: string, now: Date = new Date()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const diffMin = Math.max(0, Math.round((now.getTime() - then) / 60000));
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${String(diffMin)} min ago`;
  const hours = Math.round(diffMin / 60);
  if (hours < 24) return `${String(hours)} h ago`;
  return `${String(Math.round(hours / 24))} d ago`;
}
