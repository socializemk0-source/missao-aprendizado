// Origem do cadastro no Postgres de verdade (PG_TEST=1).
import { describe, expect, it } from 'vitest';
import { limparOrigemCadastro } from '../../shared/origem.js';

describe.runIf(process.env.PG_TEST === '1')('origem do cadastro no Postgres', async () => {
  const { eq } = await import('drizzle-orm');
  const { db } = await import('../../server/db.js');
  const { origemCadastro } = await import('../../server/schema.js');
  const { postgresOrigens } = await import('../../server/origem.js');

  it('grava uma vez por conta; a primeira origem não é trocada', async () => {
    const id = `pg-origem-${Date.now()}`;
    const visita = new Date(Date.now() - 3_600_000).toISOString();
    await postgresOrigens.registrar(id, limparOrigemCadastro({ utm_source: 'ig', utm_content: 'link_in_bio', clique: 'meta', primeira_visita_em: visita })!);
    await postgresOrigens.registrar(id, limparOrigemCadastro({ utm_source: 'outra' })!);
    const linhas = await db().select().from(origemCadastro).where(eq(origemCadastro.userId, id));
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({ utmSource: 'ig', utmMedium: null, utmContent: 'link_in_bio', clique: 'meta' });
    expect(linhas[0]!.primeiraVisitaEm?.toISOString()).toBe(visita);
  });
});
