"use client";

import { useState } from "react";

const pages = [
  { value: "/", label: "Página inicial" },
  { value: "/sobre", label: "Sobre nós" },
  { value: "/equoterapia", label: "Equoterapia (blog)" },
];

const slug = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

// Monta um link com utm para saber, no painel, de qual divulgação cada visita veio.
export default function LinkBuilder({ siteUrl }: { siteUrl: string }) {
  const [page, setPage] = useState("/");
  const [source, setSource] = useState("instagram");
  const [medium, setMedium] = useState("bio");
  const [campaign, setCampaign] = useState("");
  const [copied, setCopied] = useState(false);

  const params = new URLSearchParams();
  if (slug(source)) params.set("utm_source", slug(source));
  if (slug(medium)) params.set("utm_medium", slug(medium));
  if (slug(campaign)) params.set("utm_campaign", slug(campaign));
  const query = params.toString();
  const link = `${siteUrl.replace(/\/$/, "")}${page}${query ? `?${query}` : ""}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // se o navegador não deixar copiar, a pessoa seleciona o texto
    }
  }

  const field = "flex flex-col gap-1.5 text-sm font-semibold text-ink";

  return (
    <section className="card flex flex-col gap-4 p-5 md:p-6">
      <div>
        <h3 className="font-display text-[1.05rem] font-semibold text-ink">Criar link rastreável</h3>
        <p className="mt-0.5 max-w-2xl text-[12.5px] text-muted">
          Use este link na bio do Instagram, em uma postagem, no WhatsApp ou em um e-mail. As
          visitas que chegarem por ele aparecem acima, em <b>Campanhas</b>, com o nome que você
          escolher.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-4">
        <label className={field}>
          Página
          <select value={page} onChange={(e) => setPage(e.target.value)} className="field">
            {pages.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <label className={field}>
          Onde vai divulgar
          <input
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="instagram, whatsapp, e-mail"
            className="field font-normal"
          />
        </label>
        <label className={field}>
          Como (meio)
          <input
            value={medium}
            onChange={(e) => setMedium(e.target.value)}
            placeholder="bio, story, post, mensagem"
            className="field font-normal"
          />
        </label>
        <label className={field}>
          Nome da campanha
          <input
            value={campaign}
            onChange={(e) => setCampaign(e.target.value)}
            placeholder="ex.: dia-das-maes"
            className="field font-normal"
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <code className="min-w-0 flex-1 break-all rounded-xl bg-sage-soft px-4 py-3 text-[13px] text-ink">
          {link}
        </code>
        <button type="button" onClick={() => void copy()} className="btn btn-primary !px-5 !py-2.5 text-[13px]">
          {copied ? "Copiado!" : "Copiar link"}
        </button>
      </div>
    </section>
  );
}
