// GameStore em memória: mesmas regras de serialização do Postgres (uma
// operação por usuário de cada vez). Usado nos testes e na demonstração.

import type { PerfilEstudo } from '../shared/estudo.js';
import type { Mode, Plan } from '../shared/game.js';
import { PERCENTILE_MIN, StatsConflict, type GameStore, type QuestionState, type RoundRow, type SimuladoRow, type Stats, type UserTx } from './game.js';
import { contentSource, type QuestionSource, type QuestionStats } from './questions.js';

interface UserData {
  stats: Stats | null;
  states: Map<string, QuestionState>;
  answers: { questionId: string; correct: boolean; mode: Mode; day: string }[];
  perfil: PerfilEstudo | null;
  casa: Record<string, string> | null;
  phases: Map<string, string>;
  claims: Set<string>;
  simulados: SimuladoRow[];
  rounds: RoundRow[];
}

export function memoryGameStore(options: { plan?: (userId: string) => Plan; names?: Record<string, string>; questions?: QuestionSource; clock?: () => Date } = {}) {
  const users = new Map<string, UserData>();
  const qstats = new Map<string, QuestionStats>();
  const locks = new Map<string, Promise<unknown>>();
  const data = (id: string): UserData => {
    if (!users.has(id)) users.set(id, { stats: null, states: new Map(), answers: [], phases: new Map(), claims: new Set(), simulados: [], rounds: [], perfil: null, casa: null });
    return users.get(id)!;
  };

  const store: GameStore & { users: Map<string, UserData>; qstats: Map<string, QuestionStats> } = {
    users,
    qstats,
    questions: options.questions ?? contentSource(),
    now: async () => options.clock?.() ?? new Date(),
    async withUser(userId, fn) {
      const d = data(userId);
      const tx: UserTx = {
        plan: async () => options.plan?.(userId) ?? 'free',
        stats: async () => (d.stats ? { ...d.stats } : null),
        saveStats: async (s) => {
          if ((d.stats?.version) !== s.version) throw new StatsConflict();
          d.stats = { ...s, version: (s.version ?? 0) + 1 };
        },
        questionStates: async () => new Map([...d.states].map(([k, v]) => [k, { ...v }])),
        saveQuestionState: async (s) => { d.states.set(s.questionId, { ...s }); },
        addAnswer: async (a) => { d.answers.push({ questionId: a.questionId, correct: a.correct, mode: a.mode, day: a.day }); },
        answersSince: async (day) => d.answers.filter((a) => a.day >= day).map((a) => ({ ...a })),
        studyProfile: async () => (d.perfil ? structuredClone(d.perfil) : null),
        saveStudyProfile: async (p) => { d.perfil = structuredClone(p); },
        studyDays: async () => new Set(d.answers.map((a) => a.day)).size,
        casa: async () => (d.casa ? { ...d.casa } : null),
        saveCasa: async (itens) => { d.casa = { ...itens }; },
        answersOnDay: async (day) => {
          const list = d.answers.filter((a) => a.day === day);
          return { total: list.length, correct: list.filter((a) => a.correct).length };
        },
        completedPhases: async () => new Map(d.phases),
        completePhase: async (id, day) => { if (!d.phases.has(id)) d.phases.set(id, day); },
        claimedMissions: async (day) => new Set([...d.claims].filter((c) => c.startsWith(`${day}:`)).map((c) => c.slice(day.length + 1))),
        claimMission: async (day, id) => { d.claims.add(`${day}:${id}`); },
        bumpQuestionStats: async (id, correct) => {
          const cur = qstats.get(id) ?? { respostas: 0, acertos: 0 };
          qstats.set(id, { respostas: cur.respostas + 1, acertos: cur.acertos + (correct ? 1 : 0) });
        },
        simulados: async (limit) => [...d.simulados].sort((a, b) => +b.startedAt - +a.startedAt).slice(0, limit).map((r) => ({ ...r })),
        simulado: async (id) => { const r = d.simulados.find((x) => x.id === id); return r ? { ...r } : null; },
        simuladosOnDay: async (day) => d.simulados.filter((r) => r.day === day).length,
        simuladosEntregues: async () => {
          const l = d.simulados.filter((r) => r.finishedAt);
          return { total: l.length, melhorPct: Math.max(0, ...l.map((r) => r.pct ?? 0)) };
        },
        createSimulado: async (row) => {
          const id = crypto.randomUUID();
          d.simulados.push({ ...row, id, finishedAt: null, acertos: null, pct: null, result: null });
          return id;
        },
        finishSimulado: async (id, done) => {
          const r = d.simulados.find((x) => x.id === id);
          if (r) Object.assign(r, done);
        },
        createRound: async (row) => {
          const id = crypto.randomUUID();
          d.rounds.push({ ...row, estado: structuredClone(row.estado), id, finishedAt: null, pontos: null, xp: 0 });
          return id;
        },
        round: async (id) => {
          const r = d.rounds.find((x) => x.id === id);
          return r ? { ...r, estado: structuredClone(r.estado) } : null;
        },
        saveRound: async (id, patch) => {
          const r = d.rounds.find((x) => x.id === id);
          if (!r) return;
          if (patch.estado !== undefined) r.estado = structuredClone(patch.estado);
          if (patch.finishedAt !== undefined) r.finishedAt = patch.finishedAt;
          if (patch.pontos !== undefined) r.pontos = patch.pontos;
          if (patch.xp !== undefined) r.xp = patch.xp;
        },
        roundsCompletedOnDay: async (day) => {
          const counts = new Map<RoundRow['tipo'], number>();
          for (const r of d.rounds) if (r.day === day && r.pontos !== null) counts.set(r.tipo, (counts.get(r.tipo) ?? 0) + 1);
          return [...counts].map(([tipo, n]) => ({ tipo, n }));
        },
        roundRecords: async () => {
          const by = new Map<RoundRow['tipo'], number[]>();
          for (const r of d.rounds) if (r.pontos !== null) by.set(r.tipo, [...(by.get(r.tipo) ?? []), r.pontos]);
          return [...by].map(([tipo, list]) => ({ tipo, max: Math.max(...list), min: Math.min(...list) }));
        },
      };
      const previous = locks.get(userId) ?? Promise.resolve();
      const run = previous.catch(() => {}).then(() => fn(tx));
      locks.set(userId, run);
      return run;
    },
    async topXp(limit) {
      return [...users.entries()]
        .filter(([, d]) => d.stats)
        .map(([userId, d]) => ({ userId, displayName: options.names?.[userId] ?? userId, xp: d.stats!.xp }))
        .sort((a, b) => b.xp - a.xp)
        .slice(0, limit);
    },
    async rankOf(xp) {
      return [...users.values()].filter((d) => (d.stats?.xp ?? 0) > xp).length + 1;
    },
    questionStats: async (ids) => new Map(ids.flatMap((id) => (qstats.has(id) ? [[id, { ...qstats.get(id)! }] as const] : []))),
    async simuladoPercentile(nivel, pct, userId) {
      const others = [...users.entries()].filter(([u]) => u !== userId)
        .flatMap(([, d]) => d.simulados.filter((r) => r.nivel === nivel && r.pct !== null).map((r) => r.pct!));
      return others.length >= PERCENTILE_MIN ? Math.round((others.filter((p) => p < pct).length / others.length) * 100) : null;
    },
  };
  return store;
}
