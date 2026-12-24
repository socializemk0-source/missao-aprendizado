// GameStore no Postgres. Cada withUser roda numa transação com uma trava
// por usuário (pg_advisory_xact_lock): dois pedidos do mesmo aluno ao mesmo
// tempo — mesmo em instâncias diferentes da Vercel — acontecem em fila.

import { and, desc, eq, gt, gte, inArray, isNotNull, lt, ne, sql } from 'drizzle-orm';
import type { DisciplinaId } from '../content/types.js';
import type { PerfilEstudo } from '../shared/estudo.js';
import type { JogoTipo, Mode, Nivel, Plan } from '../shared/game.js';
import { db } from './db.js';
import { PERCENTILE_MIN, StatsConflict, type GameStore, type RoundRow, type SimuladoRow, type SimuladoStored, type UserTx } from './game.js';
import { postgresQuestions } from './questions-pg.js';
import { answers, casaTico, gameRounds, missionClaims, phaseCompletions, profiles, questionState, questionStats, simulados, studyPlans, userStats } from './schema.js';

type Tx = Parameters<Parameters<ReturnType<typeof db>['transaction']>[0]>[0];

// Dono fixo: userId é SEMPRE o id do token (api/game.ts → authenticate). A
// conexão é privilegiada e não passa pela RLS (server/db.ts), então cada
// consulta abaixo filtra `user_id = userId` explicitamente; ids que vêm do
// aluno (simulado, rodada) só valem junto com esse filtro — o de outra conta
// dá "não encontrado" (404), sem confirmar que existe.
function userTx(tx: Tx, userId: string): UserTx {
  return {
    async plan(): Promise<Plan> {
      const [row] = await tx.select({ proUntil: profiles.proUntil }).from(profiles).where(eq(profiles.userId, userId)).limit(1);
      return row?.proUntil && row.proUntil.getTime() > Date.now() ? 'pro' : 'free';
    },
    async stats() {
      const [row] = await tx.select().from(userStats).where(eq(userStats.userId, userId)).limit(1);
      return row ? {
        xp: row.xp, hearts: row.hearts, heartsUpdatedAt: row.heartsUpdatedAt, streak: row.streak, bestStreak: row.bestStreak,
        lastStudyDay: row.lastStudyDay, version: row.version,
      } : null;
    },
    // Grava só se a versão ainda é a que foi lida (trava otimista, além da
    // trava por aluno de withUser): uma escrita fora de ordem é desfeita.
    async saveStats(s) {
      const values = { xp: s.xp, hearts: s.hearts, heartsUpdatedAt: s.heartsUpdatedAt, streak: s.streak, bestStreak: s.bestStreak, lastStudyDay: s.lastStudyDay, updatedAt: sql`now()` };
      const rows = s.version === undefined
        ? await tx.insert(userStats).values({ userId, ...values, version: 1 }).onConflictDoNothing().returning({ version: userStats.version })
        : await tx.update(userStats).set({ ...values, version: s.version + 1 })
          .where(and(eq(userStats.userId, userId), eq(userStats.version, s.version))).returning({ version: userStats.version });
      if (rows.length !== 1) throw new StatsConflict();
    },
    async questionStates() {
      const rows = await tx.select().from(questionState).where(eq(questionState.userId, userId));
      return new Map(rows.map((r) => [r.questionId, {
        questionId: r.questionId, everCorrect: r.everCorrect, lastCorrect: r.lastCorrect, timesWrong: r.timesWrong,
        timesRight: r.timesRight, reviewStage: r.reviewStage, reviewDue: r.reviewDue, lastAnsweredAt: r.lastAnswerAt,
      }]));
    },
    async saveQuestionState(s) {
      const values = {
        everCorrect: s.everCorrect, lastCorrect: s.lastCorrect, timesWrong: s.timesWrong, timesRight: s.timesRight,
        reviewStage: s.reviewStage, reviewDue: s.reviewDue, lastAnswerAt: s.lastAnsweredAt, updatedAt: new Date(),
      };
      await tx.insert(questionState).values({ userId, questionId: s.questionId, ...values })
        .onConflictDoUpdate({ target: [questionState.userId, questionState.questionId], set: values });
    },
    async addAnswer(a) {
      await tx.insert(answers).values({ userId, questionId: a.questionId, choice: a.choice, correct: a.correct, mode: a.mode, day: a.day });
    },
    async answersOnDay(day) {
      const [row] = await tx
        .select({ total: sql<number>`count(*)::int`, correct: sql<number>`count(*) filter (where ${answers.correct})::int` })
        .from(answers).where(and(eq(answers.userId, userId), eq(answers.day, day)));
      return { total: row?.total ?? 0, correct: row?.correct ?? 0 };
    },
    async answersSince(day) {
      const rows = await tx.select({ questionId: answers.questionId, correct: answers.correct, mode: answers.mode, day: answers.day })
        .from(answers).where(and(eq(answers.userId, userId), gte(answers.day, day)));
      return rows.map((r) => ({ ...r, mode: r.mode as Mode }));
    },
    async studyProfile() {
      const [row] = await tx.select().from(studyPlans).where(eq(studyPlans.userId, userId)).limit(1);
      return row ? {
        carreira: (row.carreira as PerfilEstudo['carreira']) ?? null,
        prova: row.prova, banca: row.banca as PerfilEstudo['banca'], dataProva: row.dataProva, minutosDia: row.minutosDia,
        nivel: row.nivel as PerfilEstudo['nivel'], disciplinas: row.disciplinas as DisciplinaId[],
      } : null;
    },
    async saveStudyProfile(p) {
      const values = { carreira: p.carreira, prova: p.prova, banca: p.banca, dataProva: p.dataProva, minutosDia: p.minutosDia, nivel: p.nivel, disciplinas: p.disciplinas, updatedAt: new Date() };
      await tx.insert(studyPlans).values({ userId, ...values }).onConflictDoUpdate({ target: studyPlans.userId, set: values });
    },
    async studyDays() {
      const [row] = await tx.select({ n: sql<number>`count(distinct ${answers.day})::int` }).from(answers).where(eq(answers.userId, userId));
      return row?.n ?? 0;
    },
    async casa() {
      const [row] = await tx.select({ itens: casaTico.itens }).from(casaTico).where(eq(casaTico.userId, userId)).limit(1);
      return row ? (row.itens as Record<string, string>) : null;
    },
    async saveCasa(itens) {
      await tx.insert(casaTico).values({ userId, itens }).onConflictDoUpdate({ target: casaTico.userId, set: { itens, updatedAt: new Date() } });
    },
    async completedPhases() {
      const rows = await tx.select({ phaseId: phaseCompletions.phaseId, day: phaseCompletions.day }).from(phaseCompletions).where(eq(phaseCompletions.userId, userId));
      return new Map(rows.map((r) => [r.phaseId, r.day]));
    },
    async completePhase(phaseId, day) {
      await tx.insert(phaseCompletions).values({ userId, phaseId, day }).onConflictDoNothing();
    },
    async claimedMissions(day) {
      const rows = await tx.select({ id: missionClaims.missionId }).from(missionClaims).where(and(eq(missionClaims.userId, userId), eq(missionClaims.day, day)));
      return new Set(rows.map((r) => r.id));
    },
    async claimMission(day, missionId) {
      await tx.insert(missionClaims).values({ userId, day, missionId });
    },
    async bumpQuestionStats(questionId, correct) {
      const hit = correct ? 1 : 0;
      await tx.insert(questionStats).values({ questionId, respostas: 1, acertos: hit })
        .onConflictDoUpdate({
          target: questionStats.questionId,
          set: { respostas: sql`${questionStats.respostas} + 1`, acertos: sql`${questionStats.acertos} + ${hit}`, updatedAt: new Date() },
        });
    },
    async simulados(limit) {
      const rows = await tx.select().from(simulados).where(eq(simulados.userId, userId)).orderBy(desc(simulados.startedAt)).limit(limit);
      return rows.map(toRow);
    },
    async simulado(id) {
      if (!UUID.test(id)) return null;
      const [row] = await tx.select().from(simulados).where(and(eq(simulados.id, id), eq(simulados.userId, userId)));
      return row ? toRow(row) : null;
    },
    async simuladosOnDay(day) {
      const [row] = await tx.select({ n: sql<number>`count(*)::int` }).from(simulados).where(and(eq(simulados.userId, userId), eq(simulados.day, day)));
      return row?.n ?? 0;
    },
    async simuladosEntregues() {
      const [row] = await tx.select({ n: sql<number>`count(*)::int`, max: sql<number | null>`max(${simulados.pct})` })
        .from(simulados).where(and(eq(simulados.userId, userId), isNotNull(simulados.finishedAt)));
      return { total: row?.n ?? 0, melhorPct: Number(row?.max ?? 0) };
    },
    async createSimulado(r) {
      const [row] = await tx.insert(simulados).values({
        userId, day: r.day, nivel: r.nivel, disciplinas: r.disciplinas, banca: r.banca,
        questionIds: r.questionIds, timeLimitSec: r.timeLimitSec, startedAt: r.startedAt,
      }).returning({ id: simulados.id });
      return row!.id;
    },
    async finishSimulado(id, done) {
      await tx.update(simulados).set({ finishedAt: done.finishedAt, acertos: done.acertos, pct: done.pct, result: done.result })
        .where(and(eq(simulados.id, id), eq(simulados.userId, userId)));
    },
    async createRound(r) {
      const [row] = await tx.insert(gameRounds).values({
        userId, tipo: r.tipo, disciplina: r.disciplina, day: r.day, estado: r.estado, startedAt: r.startedAt,
      }).returning({ id: gameRounds.id });
      return row!.id;
    },
    async round(id) {
      if (!UUID.test(id)) return null;
      const [row] = await tx.select().from(gameRounds).where(and(eq(gameRounds.id, id), eq(gameRounds.userId, userId)));
      return row ? toRound(row) : null;
    },
    async saveRound(id, patch) {
      const set: Partial<typeof gameRounds.$inferInsert> = {};
      if (patch.estado !== undefined) set.estado = patch.estado;
      if (patch.finishedAt !== undefined) set.finishedAt = patch.finishedAt;
      if (patch.pontos !== undefined) set.pontos = patch.pontos;
      if (patch.xp !== undefined) set.xp = patch.xp;
      if (Object.keys(set).length === 0) return;
      await tx.update(gameRounds).set(set).where(and(eq(gameRounds.id, id), eq(gameRounds.userId, userId)));
    },
    async roundsCompletedOnDay(day) {
      const rows = await tx.select({ tipo: gameRounds.tipo, n: sql<number>`count(*)::int` }).from(gameRounds)
        .where(and(eq(gameRounds.userId, userId), eq(gameRounds.day, day), isNotNull(gameRounds.pontos)))
        .groupBy(gameRounds.tipo);
      return rows.map((r) => ({ tipo: r.tipo as JogoTipo, n: r.n }));
    },
    async roundRecords() {
      const rows = await tx.select({ tipo: gameRounds.tipo, max: sql<number | null>`max(${gameRounds.pontos})`, min: sql<number | null>`min(${gameRounds.pontos})` })
        .from(gameRounds).where(and(eq(gameRounds.userId, userId), isNotNull(gameRounds.pontos)))
        .groupBy(gameRounds.tipo);
      return rows.map((r) => ({ tipo: r.tipo as JogoTipo, max: r.max === null ? null : Number(r.max), min: r.min === null ? null : Number(r.min) }));
    },
  };
}

