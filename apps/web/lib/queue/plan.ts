/** Agrupa la cola por juego de colores para reducir cambios de carrete en el AMS (§7.5). Pura. */
export type JobColor = { color_name: string; color_hex?: string; grams?: number };

export type QueueJob = {
  id: string;
  priority: number;
  createdAt: string;
  estimatedSeconds: number | null;
  colors: JobColor[];
};

export type ColorGroup<J extends QueueJob> = {
  key: string;
  colors: JobColor[];
  jobs: J[];
  seconds: number;
  missing: string[];
};

const norm = (name: string) => name.trim().toLowerCase();

/** Tiempo usado cuando el trabajo aún no tiene rebanado (1 h). */
export const DEFAULT_JOB_SECONDS = 3600;

export function parseJobColors(value: unknown): JobColor[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is JobColor => typeof item === "object" && item !== null && typeof (item as JobColor).color_name === "string")
    .filter((item) => item.color_name.trim() !== "");
}

export function colorKey(colors: JobColor[]) {
  return [...new Set(colors.map((color) => norm(color.color_name)))].sort().join(" + ");
}

export function missingColors(colors: JobColor[], loaded: string[]) {
  const have = new Set(loaded.map(norm));
  return [...new Set(colors.map((color) => color.color_name))].filter((name) => !have.has(norm(name)));
}

export function jobSeconds(job: Pick<QueueJob, "estimatedSeconds">) {
  return job.estimatedSeconds && job.estimatedSeconds > 0 ? job.estimatedSeconds : DEFAULT_JOB_SECONDS;
}

/**
 * Primero los grupos que ya se pueden imprimir con lo cargado, luego los que piden menos cambios.
 * Dentro de cada grupo manda la prioridad y después la antigüedad.
 */
export function groupQueue<J extends QueueJob>(jobs: J[], loaded: string[]): ColorGroup<J>[] {
  const groups = new Map<string, ColorGroup<J>>();
  for (const job of jobs) {
    const key = colorKey(job.colors);
    const group = groups.get(key) ?? { key, colors: [], jobs: [], seconds: 0, missing: [] };
    for (const color of job.colors) {
      if (!group.colors.some((item) => norm(item.color_name) === norm(color.color_name))) group.colors.push(color);
    }
    group.jobs.push(job);
    group.seconds += jobSeconds(job);
    groups.set(key, group);
  }
  const byPriority = (a: J, b: J) => b.priority - a.priority || a.createdAt.localeCompare(b.createdAt);
  return [...groups.values()]
    .map((group) => ({ ...group, jobs: [...group.jobs].sort(byPriority), missing: missingColors(group.colors, loaded) }))
    .sort((a, b) => {
      if (a.missing.length !== b.missing.length) return a.missing.length - b.missing.length;
      const topA = a.jobs[0];
      const topB = b.jobs[0];
      return topA && topB ? byPriority(topA, topB) : 0;
    });
}

export function formatHours(seconds: number) {
  const hours = seconds / 3600;
  if (hours < 1) return `${Math.max(1, Math.round(seconds / 60))} min`;
  return `${hours.toFixed(hours < 10 ? 1 : 0)} h`;
}
