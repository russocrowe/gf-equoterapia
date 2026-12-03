// Estatísticas do site feitas em casa: sem cookies, sem guardar o IP e sem identificar
// ninguém. Aqui ficam as peças que servem ao navegador, ao servidor e ao painel.

export const TRACK_ENDPOINT = "/api/e";

export type TrackKind = "view" | "click" | "time";

export type TrackPayload = {
  k: TrackKind;
  // Caminho da página (sem endereço do site e sem parâmetros).
  p: string;
  // Rótulo do clique (ex.: "whatsapp").
  t?: string;
  // Origem da visita (domínio de quem mandou o visitante).
  r?: string;
  // Primeira página da visita.
  n?: boolean;
  // Campanha do link (utm), só na primeira página da visita.
  u?: string;
  // Segundos que a pessoa ficou na página (só no tipo "time").
  s?: number;
};

const BOT =
  /bot|crawl|spider|slurp|facebookexternalhit|facebot|preview|lighthouse|headless|pingdom|uptime|monitor|curl|wget|python-requests|go-http|axios|node-fetch|okhttp|java\//i;

export function isBot(userAgent: string): boolean {
  return !userAgent || BOT.test(userAgent);
}

export type Device = "mobile" | "tablet" | "desktop";

export function deviceFromUserAgent(userAgent: string): Device {
  if (/ipad|tablet|playbook|silk/i.test(userAgent)) return "tablet";
  if (/android/i.test(userAgent) && !/mobile/i.test(userAgent)) return "tablet";
  if (/mobi|iphone|ipod|android/i.test(userAgent)) return "mobile";
  return "desktop";
}

// Navegador (os de dentro de aplicativos contam à parte: o Instagram é onde muita gente chega).
export function browserFromUserAgent(userAgent: string): string {
  if (/instagram/i.test(userAgent)) return "Instagram (dentro do app)";
  if (/fban|fbav|fb_iab/i.test(userAgent)) return "Facebook (dentro do app)";
  if (/edg(e|a|ios)?\//i.test(userAgent)) return "Edge";
  if (/opr\/|opera/i.test(userAgent)) return "Opera";
  if (/samsungbrowser/i.test(userAgent)) return "Samsung Internet";
  if (/firefox|fxios/i.test(userAgent)) return "Firefox";
  if (/chrome|crios/i.test(userAgent)) return "Chrome";
  if (/safari/i.test(userAgent)) return "Safari";
  return "Outro";
}

export function osFromUserAgent(userAgent: string): string {
  if (/windows/i.test(userAgent)) return "Windows";
  if (/iphone|ipad|ipod/i.test(userAgent)) return "iOS";
  if (/android/i.test(userAgent)) return "Android";
  if (/mac os x|macintosh/i.test(userAgent)) return "macOS";
  if (/cros/i.test(userAgent)) return "ChromeOS";
  if (/linux/i.test(userAgent)) return "Linux";
  return "Outro";
}

// "origem / meio / campanha" a partir dos parâmetros utm do endereço (ou "").
export function campaignFromSearch(search: string): string {
  const params = new URLSearchParams(search);
  const parts = ["utm_source", "utm_medium", "utm_campaign"]
    .map((name) => (params.get(name) ?? "").trim().toLowerCase())
    .filter(Boolean);
  return parts.join(" / ").slice(0, 120);
}

// Rótulo de um clique, ou "" quando o clique não deve ser contado.
// Links internos só contam se tiverem data-track; os de fora e os de contato contam sempre.
export function clickLabel(href: string, track: string | null, ownHost: string): string {
  if (track) return track.slice(0, 80);
  const value = href.trim();
  if (/^mailto:/i.test(value)) return "e-mail";
  if (/^tel:/i.test(value)) return "telefone";
  if (/^whatsapp:/i.test(value)) return "whatsapp";
  try {
    const url = new URL(value, `https://${ownHost}`);
    const host = url.host.replace(/^www\./, "");
    if (host === "wa.me" || host === "api.whatsapp.com") return "whatsapp";
    if (host === "instagram.com" || host.endsWith(".instagram.com")) return "instagram";
    if (url.host === ownHost) return "";
    return `site: ${host}`;
  } catch {
    return "";
  }
}

// ---------------------------------------------------------------------------
// Nomes e contas para o painel
// ---------------------------------------------------------------------------

const BR_STATES: Record<string, string> = {
  AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará",
  DF: "Distrito Federal", ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão",
  MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais", PA: "Pará",
  PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro",
  RN: "Rio Grande do Norte", RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima",
  SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins",
};

const BR_MACRO: Record<string, string> = {
  AC: "Norte", AP: "Norte", AM: "Norte", PA: "Norte", RO: "Norte", RR: "Norte", TO: "Norte",
  AL: "Nordeste", BA: "Nordeste", CE: "Nordeste", MA: "Nordeste", PB: "Nordeste",
  PE: "Nordeste", PI: "Nordeste", RN: "Nordeste", SE: "Nordeste",
  DF: "Centro-Oeste", GO: "Centro-Oeste", MT: "Centro-Oeste", MS: "Centro-Oeste",
  ES: "Sudeste", MG: "Sudeste", RJ: "Sudeste", SP: "Sudeste",
  PR: "Sul", RS: "Sul", SC: "Sul",
};

export function stateName(code: string): string {
  return BR_STATES[code.toUpperCase()] ?? code;
}

// Soma os estados por região do Brasil (Sudeste, Sul, ...).
export function macroRegions(states: { nome: string; total: number }[]): { nome: string; total: number }[] {
  const sums = new Map<string, number>();
  for (const state of states) {
    const region = BR_MACRO[state.nome.toUpperCase()];
    if (region) sums.set(region, (sums.get(region) ?? 0) + state.total);
  }
  return [...sums.entries()].map(([nome, total]) => ({ nome, total })).sort((a, b) => b.total - a.total);
}

export function countryName(code: string): string {
  if (!code || code === "?") return "Não identificado";
  try {
    return new Intl.DisplayNames(["pt-BR"], { type: "region" }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

export function deviceName(device: string): string {
  if (device === "mobile") return "Celular";
  if (device === "desktop") return "Computador";
  if (device === "tablet") return "Tablet";
  return "Não identificado";
}

export function originName(origin: string): string {
  return origin === "direto" ? "Direto (digitou o endereço ou veio de um app)" : origin;
}

export function unknownName(name: string): string {
  return name === "?" ? "Não identificado" : name;
}

export const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

// "1 min 20 s", "45 s"
export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || seconds < 1) return "—";
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest ? `${minutes} min ${rest} s` : `${minutes} min`;
}

// "há 3 min", "há 2 h"
export function timeAgo(iso: string, now: number = Date.now()): string {
  const diff = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (diff < 60) return "agora há pouco";
  if (diff < 3600) return `há ${Math.round(diff / 60)} min`;
  if (diff < 86400) return `há ${Math.round(diff / 3600)} h`;
  return `há ${Math.round(diff / 86400)} d`;
}

// Variação em relação ao período anterior: { text: "+12%", tone: "up" | "down" | "flat" | "none" }
export function delta(current: number, previous: number): { text: string; tone: "up" | "down" | "flat" | "none" } {
  if (previous <= 0) return current > 0 ? { text: "novo", tone: "up" } : { text: "sem dados antes", tone: "none" };
  const change = Math.round(((current - previous) / previous) * 100);
  if (change === 0) return { text: "igual", tone: "flat" };
  return { text: `${change > 0 ? "+" : ""}${change}%`, tone: change > 0 ? "up" : "down" };
}
