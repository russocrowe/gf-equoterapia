// Estatísticas do site feitas em casa: sem cookies, sem guardar o IP e sem identificar
// ninguém. Aqui ficam as peças que servem ao navegador, ao servidor e ao painel.

export const TRACK_ENDPOINT = "/api/e";

export type TrackKind = "view" | "click";

export type TrackPayload = {
  k: TrackKind;
  // Caminho da página (sem endereço do site nem parâmetros).
  p: string;
  // Rótulo do clique (ex.: "whatsapp").
  t?: string;
  // Origem da visita (domínio de quem mandou o visitante).
  r?: string;
  // Primeira página da visita.
  n?: boolean;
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
// Nomes para o painel
// ---------------------------------------------------------------------------

const BR_STATES: Record<string, string> = {
  AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará",
  DF: "Distrito Federal", ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão",
  MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais", PA: "Pará",
  PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro",
  RN: "Rio Grande do Norte", RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima",
  SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins",
};

export function stateName(code: string): string {
  return BR_STATES[code.toUpperCase()] ?? code;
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
