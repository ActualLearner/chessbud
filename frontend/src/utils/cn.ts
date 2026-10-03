export type ClassValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | ClassValue[]
  | Record<string, boolean | null | undefined>;

const TAILWIND_CONFLICT_GROUPS: readonly RegExp[] = [
  /^p-\S+$/,
  /^px-\S+$/,
  /^py-\S+$/,
  /^pt-\S+$/,
  /^pr-\S+$/,
  /^pb-\S+$/,
  /^pl-\S+$/,
  /^m-\S+$/,
  /^mx-\S+$/,
  /^my-\S+$/,
  /^mt-\S+$/,
  /^mr-\S+$/,
  /^mb-\S+$/,
  /^ml-\S+$/,
  /^w-\S+$/,
  /^h-\S+$/,
  /^min-w-\S+$/,
  /^max-w-\S+$/,
  /^min-h-\S+$/,
  /^max-h-\S+$/,
  /^text-(xs|sm|base|lg|xl|\d+xl)$/,
  /^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)$/,
  /^rounded(?:-\S+)?$/,
  /^bg-(?:transparent|black|white|slate|gray|zinc|amber|emerald|rose|red|blue|purple|teal|yellow|orange|background)(?:-\S+)?$/,
  /^border-(?:transparent|black|white|slate|gray|zinc|amber|emerald|rose|red|blue|purple|teal|yellow|orange|border)(?:-\S+)?$/,
  /^text-(?:transparent|black|white|slate|gray|zinc|amber|emerald|rose|red|blue|purple|teal|yellow|orange)(?:-\S+)?$/,
];

function flattenClasses(input: ClassValue, out: string[]): void {
  if (!input && input !== 0) return;
  if (typeof input === 'string') {
    for (const part of input.trim().split(/\s+/)) {
      if (part) out.push(part);
    }
    return;
  }
  if (typeof input === 'number') {
    out.push(String(input));
    return;
  }
  if (Array.isArray(input)) {
    for (const item of input) {
      flattenClasses(item, out);
    }
    return;
  }
  if (typeof input === 'object') {
    for (const [cls, active] of Object.entries(input)) {
      if (active) {
        flattenClasses(cls, out);
      }
    }
  }
}

function getConflictKey(token: string): string {
  const colonIdx = token.lastIndexOf(':');
  const prefix = colonIdx >= 0 ? token.slice(0, colonIdx + 1) : '';
  const core = colonIdx >= 0 ? token.slice(colonIdx + 1) : token;

  for (let i = 0; i < TAILWIND_CONFLICT_GROUPS.length; i++) {
    const pattern = TAILWIND_CONFLICT_GROUPS[i];
    if (pattern?.test(core)) {
      return `${prefix}group:${String(i)}`;
    }
  }
  return token;
}

export function clsx(...inputs: ClassValue[]): string {
  const tokens: string[] = [];
  for (const item of inputs) {
    flattenClasses(item, tokens);
  }
  return tokens.join(' ');
}

export function cn(...inputs: ClassValue[]): string {
  const tokens: string[] = [];
  for (const item of inputs) {
    flattenClasses(item, tokens);
  }

  const ordered = new Map<string, string>();
  for (const token of tokens) {
    const key = getConflictKey(token);
    if (ordered.has(key)) {
      ordered.delete(key);
    }
    ordered.set(key, token);
  }

  return Array.from(ordered.values()).join(' ');
}
