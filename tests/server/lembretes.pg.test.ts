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

    expect(await Promise.all([1, 2, 3].map(() => store.reservar(a, hoje, 'sequencia', 'push')))).toEqual(expect.arrayContaining([true, false, false]));
    expect((await meus('noite')).map((x) => x.userId)).toEqual([d]);
    await store.liberar(a, hoje);
    expect(await store.reservar(a, hoje, 'sequencia', 'push')).toBe(true);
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
    expect(await store.doAluno(f)).toEqual({ horario: 'noite', endpoints: [ap('e6').endpoint], email: false });
  });

  it('e-mail: entra na lista sozinho ou junto do aparelho, com um horário só; cancela pelo link; conta o teto do dia', async () => {
    const [g, i] = [`${base}-g`, `${base}-i`];
    await store.ligarEmail(g, 'g@teste.dev', 'almoco');
    await store.salvar(i, ap('i'), 'noite');
    await store.ligarEmail(i, 'i@teste.dev', 'almoco');
    const lista = (await store.candidatos('almoco', hoje, base, 1000)).filter((c) => c.userId.startsWith(base));
    expect(lista.map((c) => [c.userId, c.aparelhos.length, c.email?.endereco, c.desde])).toEqual([[g, 0, 'g@teste.dev', hoje], [i, 1, 'i@teste.dev', hoje]]);
    await store.mudarHorario(i, 'manha');
    expect(await store.doAluno(i)).toEqual({ horario: 'manha', endpoints: [ap('i').endpoint], email: true });
    await store.ligarEmail(g, 'novo@teste.dev', 'almoco'); // de novo: atualiza o endereço, mantém o código do link
    const [de] = (await store.candidatos('almoco', hoje, base, 1000)).filter((c) => c.userId === g);
    expect(de!.email).toEqual({ endereco: 'novo@teste.dev', sair: lista[0]!.email!.sair });
    const antes = await store.emailsDoDia();
    await store.reservar(g, hoje, 'trilha', 'email');
    await store.reservar(i, hoje, 'trilha', 'push');
    expect(await store.emailsDoDia()).toBe(antes + 1);
    await store.sairPeloLink(de!.email!.sair);
    expect(await store.doAluno(g)).toBeNull();
    await store.desligarEmail(i);
    expect((await store.doAluno(i))!.email).toBe(false);
  });
});
