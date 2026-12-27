// De onde o aluno veio quando criou a conta (link da bio, post, anúncio).
// O navegador manda; o servidor confere e reduz aqui antes de gravar.
// Do clique no anúncio guardamos só a rede ('meta', 'google', 'tiktok'),
// nunca o id do clique, que identificaria a pessoa.

export const CAMPOS_UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;
export const CLIQUES = ['meta', 'google', 'tiktok'] as const;
export const ORIGEM_MAX = 120;

type Utm = (typeof CAMPOS_UTM)[number];
export type Clique = (typeof CLIQUES)[number];
export type OrigemCadastro = Record<Utm, string | null> & { clique: Clique | null; primeira_visita_em: string | null };

const VISITA_MAX_MS = 31 * 86_400_000; // o navegador guarda por 30 dias
const FOLGA_RELOGIO_MS = 10 * 60_000;

function texto(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  return v.replace(/[<>\p{Cc}]/gu, '').trim().slice(0, ORIGEM_MAX) || null;
}

function visita(v: unknown, agora: Date): string | null {
  const ms = typeof v === 'string' ? Date.parse(v) : NaN;
  const idade = agora.getTime() - ms;
  return idade >= -FOLGA_RELOGIO_MS && idade <= VISITA_MAX_MS ? new Date(ms).toISOString() : null;
}

/** Só os campos conhecidos, limpos. Sem nenhuma informação de origem → null. */
export function limparOrigemCadastro(bruto: unknown, agora = new Date()): OrigemCadastro | null {
  if (!bruto || typeof bruto !== 'object') return null;
  const o = bruto as Record<string, unknown>;
  const utms = Object.fromEntries(CAMPOS_UTM.map((c) => [c, texto(o[c])])) as Record<Utm, string | null>;
  const clique = CLIQUES.find((c) => c === o.clique) ?? null;
  if (!clique && CAMPOS_UTM.every((c) => !utms[c])) return null;
  return { ...utms, clique, primeira_visita_em: visita(o.primeira_visita_em, agora) };
}
