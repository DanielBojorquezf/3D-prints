import { localDate } from "@/lib/reports/sales";

/** Lectura del reloj fuera del render para que los componentes sigan siendo puros. */
export function nowMs() {
  return Date.now();
}

export function daysAgoIso(days: number) {
  return new Date(nowMs() - days * 86_400_000).toISOString();
}

/** Fecha de hoy en la hora del centro de México (YYYY-MM-DD). */
export function todayInMexico() {
  return localDate(new Date(nowMs()).toISOString());
}