function toRound(r: typeof gameRounds.$inferSelect): RoundRow {
  return {
    id: r.id, tipo: r.tipo as JogoTipo, disciplina: r.disciplina as DisciplinaId | null, day: r.day, startedAt: r.startedAt,
    finishedAt: r.finishedAt, estado: r.estado, pontos: r.pontos, xp: r.xp,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toRow(r: typeof simulados.$inferSelect): SimuladoRow {
  return {
    id: r.id, nivel: r.nivel as Nivel, disciplinas: r.disciplinas as DisciplinaId[], banca: r.banca, questionIds: r.questionIds,
    timeLimitSec: r.timeLimitSec, startedAt: r.startedAt, day: r.day, finishedAt: r.finishedAt,
    acertos: r.acertos, pct: r.pct, result: (r.result as SimuladoStored | null) ?? null,
  };
}

export const postgresGame: GameStore = {
  async now() {
    const result = await db().execute(sql`select now() as agora`);
    return new Date((result as unknown as { rows: { agora: Date | string }[] }).rows[0]!.agora);
  },
  withUser(userId, fn) {
    return db().transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`v2:user:${userId}`}))`);
      return fn(userTx(tx, userId));
    });
  },
  async topXp(limit) {
    return db()
      .select({ userId: userStats.userId, displayName: profiles.displayName, xp: userStats.xp })
      .from(userStats).innerJoin(profiles, eq(profiles.userId, userStats.userId))
      .where(gt(userStats.xp, 0))
      .orderBy(desc(userStats.xp), userStats.userId).limit(limit);
  },
  async rankOf(xp) {
    const [row] = await db().select({ n: sql<number>`count(*)::int` }).from(userStats).where(gt(userStats.xp, xp));
    return (row?.n ?? 0) + 1;
  },
  questions: postgresQuestions,
  async questionStats(ids) {
    if (ids.length === 0) return new Map();
    const rows = await db().select().from(questionStats).where(inArray(questionStats.questionId, ids));
    return new Map(rows.map((r) => [r.questionId, { respostas: r.respostas, acertos: r.acertos }]));
  },
  async simuladoPercentile(nivel, pct, userId) {
    const [row] = await db()
      .select({ total: sql<number>`count(*)::int`, lower: sql<number>`count(*) filter (where ${lt(simulados.pct, pct)})::int` })
      .from(simulados)
      .where(and(eq(simulados.nivel, nivel), isNotNull(simulados.finishedAt), ne(simulados.userId, userId)));
    return row && row.total >= PERCENTILE_MIN ? Math.round((row.lower / row.total) * 100) : null;
  },
};
