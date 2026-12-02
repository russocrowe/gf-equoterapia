// Agendamento de matérias. Tudo no horário de Brasília (o Brasil não tem mais horário de
// verão, então o fuso é sempre -03:00).

export const SCHEDULE_TZ = "America/Sao_Paulo";
const OFFSET = "-03:00";
const DEFAULT_HOUR = 9;

const pad = (n: number) => String(n).padStart(2, "0");

// Partes da data/hora de um instante, no horário de Brasília.
function brtParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SCHEDULE_TZ,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute") };
}

// "2026-12-10T09:00" (valor do campo datetime-local) a partir de um instante.
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const p = brtParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

// Instante (ISO) a partir do valor do campo datetime-local, lido como horário de Brasília.
export function fromLocalInput(value: string | null | undefined): string | null {
  const text = (value ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)) return null;
  const date = new Date(`${text}:00${OFFSET}`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

// "10/12 às 09:00" (e o ano, se não for este).
export function formatSchedule(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const p = brtParts(date);
  const nowYear = brtParts(new Date()).year;
  const day = `${pad(p.day)}/${pad(p.month)}${p.year !== nowYear ? `/${p.year}` : ""}`;
  return `${day} às ${pad(p.hour)}:${pad(p.minute)}`;
}

// Dia da semana + data, por extenso curto: "qui, 10/12 às 09:00".
export function formatScheduleLong(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const weekday = new Intl.DateTimeFormat("pt-BR", { timeZone: SCHEDULE_TZ, weekday: "short" })
    .format(date)
    .replace(".", "");
  return `${weekday}, ${formatSchedule(iso)}`;
}

// Soma dias a uma data de calendário (sem depender de fuso).
function addDays(year: number, month: number, day: number, days: number) {
  const d = new Date(Date.UTC(year, month - 1, day + days));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), weekday: d.getUTCDay() };
}

// Valor de datetime-local para "daqui a N dias às 09:00" em Brasília.
export function daysFromNowAtNine(days: number, now: Date = new Date()): string {
  const p = brtParts(now);
  const d = addDays(p.year, p.month, p.day, days);
  return `${d.year}-${pad(d.month)}-${pad(d.day)}T${pad(DEFAULT_HOUR)}:00`;
}

// Próxima segunda-feira às 09:00 (se hoje já é segunda, a da semana que vem).
export function nextMondayAtNine(now: Date = new Date()): string {
  const p = brtParts(now);
  const today = addDays(p.year, p.month, p.day, 0);
  const ahead = ((1 - today.weekday + 7) % 7) || 7;
  return daysFromNowAtNine(ahead, now);
}

// Sugestão de horário para a próxima da fila: um dia depois da última agendada, às 09:00
// (ou amanhã, se não há fila ou se a última já passou).
export function nextQueueSlot(scheduled: (string | null | undefined)[], now: Date = new Date()): string {
  const future = scheduled
    .filter((iso): iso is string => Boolean(iso))
    .map((iso) => new Date(iso))
    .filter((d) => !Number.isNaN(d.getTime()) && d.getTime() > now.getTime())
    .sort((a, b) => b.getTime() - a.getTime());
  if (future.length === 0) return daysFromNowAtNine(1, now);
  const p = brtParts(future[0]);
  const next = addDays(p.year, p.month, p.day, 1);
  return `${next.year}-${pad(next.month)}-${pad(next.day)}T${pad(DEFAULT_HOUR)}:00`;
}
