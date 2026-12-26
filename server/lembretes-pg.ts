// Lembretes no Postgres (migrações 0059 e 0060): v2.push_inscricoes (um
// aparelho por linha), v2.lembretes_email (quem pediu por e-mail) e v2.lembretes_enviados (um por aluno por dia; serve de trava contra
// repetição e de medida, docs/lembretes.md).
// Conexão privilegiada (server/db.ts): toda rota do aluno filtra pelo userId do token.

import { sql, type SQL } from 'drizzle-orm';
import { reviewAllowed } from './game.js';
import { db } from './db.js';
import { MAX_APARELHOS, type Inscricao, type LembretesStore } from './lembretes.js';
import type { HorarioId } from '../shared/lembretes.js';

type Executor = Pick<ReturnType<typeof db>, 'execute'>;
const linhas = async <T>(q: SQL, em: Executor = db()) => (await em.execute(q) as unknown as { rows: T[] }).rows;

const travar = (tx: Executor, userId: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`lembretes:${userId}`}, 0))`);

// Um horário por aluno: o mesmo nos aparelhos e no e-mail.
async function porHorario(tx: Executor, userId: string, horario: HorarioId) {
  await tx.execute(sql`update v2.push_inscricoes set horario = ${horario} where user_id = ${userId}`);
  await tx.execute(sql`update v2.lembretes_email set horario = ${horario} where user_id = ${userId}`);
}

export const postgresLembretes: LembretesStore = {
  async now() {
    const [r] = await linhas<{ agora: string | Date }>(sql`select now() as agora`);
    return new Date(r!.agora);
  },

  async doAluno(userId) {
    const [r] = await linhas<{ endpoints: string[]; h_push: HorarioId | null; h_email: HorarioId | null }>(sql`
      select array(select endpoint from v2.push_inscricoes where user_id = ${userId} order by criada_em) as endpoints,
        (select horario from v2.push_inscricoes where user_id = ${userId} limit 1) as h_push,
        (select horario from v2.lembretes_email where user_id = ${userId}) as h_email`);
    const horario = r!.h_push ?? r!.h_email;
    return horario ? { horario, endpoints: r!.endpoints, email: r!.h_email !== null } : null;
  },

  async salvar(userId, i, horario) {
    return db().transaction(async (tx) => {
      // Trava por aluno: dois aparelhos ligando juntos não furam o limite.
      await travar(tx, userId);
      const [antes] = await linhas<{ user_id: string }>(sql`select user_id from v2.push_inscricoes where endpoint = ${i.endpoint} for update`, tx);
      const nova = antes?.user_id !== userId;
      // Mesmo aparelho com outra conta: os avisos passam para a conta nova.
      await tx.execute(sql`
        insert into v2.push_inscricoes (endpoint, user_id, p256dh, auth, horario) values (${i.endpoint}, ${userId}, ${i.p256dh}, ${i.auth}, ${horario})
        on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth,
          criada_em = case when v2.push_inscricoes.user_id = excluded.user_id then v2.push_inscricoes.criada_em else now() end,
          user_id = excluded.user_id`);
      await porHorario(tx, userId, horario);
      await tx.execute(sql`
        delete from v2.push_inscricoes where user_id = ${userId} and endpoint not in (
          select endpoint from v2.push_inscricoes where user_id = ${userId} order by criada_em desc limit ${MAX_APARELHOS})`);
      return nova;
    });
  },

  async mudarHorario(userId, horario) {
    await db().transaction(async (tx) => {
      await travar(tx, userId);
      await porHorario(tx, userId, horario);
    });
  },

  async ligarEmail(userId, endereco, horario) {
    await db().transaction(async (tx) => {
      await travar(tx, userId);
      await tx.execute(sql`
        insert into v2.lembretes_email (user_id, email, horario) values (${userId}, ${endereco}, ${horario})
        on conflict (user_id) do update set email = excluded.email`);
      await porHorario(tx, userId, horario);
    });
  },

  async desligarEmail(userId) {
    await db().execute(sql`delete from v2.lembretes_email where user_id = ${userId}`);
  },

  // Sem login: o código sorteado do link é a própria autorização.
  async sairPeloLink(sair) {
    await db().execute(sql`delete from v2.lembretes_email where sair = ${sair}::uuid`);
  },

  async emailsDoDia() {
    const [r] = await linhas<{ n: number }>(sql`
      select count(*)::int as n from v2.lembretes_enviados
      where canal = 'email' and enviado_em >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'`);
    return r!.n;
  },

  async remover(userId, endpoint) {
    await db().execute(sql`delete from v2.push_inscricoes where user_id = ${userId} and endpoint = ${endpoint}`);
  },

  async candidatos(horario, hoje, depoisDe, limite) {
    const rows = await linhas<{
      user_id: string; desde: string; aparelhos: Inscricao[]; email: string | null; sair: string | null; streak: number | null; ultimo: string | null; pro: boolean | null; revisar: string[];
    }>(sql`
      select i.user_id, i.desde, i.aparelhos, i.email, i.sair, s.streak, s.last_study_day::text as ultimo, p.pro_until > now() as pro,
        array(select q.question_id from v2.question_state q where q.user_id = i.user_id and q.review_due <= ${hoje}::date) as revisar
      from (
        select user_id, least(p.desde, (e.criado_em at time zone 'America/Sao_Paulo')::date)::text as desde,
          coalesce(p.aparelhos, '[]'::json) as aparelhos, e.email, e.sair::text as sair
        from (
          select user_id, min(criada_em at time zone 'America/Sao_Paulo')::date as desde,
            json_agg(json_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth)) as aparelhos
          from v2.push_inscricoes where horario = ${horario} and user_id > ${depoisDe} group by user_id
        ) p
        full join (select * from v2.lembretes_email where horario = ${horario} and user_id > ${depoisDe}) e using (user_id)
      ) i
      left join v2.user_stats s on s.user_id = i.user_id
      left join v2.profiles p on p.user_id = i.user_id
      where (s.last_study_day is null or s.last_study_day < ${hoje}::date)
        and not exists (select 1 from v2.lembretes_enviados e where e.user_id = i.user_id and e.dia = ${hoje}::date)
      order by i.user_id limit ${limite}`);
    return rows.map((r) => ({
      userId: r.user_id, desde: r.desde, aparelhos: r.aparelhos,
      email: r.email && r.sair ? { endereco: r.email, sair: r.sair } : null, sequencia: r.streak ?? 0, ultimoDia: r.ultimo,
      // As mesmas que a tela de revisão mostra (sem capítulo PRO no grátis).
      revisar: r.revisar.filter((id) => reviewAllowed(id, r.pro ? 'pro' : 'free')).length,
    }));
  },

  async reservar(userId, dia, tipo, canal) {
    const rows = await linhas(sql`
      insert into v2.lembretes_enviados (user_id, dia, tipo, canal) values (${userId}, ${dia}::date, ${tipo}, ${canal})
      on conflict do nothing returning user_id`);
    return rows.length > 0;
  },

  async liberar(userId, dia) {
    await db().execute(sql`delete from v2.lembretes_enviados where user_id = ${userId} and dia = ${dia}::date`);
  },
};
