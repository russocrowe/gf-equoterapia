"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import {
  campaignFromSearch,
  clickLabel,
  TRACK_ENDPOINT,
  type TrackPayload,
} from "@/lib/analytics";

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

// Conta visitas, cliques e o tempo em cada página, sem cookies e sem identificar ninguém.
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
    let campaign = "";
    if (firstOfVisit) {
      try {
        const host = new URL(document.referrer).host.replace(/^www\./, "");
        if (host && host !== location.host.replace(/^www\./, "")) origin = host;
      } catch {
        // visita direta
      }
      campaign = campaignFromSearch(location.search);
    }

    const now = Date.now();
    const duplicate = lastView.path === pathname && now - lastView.at < 2000;
    lastView = { path: pathname, at: now };
    if (!duplicate) {
      send({
        k: "view",
        p: pathname,
        r: origin || undefined,
        n: firstOfVisit,
        u: campaign || undefined,
      });
    }

    // Tempo na página: só conta o tempo com a aba à vista e envia uma vez, ao sair ou trocar de página.
    let visibleSince: number | null = document.visibilityState === "visible" ? performance.now() : null;
    let activeMs = 0;
    let sent = false;

    function pause() {
      if (visibleSince !== null) {
        activeMs += performance.now() - visibleSince;
        visibleSince = null;
      }
    }
    function report() {
      pause();
      const seconds = Math.round(activeMs / 1000);
      if (sent || seconds < 1) return;
      sent = true;
      send({ k: "time", p: pathname, s: Math.min(seconds, 1800) });
    }
    function onVisibility() {
      if (document.visibilityState === "hidden") report();
      else if (!sent) visibleSince = performance.now();
    }

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", report);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", report);
      report();
    };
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
