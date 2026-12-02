"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { clickLabel, TRACK_ENDPOINT, type TrackPayload } from "@/lib/analytics";

const SKIP_PATHS = ["/admin", "/perfil", "/entrar"];

// Evita contar duas vezes a mesma página aberta em sequência (ex.: o modo de desenvolvimento
// executa tudo duas vezes).
let lastView = { path: "", at: 0 };

// Não conta a equipe trabalhando no site, nem quem pediu para não ser rastreado.
function shouldSkip(): boolean {
  try {
    if (SKIP_PATHS.some((prefix) => location.pathname.startsWith(prefix))) return true;
    if (new URLSearchParams(location.search).has("editar")) return true;
    if (document.cookie.includes("-auth-token")) return true;
    if (navigator.doNotTrack === "1") return true;
  } catch {
    return true;
  }
  return false;
}

function send(payload: TrackPayload) {
  try {
    const body = JSON.stringify(payload);
    if (navigator.sendBeacon) {
      navigator.sendBeacon(TRACK_ENDPOINT, new Blob([body], { type: "application/json" }));
    } else {
      void fetch(TRACK_ENDPOINT, { method: "POST", body, keepalive: true });
    }
  } catch {
    // estatística nunca atrapalha o site
  }
}

// Conta visitas e cliques, sem cookies e sem identificar ninguém.
export default function Analytics() {
  const pathname = usePathname();

  useEffect(() => {
    if (shouldSkip()) return;

    // Primeira página da visita (a sessão acaba quando a aba fecha).
    let firstOfVisit = false;
    try {
      if (!sessionStorage.getItem("gf-visita")) {
        sessionStorage.setItem("gf-visita", "1");
        firstOfVisit = true;
      }
    } catch {
      // sem armazenamento: conta só como página vista
    }

    let origin = "";
    if (firstOfVisit) {
      try {
        const host = new URL(document.referrer).host.replace(/^www\./, "");
        if (host && host !== location.host.replace(/^www\./, "")) origin = host;
      } catch {
        // visita direta
      }
    }

    const now = Date.now();
    if (lastView.path === pathname && now - lastView.at < 2000) return;
    lastView = { path: pathname, at: now };
    send({ k: "view", p: pathname, r: origin || undefined, n: firstOfVisit });
  }, [pathname]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (shouldSkip()) return;
      const element = (event.target as Element | null)?.closest?.("a[href], [data-track]");
      if (!element) return;
      const href = element instanceof HTMLAnchorElement ? element.getAttribute("href") ?? "" : "";
      const label = clickLabel(href, element.getAttribute("data-track"), location.host);
      if (label) send({ k: "click", p: location.pathname, t: label });
    }
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  return null;
}
