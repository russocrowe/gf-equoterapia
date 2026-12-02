import { createClient } from "@supabase/supabase-js";
import { deviceFromUserAgent, isBot } from "@/lib/analytics";

export const dynamic = "force-dynamic";

const done = () => new Response(null, { status: 204 });
const clean = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

// Recebe as visitas e os cliques do site e grava no banco. Não guarda o IP: só o país, o
// estado e a cidade que a Vercel informa, o tipo de aparelho e a página. Qualquer coisa
// estranha é ignorada em silêncio (nunca atrapalha o visitante).
export async function POST(request: Request) {
  try {
    const userAgent = request.headers.get("user-agent") ?? "";
    if (isBot(userAgent)) return done();

    // Só aceita pedidos que vêm do próprio site.
    const origin = request.headers.get("origin");
    const host = request.headers.get("host");
    if (origin) {
      try {
        if (new URL(origin).host !== host) return done();
      } catch {
        return done();
      }
    }

    if (Number(request.headers.get("content-length") ?? 0) > 2000) return done();
    const body = JSON.parse(await request.text()) as Record<string, unknown>;

    const kind = body.k === "click" ? "click" : body.k === "view" ? "view" : null;
    const path = clean(body.p, 200);
    if (!kind || !path.startsWith("/")) return done();

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
    if (!url || !key) return done();

    let city = request.headers.get("x-vercel-ip-city") ?? "";
    try {
      city = decodeURIComponent(city);
    } catch {
      // mantém como veio
    }

    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await supabase.rpc("registrar_evento", {
      p_kind: kind,
      p_path: path,
      p_target: clean(body.t, 80),
      p_referrer: clean(body.r, 120),
      p_country: clean(request.headers.get("x-vercel-ip-country"), 2),
      p_region: clean(request.headers.get("x-vercel-ip-country-region"), 10),
      p_city: clean(city, 80),
      p_device: deviceFromUserAgent(userAgent),
      p_new_session: body.n === true,
    });
  } catch {
    // ignora
  }
  return done();
}
