// Lembretes no Postgres de verdade (PG_TEST=1): quem entra na lista do
// horário, trava de um por dia e limite de aparelhos.
import { beforeAll, describe, expect, it } from 'vitest';
import { CAPITULOS_GRATIS, FASES, QUESTOES, faseDaQuestao } from '../../content/trilha.js';

const run = process.env.PG_TEST === '1';

describe.runIf(run)('lembretes no Postgres', async () => {
  const { sql } = await import('drizzle-orm');
  const { db } = await import('../../server/db.js');
  const { postgresLembretes: store } = await import('../../server/lembretes-pg.js');
  const { studyDay } = await import('../../server/game.js');
  const { addDays } = await import('../../server/revisao.js');

  const base = `pg-lembrete-${Date.now()}`;
  const ap = (n: string) => ({ endpoint: `https://fcm.googleapis.com/${base}-${n}`, p256dh: 'p', auth: 'a' });
  let hoje = '';
  beforeAll(async () => { hoje = studyDay(await store.now()); });
  const estudou = (u: string, dia: string, streak: number) => db().execute(sql`
    insert into v2.user_stats (user_id, xp, hearts, hearts_updated_at, streak, best_streak, last_study_day) values (${u}, 0, 5, now(), ${streak}, ${streak}, ${dia}::date)`);
  const meus = async (h: 'manha' | 'noite') => (await store.candidatos(h, hoje, base, 1000)).filter((c) => c.userId.startsWith(base));

  it('candidatos: horário certo, sem quem já estudou ou já foi lembrado; sequência e revisões do banco', async () => {
    const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((x) => `${base}-${x}`) as [string, string, string, string];
    await store.salvar(a, ap('a1'), 'noite');
    await store.salvar(a, ap('a2'), 'noite');
    await store.salvar(b, ap('b'), 'noite');
    await store.salvar(c, ap('c'), 'manha');
    await store.salvar(d, ap('d'), 'noite');
    await estudou(a, addDays(hoje, -1), 6);
    await estudou(b, hoje, 3);
    const gratis = QUESTOES.find((q) => faseDaQuestao(q.id)!.capituloIndex < CAPITULOS_GRATIS)!.id;
    const pro = FASES.find((f) => f.capituloIndex >= CAPITULOS_GRATIS)!.questoes[0]!;
    for (const [q, dia] of [[gratis, hoje], [pro, hoje], ['port-crase-001', addDays(hoje, 3)]] as const) {
      await db().execute(sql`insert into v2.question_state (user_id, question_id, ever_correct, last_correct, times_wrong, review_due) values (${a}, ${q}, false, false, 1, ${dia}::date)`);
    }
    const noite = await meus('noite');
    expect(noite.map((x) => x.userId)).toEqual([a, d]);
    expect(noite[0]).toMatchObject({ sequencia: 6, ultimoDia: addDays(hoje, -1), desde: hoje, revisar: 1 }); // a do PRO não conta no grátis
    expect(noite[0]!.aparelhos.map((x) => x.endpoint).sort()).toEqual([ap('a1').endpoint, ap('a2').endpoint]);
    expect(noite[1]).toMatchObject({ sequencia: 0, ultimoDia: null, revisar: 0 });
    expect((await meus('manha')).map((x) => x.userId)).toEqual([c]);

    expect(await Promise.all([1, 2, 3].map(() => store.reservar(a, hoje, 'sequencia')))).toEqual(expect.arrayContaining([true, false, false]));
    expect((await meus('noite')).map((x) => x.userId)).toEqual([d]);
    await store.liberar(a, hoje);
    expect(await store.reservar(a, hoje, 'sequencia')).toBe(true);
  });

  it('horário vale para todos os aparelhos; no máximo 5; aparelho muda de conta; remover é só do dono', async () => {
    const [e, f] = [`${base}-e`, `${base}-f`];
    for (let i = 0; i < 7; i++) expect(await store.salvar(e, ap(`e${i}`), 'noite')).toBe(true);
    expect((await store.doAluno(e))!.endpoints).toEqual([2, 3, 4, 5, 6].map((i) => ap(`e${i}`).endpoint));
    expect(await store.salvar(e, ap('e6'), 'manha')).toBe(false);
    expect((await store.doAluno(e))!.horario).toBe('manha');
    await store.remover(f, ap('e6').endpoint);
    expect((await store.doAluno(e))!.endpoints).toHaveLength(5);
    expect(await store.salvar(f, ap('e6'), 'noite')).toBe(true);
    expect((await store.doAluno(e))!.endpoints).toHaveLength(4);
    expect(await store.doAluno(f)).toEqual({ horario: 'noite', endpoints: [ap('e6').endpoint] });
  });
});
