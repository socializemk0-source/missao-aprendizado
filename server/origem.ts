// Origem do cadastro (v2.origem_cadastro, migração 0061): uma linha por
// conta, e a primeira vale. Conta sem linha veio direto ou não sabemos.

import type { OrigemCadastro } from '../shared/origem.js';
import { db } from './db.js';
import { origemCadastro } from './schema.js';

export interface OrigemStore {
  registrar(userId: string, origem: OrigemCadastro): Promise<void>;
}

export const postgresOrigens: OrigemStore = {
  async registrar(userId, o) {
    await db().insert(origemCadastro).values({
      userId,
      utmSource: o.utm_source, utmMedium: o.utm_medium, utmCampaign: o.utm_campaign, utmContent: o.utm_content, utmTerm: o.utm_term,
      clique: o.clique,
      primeiraVisitaEm: o.primeira_visita_em ? new Date(o.primeira_visita_em) : null,
    }).onConflictDoNothing();
  },
};

export function memoryOrigens(): OrigemStore & { linhas: Map<string, OrigemCadastro> } {
  const linhas = new Map<string, OrigemCadastro>();
  return {
    linhas,
    async registrar(userId, origem) {
      if (!linhas.has(userId)) linhas.set(userId, origem);
    },
  };
}
