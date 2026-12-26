// Casa do Tico (shared/casa.ts). O que está liberado sai das conquistas,
// calculadas no servidor; a tela só escolhe o lugar, e o lugar é conferido aqui.
//
// Na coluna `itens`: itemId → posição ('c:0:12:0', 'd:4:6'), 'caixa' (o aluno
// guardou) e '_piso' / '_parede' (visual em uso). Item liberado que o aluno
// nunca mexeu aparece no lugar padrão, se estiver vago. Posição do formato
// antigo ('chao-2') não vale mais: o item volta para o lugar padrão.

import {
  ITENS_CASA, VISUAIS, VISUAL_INICIAL, arrumar, itemCasa, lerPos, porQueNaoCabe,
  type Arrumacao, type Casa, type ComoLiberar, type VisualTipo,
} from '../shared/casa.js';
import { conquistaDoPremio } from '../shared/conquistas.js';
import { getAchievements } from './conquistas.js';
import { GameError, type GameStore } from './game.js';

const CAIXA = 'caixa';

async function montar(store: GameStore, userId: string, now: Date): Promise<{ casa: Casa; arrumacao: Arrumacao; salva: Record<string, string> }> {
  const conquistas = new Map((await getAchievements(store, userId, now)).map((c) => [c.id, c]));
  const salva = (await store.withUser(userId, (tx) => tx.casa())) ?? {};
  const situacao = (premio: string): { liberado: boolean; comoLiberar: ComoLiberar | null } => {
    const c = conquistas.get(conquistaDoPremio(premio)?.id ?? '');
    if (!c) return { liberado: false, comoLiberar: null };
    return { liberado: c.conquistada, comoLiberar: c.id === 'casa-nova' ? null : { titulo: c.titulo, descricao: c.descricao, atual: c.atual, meta: c.meta } };
  };

  const liberados = ITENS_CASA.filter((i) => situacao(i.id).liberado);
  const arrumacao: Arrumacao = {};
  const tentar = (id: string, texto: string | null | undefined) => {
    const pos = texto ? lerPos(texto) : null;
    if (pos && porQueNaoCabe(id, pos, arrumacao) === null) arrumacao[id] = texto!;
  };
  // Primeiro o que o aluno escolheu; depois, o que ainda está no lugar padrão.
  const mexeu = (id: string) => salva[id] === CAIXA || (salva[id] !== undefined && lerPos(salva[id]) !== null);
  for (const i of liberados) if (mexeu(i.id)) tentar(i.id, salva[i.id]);
  for (const i of liberados) if (!mexeu(i.id)) tentar(i.id, i.padrao);

  const emUso = (tipo: VisualTipo) => {
    const id = salva[`_${tipo}`];
    return id && VISUAIS.some((x) => x.id === id && x.tipo === tipo) && situacao(id).liberado ? id : VISUAL_INICIAL[tipo];
  };
  const usando = [emUso('piso'), emUso('parede')];
  return {
    arrumacao,
    salva,
    casa: {
      itens: ITENS_CASA.map((i) => ({ id: i.id, ...situacao(i.id), lugarAtual: arrumacao[i.id] ?? null })),
      visuais: VISUAIS.map((x) => ({ id: x.id, ...situacao(x.id), emUso: usando.includes(x.id) })),
    },
  };
}

export async function getCasa(store: GameStore, userId: string, now = new Date()): Promise<Casa> {
  return (await montar(store, userId, now)).casa;
}

const comoFaz = (c: ComoLiberar | null) => c?.descricao ?? 'continue estudando.';

/** Põe um item liberado num lugar que cabe (null = guarda na caixa). */
export async function colocarNaCasa(store: GameStore, userId: string, itemId: string, lugar: string | null, now = new Date()): Promise<Casa> {
  const { casa, arrumacao, salva } = await montar(store, userId, now);
  const item = casa.itens.find((i) => i.id === itemId);
  if (!item || !itemCasa(itemId)) throw new GameError('ACAO_INVALIDA', 400, 'Item inválido.');
  if (!item.liberado) throw new GameError('ITEM_BLOQUEADO', 409, `Este item ainda está bloqueado. Para liberar: ${comoFaz(item.comoLiberar)}`);
  const pos = lugar === null ? null : lerPos(lugar);
  if (lugar !== null && !pos) throw new GameError('LUGAR_INVALIDO', 400, 'Lugar inválido.');
  const motivo = pos && porQueNaoCabe(itemId, pos, arrumacao);
  if (motivo) throw new GameError('LUGAR_INVALIDO', 400, motivo);
  const nova = arrumar(arrumacao, itemId, pos);
  const guardados = casa.itens.filter((i) => i.liberado && !nova[i.id] && (i.id === itemId || arrumacao[i.id] || salva[i.id] === CAIXA));
  const visuais = Object.fromEntries(Object.entries(salva).filter(([k]) => k.startsWith('_')));
  await store.withUser(userId, (tx) => tx.saveCasa({ ...visuais, ...nova, ...Object.fromEntries(guardados.map((i) => [i.id, CAIXA])) }));
  return getCasa(store, userId, now);
}

/** Troca o piso ou a parede. */
export async function trocarVisual(store: GameStore, userId: string, visualId: string, now = new Date()): Promise<Casa> {
  const { casa, salva } = await montar(store, userId, now);
  const visual = VISUAIS.find((x) => x.id === visualId);
  const atual = casa.visuais.find((x) => x.id === visualId);
  if (!visual || !atual) throw new GameError('ACAO_INVALIDA', 400, 'Visual inválido.');
  if (!atual.liberado) throw new GameError('ITEM_BLOQUEADO', 409, `Este visual ainda está bloqueado. Para liberar: ${comoFaz(atual.comoLiberar)}`);
  await store.withUser(userId, (tx) => tx.saveCasa({ ...salva, [`_${visual.tipo}`]: visualId }));
  return getCasa(store, userId, now);
}
