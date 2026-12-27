// Liga a conta nova à origem dela (link da bio, post, anúncio), no nosso banco.
//   E-mail: vai junto com o formulário de /cadastro, porque o link de
//   confirmação pode abrir em outro navegador, que não sabe a origem.
//   Google: a conta nasce na volta do Google; o app manda aqui, uma vez.

import type { Clique, OrigemCadastro } from '../../shared/origem';
import { CAMPOS_UTM } from '../../shared/origem';
import { api } from './api';
import { origemSalva } from './atribuicao';
import { contaNovaSocial, type UsuarioDaSessao } from './cadastro-social';
import { consentimentoEfetivo } from './consentimento';

export function origemParaCadastro(): Partial<OrigemCadastro> | undefined {
  if (consentimentoEfetivo() !== 'aceito') return undefined;
  const salva = origemSalva();
  if (!salva) return undefined;
  const origem: Partial<OrigemCadastro> = { primeira_visita_em: salva.primeira_visita_em };
  for (const campo of CAMPOS_UTM) if (salva[campo]) origem[campo] = salva[campo];
  // Só a rede do clique sai do aparelho, nunca o id dele.
  const clique: Clique | null = salva.fbclid ? 'meta' : salva.gclid ? 'google' : salva.ttclid ? 'tiktok' : null;
  if (clique) origem.clique = clique;
  return origem;
}

const chave = (id: string) => `aprova-tico:origem-enviada:${id}`;
const enviando = new Set<string>();

/** Nunca lança: medir a origem não pode atrapalhar quem acabou de entrar. */
export async function enviarOrigemSocial(user: UsuarioDaSessao, agora = Date.now()): Promise<void> {
  if (!contaNovaSocial(user, agora) || enviando.has(user.id)) return;
  const origem = origemParaCadastro();
  if (!origem) return;
  try { if (localStorage.getItem(chave(user.id))) return; } catch { /* sem armazenamento: o servidor ignora repetição */ }
  enviando.add(user.id);
  try {
    await api('/api/me', { method: 'POST', body: JSON.stringify({ origem }) });
    try { localStorage.setItem(chave(user.id), '1'); } catch { /* idem */ }
  } catch {
    // Tenta de novo na próxima vez que o app abrir, enquanto a conta é nova.
  } finally {
    enviando.delete(user.id);
  }
}

export function limparEnvioParaTestes(): void {
  enviando.clear();
}
