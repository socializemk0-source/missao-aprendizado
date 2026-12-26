// Regras do jogo — tudo que vale XP, vida, sequência e desbloqueio é
// decidido AQUI, no servidor. As telas só mostram o que isto devolve; o
// gabarito de uma questão só sai depois que o aluno responde.
//
// O acesso ao banco passa pela interface GameStore: Postgres em produção
// (server/game-pg.ts), memória nos testes e na demonstração.

import { isDisciplina } from '../content/disciplinas.js';
import { CAPITULOS_GRATIS, DISCIPLINAS, FASES, QUESTOES, TRILHA, fase, faseDaQuestao, questao, nomeDisciplina } from '../content/trilha.js';
import type { DisciplinaId, Questao } from '../content/types.js';
import { acertoPct, type QuestionSource, type QuestionStats } from './questions.js';
import {
  BAU_MISSOES, BAU_XP, HEART_REGEN_MS, MAX_HEARTS, XP_FIRST_CORRECT, XP_PHASE_BONUS,
  type AnswerResult, type Bau, type GameErrorCode, type JogoTipo, type Mission, type Mode, type PhaseStatus,
  type Plan, type Progress, type PublicQuestion, type RankingEntry, type Session, type SubjectStats, type TrailChapter,
} from '../shared/game.js';
import type { AgendaRevisao, PerfilEstudo } from '../shared/estudo.js';
import { addDays, aposResposta } from './revisao.js';
import { limparNome } from '../shared/nome.js';

// ---------------------------------------------------------------- Store
export interface Stats {
  xp: number;
  hearts: number;
  heartsUpdatedAt: Date;
  streak: number;
  bestStreak: number;
  lastStudyDay: string | null; // AAAA-MM-DD no fuso de Brasília
  // Trava otimista: saveStats só grava se ninguém gravou depois da leitura
  // (ausente = linha ainda não existe).
  version?: number;
}

export interface QuestionState {
  questionId: string;
  everCorrect: boolean;
  lastCorrect: boolean;
  timesWrong: number;
  timesRight: number;
  // Revisão espaçada (server/revisao.ts): etapa e dia da próxima revisão
  // (null = fora da fila).
  reviewStage: number;
  reviewDue: string | null;
  lastAnsweredAt: Date | null;
}

export interface UserTx {
  plan(): Promise<Plan>;
  stats(): Promise<Stats | null>;
  saveStats(stats: Stats): Promise<void>;
  questionStates(): Promise<Map<string, QuestionState>>;
  saveQuestionState(state: QuestionState): Promise<void>;
  addAnswer(answer: { questionId: string; choice: number; correct: boolean; mode: Mode; day: string }): Promise<void>;
  answersOnDay(day: string): Promise<{ total: number; correct: number }>;
  // Respostas desde um dia (inclusive): plano de estudos e ritmo da semana.
  answersSince(day: string): Promise<{ questionId: string; correct: boolean; mode: Mode; day: string }[]>;
  // Plano de estudos (onboarding). null = ainda não respondeu.
  studyProfile(): Promise<PerfilEstudo | null>;
  saveStudyProfile(perfil: PerfilEstudo): Promise<void>;
  studyDays(): Promise<number>; // em quantos dias diferentes respondeu alguma questão
  // Casa do Tico: itemId → posição (server/casa.ts). null = nunca arrumou.
  casa(): Promise<Record<string, string> | null>;
  saveCasa(itens: Record<string, string>): Promise<void>;
  completedPhases(): Promise<Map<string, string>>; // faseId → dia em que concluiu
  completePhase(phaseId: string, day: string): Promise<void>;
  claimedMissions(day: string): Promise<Set<string>>;
  claimMission(day: string, missionId: string): Promise<void>;
  // Conta a 1ª resposta de cada aluno a uma questão (dificuldade real).
  bumpQuestionStats(questionId: string, correct: boolean): Promise<void>;
  // Simulados deste aluno.
  simulados(limit: number): Promise<SimuladoRow[]>; // mais recentes primeiro
  simulado(id: string): Promise<SimuladoRow | null>;
  simuladosOnDay(day: string): Promise<number>;
  simuladosEntregues(): Promise<{ total: number; melhorPct: number }>;
  createSimulado(row: NewSimulado): Promise<string>;
  finishSimulado(id: string, done: { finishedAt: Date; acertos: number; pct: number; result: SimuladoStored }): Promise<void>;
  // Rodadas dos jogos (server/minigames.ts).
  createRound(row: NewRound): Promise<string>;
  round(id: string): Promise<RoundRow | null>;
  saveRound(id: string, patch: { estado?: unknown; finishedAt?: Date; pontos?: number | null; xp?: number }): Promise<void>;
  roundsCompletedOnDay(day: string): Promise<{ tipo: JogoTipo; n: number }[]>;
  roundRecords(): Promise<{ tipo: JogoTipo; max: number | null; min: number | null }[]>;
}

export interface NewRound {
  tipo: JogoTipo;
  disciplina: DisciplinaId | null;
  day: string;
  startedAt: Date;
  estado: unknown; // gabarito e andamento: só o servidor vê
}

export interface RoundRow extends NewRound {
  id: string;
  finishedAt: Date | null;
  pontos: number | null; // null = não completou
  xp: number;
}

export interface NewSimulado {
  nivel: import('../shared/game.js').Nivel;
  disciplinas: DisciplinaId[];
  banca: string | null;
  questionIds: string[];
  timeLimitSec: number | null;
  startedAt: Date;
  day: string;
}

// O que fica guardado da entrega; o resto (percentil, % de acerto) é
// calculado na hora de mostrar, porque muda com o tempo.
export interface SimuladoStored {
  escolhas: Record<string, number | null>;
  respondidas: number;
  tempoSeg: number;
  xpGanho: number;
}

export interface SimuladoRow extends NewSimulado {
  id: string;
  finishedAt: Date | null;
  acertos: number | null;
  pct: number | null;
  result: SimuladoStored | null;
}

export interface GameStore {
  // Hora oficial (now() do Postgres): XP do dia, sequência, vidas e prazos
  // nunca usam o relógio do aparelho do aluno.
  now(): Promise<Date>;
  // Tudo de um usuário acontece em série (transação + trava no Postgres):
  // dois cliques ao mesmo tempo nunca dão XP em dobro.
  withUser<T>(userId: string, fn: (tx: UserTx) => Promise<T>): Promise<T>;
  topXp(limit: number): Promise<{ userId: string; displayName: string; xp: number }[]>;
  rankOf(xp: number): Promise<number>; // quantos têm mais XP + 1
  questions: QuestionSource;
  questionStats(ids: string[]): Promise<Map<string, QuestionStats>>;
  // % dos simulados entregues por OUTROS alunos neste nível com nota menor
  // (null se ainda há poucos para comparar).
  simuladoPercentile(nivel: import('../shared/game.js').Nivel, pct: number, userId: string): Promise<number | null>;
}

// Percentil só com pelo menos 10 simulados de outros alunos no mesmo nível.
export const PERCENTILE_MIN = 10;

// saveStats encontrou uma versão diferente da que leu: outra escrita passou
// na frente. A transação é desfeita; nada é creditado.
export class StatsConflict extends Error {
  constructor() {
    super('user_stats mudou durante a operação');
  }
}

export class GameError extends Error {
  constructor(readonly code: GameErrorCode, readonly status: number, message: string, readonly extra: Record<string, unknown> = {}) {
    super(message);
  }
}

// ---------------------------------------------------------------- Datas
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });

export function studyDay(now: Date): string {
  return dayFormat.format(now); // AAAA-MM-DD
}

export function previousDay(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------- Vidas e progresso
function freshStats(now: Date): Stats {
  return { xp: 0, hearts: MAX_HEARTS, heartsUpdatedAt: now, streak: 0, bestStreak: 0, lastStudyDay: null };
}

// Recarrega 1 vida a cada HEART_REGEN_MS desde a última contagem.
export function regenHearts(stats: Stats, now: Date): Stats {
  if (stats.hearts >= MAX_HEARTS) return { ...stats, hearts: MAX_HEARTS, heartsUpdatedAt: now };
  const elapsed = now.getTime() - stats.heartsUpdatedAt.getTime();
  const gained = Math.floor(Math.max(0, elapsed) / HEART_REGEN_MS);
  if (gained === 0) return stats;
  const hearts = Math.min(MAX_HEARTS, stats.hearts + gained);
  const heartsUpdatedAt = hearts >= MAX_HEARTS ? now : new Date(stats.heartsUpdatedAt.getTime() + gained * HEART_REGEN_MS);
  return { ...stats, hearts, heartsUpdatedAt };
}

function effectiveStreak(stats: Stats, today: string): number {
  if (!stats.lastStudyDay) return 0;
  return stats.lastStudyDay === today || stats.lastStudyDay === previousDay(today) ? stats.streak : 0;
}

export function toProgress(stats: Stats, plan: Plan, now: Date): Progress {
  const today = studyDay(now);
  const pro = plan === 'pro';
  return {
    plan,
    xp: stats.xp,
    hearts: pro ? null : stats.hearts,
    maxHearts: MAX_HEARTS,
    nextHeartAt: !pro && stats.hearts < MAX_HEARTS ? new Date(stats.heartsUpdatedAt.getTime() + HEART_REGEN_MS).toISOString() : null,
    streak: effectiveStreak(stats, today),
    studiedToday: stats.lastStudyDay === today,
  };
}

// Sequência de dias: conta o primeiro estudo de cada dia.
export function touchStreak(stats: Stats, today: string): Stats {
  if (stats.lastStudyDay === today) return stats;
  const streak = stats.lastStudyDay === previousDay(today) ? stats.streak + 1 : 1;
  return { ...stats, streak, bestStreak: Math.max(stats.bestStreak, streak), lastStudyDay: today };
}

export async function loadStats(tx: UserTx, now: Date): Promise<Stats> {
  return regenHearts((await tx.stats()) ?? freshStats(now), now);
}

export async function getProgress(store: GameStore, userId: string, now = new Date()): Promise<Progress> {
  return store.withUser(userId, async (tx) => toProgress(await loadStats(tx, now), await tx.plan(), now));
}

// ---------------------------------------------------------------- Trilha
function statusOf(ordem: number, capituloIndex: number, done: Map<string, string>, plan: Plan): PhaseStatus {
  const f = FASES[ordem]!;
  if (done.has(f.id)) return 'done';
  const previousDone = ordem === 0 || done.has(FASES[ordem - 1]!.id);
  if (!previousDone) return 'locked';
  return capituloIndex >= CAPITULOS_GRATIS && plan !== 'pro' ? 'pro' : 'available';
}

export function phaseStatusMap(done: Map<string, string>, plan: Plan): Map<string, PhaseStatus> {
  return new Map(FASES.map((f) => [f.id, statusOf(f.ordem, f.capituloIndex, done, plan)]));
}

export const isOpen = (status: PhaseStatus | undefined) => status === 'done' || status === 'available';

// Questão já vista pode ser revisada, menos as de capítulo PRO no grátis.
export function reviewAllowed(questionId: string, plan: Plan): boolean {
  const f = faseDaQuestao(questionId);
  return plan === 'pro' || !f || f.capituloIndex < CAPITULOS_GRATIS;
}

export async function getTrail(store: GameStore, userId: string): Promise<TrailChapter[]> {
  return store.withUser(userId, async (tx) => {
    const [plan, done, states] = [await tx.plan(), await tx.completedPhases(), await tx.questionStates()];
    const statuses = phaseStatusMap(done, plan);
    return TRILHA.map((cap, i) => ({
      id: cap.id,
      titulo: cap.titulo,
      descricao: cap.descricao,
      disciplina: cap.disciplina,
      disciplinaNome: nomeDisciplina(cap.disciplina),
      gratis: i < CAPITULOS_GRATIS,
      fases: cap.fases.map((f) => ({
        id: f.id,
        titulo: f.titulo,
        status: statuses.get(f.id)!,
        total: f.questoes.length,
        dominadas: f.questoes.filter((q) => states.get(q)?.everCorrect).length,
      })),
    }));
  });
}

export function toPublic(q: Questao): PublicQuestion {
  return { id: q.id, disciplina: q.disciplina, assunto: q.assunto, enunciado: q.enunciado, alternativas: q.alternativas, fonte: q.fonte };
}

export async function getPhaseSession(store: GameStore, userId: string, faseId: string): Promise<Session> {
  const f = fase(faseId);
  if (!f) throw new GameError('QUESTAO_INEXISTENTE', 404, 'Fase não encontrada.');
  return store.withUser(userId, async (tx) => {
    const status = phaseStatusMap(await tx.completedPhases(), await tx.plan()).get(f.id);
    if (status === 'pro') throw new GameError('PLANO_PRO', 403, 'Este capítulo é do plano PRO.');
    if (!isOpen(status)) throw new GameError('FASE_BLOQUEADA', 403, 'Conclua a fase anterior para abrir esta.');
    return {
      mode: 'trilha', faseId: f.id, titulo: f.titulo,
      subtitulo: `Capítulo ${f.capituloIndex + 1} · ${f.capitulo.titulo}`,
      questoes: f.questoes.map((id) => toPublic(questao(id)!)),
    };
  });
}

// ---------------------------------------------------------------- Responder
export async function answer(
  store: GameStore, userId: string,
  input: { questionId: string; choice: number; mode: Mode },
  now = new Date(),
): Promise<AnswerResult> {
  if (input.mode === 'simulado') throw new GameError('ACAO_INVALIDA', 400, 'Simulado é entregue de uma vez.');
  const q = questao(input.questionId) ?? (await store.questions.get([input.questionId])).get(input.questionId);
  const f = faseDaQuestao(input.questionId);
  if (!q) throw new GameError('QUESTAO_INEXISTENTE', 404, 'Questão não encontrada.');
  if (!Number.isInteger(input.choice) || input.choice < 0 || input.choice >= q.alternativas.length) {
    throw new GameError('ALTERNATIVA_INVALIDA', 400, 'Alternativa inválida.');
  }

  const result = await store.withUser(userId, async (tx) => {
    const plan = await tx.plan();
    const done = await tx.completedPhases();
    const states = await tx.questionStates();
    // Revisar vale para qualquer questão que o aluno já viu (inclusive no
    // simulado, fora da ordem da trilha), menos capítulo PRO no grátis.
    const reviewing = input.mode === 'revisar' && states.has(q.id);
    if (f) {
      const status = phaseStatusMap(done, plan).get(f.id);
      if (status === 'pro' || (reviewing && !reviewAllowed(q.id, plan))) throw new GameError('PLANO_PRO', 403, 'Este capítulo é do plano PRO.');
      if (!isOpen(status) && !reviewing) throw new GameError('FASE_BLOQUEADA', 403, 'Conclua a fase anterior para abrir esta.');
    } else if (!reviewing && input.mode !== 'pratica') {
      // Questão do banco (fora da trilha): chega pela prática ou pelo simulado e volta na revisão.
      throw new GameError('QUESTAO_INEXISTENTE', 404, 'Questão não encontrada.');
    }

    let stats = await loadStats(tx, now);
    // Só a trilha gasta vidas; revisar e praticar são o jeito de estudar
    // enquanto as vidas recarregam.
    const spendsHearts = plan !== 'pro' && input.mode === 'trilha';
    if (spendsHearts && stats.hearts <= 0) {
      throw new GameError('SEM_VIDAS', 403, 'Suas vidas acabaram. Revise seus erros enquanto elas recarregam.', {
        nextHeartAt: new Date(stats.heartsUpdatedAt.getTime() + HEART_REGEN_MS).toISOString(),
      });
    }

    const correct = input.choice === q.correta;
    const prev = states.get(q.id);
    const firstCorrect = correct && !prev?.everCorrect;
    let xpGanho = firstCorrect ? XP_FIRST_CORRECT : 0;

    if (!correct && spendsHearts) {
      const wasFull = stats.hearts >= MAX_HEARTS;
      stats = { ...stats, hearts: stats.hearts - 1, heartsUpdatedAt: wasFull ? now : stats.heartsUpdatedAt };
    }

    const today = studyDay(now);
    const primeiraDoDia = stats.lastStudyDay !== today;
    stats = touchStreak(stats, today);

    const state = aposResposta(prev, q.id, correct, today, now);
    await tx.saveQuestionState(state);
    await tx.addAnswer({ questionId: q.id, choice: input.choice, correct, mode: input.mode, day: today });
    if (!prev) await tx.bumpQuestionStats(q.id, correct);
    states.set(q.id, state);

    // Fase concluída = todas as questões dela acertadas pelo menos uma vez.
    let faseConcluida: AnswerResult['faseConcluida'] = null;
    if (f && !done.has(f.id) && f.questoes.every((id) => states.get(id)?.everCorrect)) {
      await tx.completePhase(f.id, today);
      xpGanho += XP_PHASE_BONUS;
      faseConcluida = { id: f.id, titulo: f.titulo, bonus: XP_PHASE_BONUS };
    }

    stats = { ...stats, xp: stats.xp + xpGanho };
    await tx.saveStats(stats);
    return { correct, correta: q.correta, explicacao: q.explicacao, xpGanho, faseConcluida, primeiraDoDia, progress: toProgress(stats, plan, now) };
  });
  return { ...result, acerto: acertoPct((await store.questionStats([q.id])).get(q.id)) };
}

// ---------------------------------------------------------------- Revisar, praticar, desafio
export async function openQuestionIds(tx: UserTx): Promise<Set<string>> {
  const statuses = phaseStatusMap(await tx.completedPhases(), await tx.plan());
  return new Set(FASES.filter((f) => isOpen(statuses.get(f.id))).flatMap((f) => f.questoes));
}

// Fila de revisão de hoje: questões com revisão marcada para hoje ou antes
// (as mais atrasadas primeiro), menos as de capítulo PRO no grátis.
export async function getReviewSession(store: GameStore, userId: string, limit = 10, now = new Date()): Promise<Session> {
  const today = studyDay(now);
  return store.withUser(userId, async (tx) => {
    const plan = await tx.plan();
    const states = [...(await tx.questionStates()).values()].filter((s) => reviewAllowed(s.questionId, plan));
    const pending = states
      .filter((s) => s.reviewDue !== null && s.reviewDue <= today)
      .sort((a, b) => a.reviewDue!.localeCompare(b.reviewDue!) || b.timesWrong - a.timesWrong)
      .slice(0, limit);
    const found = await store.questions.get(pending.map((s) => s.questionId));
    const questoes = pending.flatMap((s) => (found.has(s.questionId) ? [toPublic(found.get(s.questionId)!)] : []));
    return {
      mode: 'revisar', faseId: null, titulo: 'Revisar erros',
      subtitulo: questoes.length === 1 ? '1 questão para revisar hoje' : questoes.length ? `${questoes.length} questões para revisar hoje` : 'Nenhuma revisão para hoje',
      questoes,
      agenda: agendaRevisao(states, today),
    };
  });
}

// Quantas revisões vencem hoje (ou estão atrasadas), amanhã, do 2º ao 7º
// dia e depois disso.
export function agendaRevisao(states: Iterable<QuestionState>, today: string): AgendaRevisao {
  const amanha = addDays(today, 1);
  const semana = addDays(today, 7);
  const agenda: AgendaRevisao = { hoje: 0, amanha: 0, semana: 0, depois: 0 };
  for (const s of states) {
    if (s.reviewDue === null) continue;
    if (s.reviewDue <= today) agenda.hoje++;
    else if (s.reviewDue === amanha) agenda.amanha++;
    else if (s.reviewDue <= semana) agenda.semana++;
    else agenda.depois++;
  }
  return agenda;
}

// Questões do banco (fora da trilha) que o aluno pode praticar: todas as
// ativas da matéria. As de capítulo PRO da trilha não entram no grátis.
async function bancoDaMateria(store: GameStore, disciplina: DisciplinaId, plan: Plan): Promise<string[]> {
  return (await store.questions.catalog())
    .filter((c) => c.disciplina === disciplina && !faseDaQuestao(c.id) && (plan === 'pro' || !c.pro))
    .map((c) => c.id);
}

// Prática: primeiro o que o aluno ainda não domina, uma questão da trilha
// aberta e uma do banco de provas por vez (no banco, sorteadas, com as nunca
// respondidas antes). As dominadas só entram para completar a sessão: senão
// quem já abriu muitas fases veria sempre as mesmas e nunca o banco.
export async function getPracticeSession(store: GameStore, userId: string, disciplina: DisciplinaId, limit = 10, random = Math.random): Promise<Session> {
  if (!isDisciplina(disciplina)) throw new GameError('ACAO_INVALIDA', 400, 'Disciplina inválida.');
  const { ids, doBanco } = await store.withUser(userId, async (tx) => {
    const open = await openQuestionIds(tx);
    const states = await tx.questionStates();
    const dominada = (id: string) => Boolean(states.get(id)?.everCorrect);
    const pendente = (id: string) => !dominada(id);
    const trilha = QUESTOES.filter((q) => q.disciplina === disciplina && open.has(q.id)).map((q) => q.id);
    const banco = embaralhar(await bancoDaMateria(store, disciplina, await tx.plan()), random)
      .sort((a, b) => Number(states.has(a)) - Number(states.has(b)));
    const ordem = [
      ...intercalar(trilha.filter(pendente), banco.filter(pendente)),
      ...intercalar(trilha.filter(dominada), banco.filter(dominada)),
    ];
    return { ids: ordem.slice(0, limit), doBanco: banco.length > 0 };
  });
  if (ids.length === 0) {
    throw new GameError('SEM_CONTEUDO', 404, FASES.some((f) => f.capitulo.disciplina === disciplina)
      ? 'Abra a primeira fase desta disciplina na trilha para praticar.'
      : 'Ainda não há questões desta matéria liberadas. Em breve!');
  }
  const found = await store.questions.get(ids);
  return {
    mode: 'pratica', faseId: null, titulo: `Praticar ${nomeDisciplina(disciplina)}`,
    subtitulo: doBanco ? 'Questões da trilha e do banco de provas' : 'Questões das fases que você já abriu',
    questoes: ids.flatMap((id) => (found.has(id) ? [toPublic(found.get(id)!)] : [])),
  };
}

// a1, b1, a2, b2…; quando uma lista acaba, segue a outra.
function intercalar<T>(a: T[], b: T[]): T[] {
  return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [...a.slice(i, i + 1), ...b.slice(i, i + 1)]).flat();
}

function embaralhar<T>(list: T[], random: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export async function getChallengeSession(store: GameStore, userId: string, random = Math.random, size = 10): Promise<Session> {
  return store.withUser(userId, async (tx) => {
    const done = await tx.completedPhases();
    const pool = FASES.filter((f) => done.has(f.id)).flatMap((f) => f.questoes);
    if (pool.length === 0) throw new GameError('SEM_CONTEUDO', 404, 'Conclua pelo menos uma fase da trilha para liberar o desafio.');
    const shuffled = [...pool];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
    }
    return {
      mode: 'desafio', faseId: null, titulo: 'Desafio relâmpago',
      subtitulo: 'Questões das fases que você já concluiu', questoes: shuffled.slice(0, size).map((id) => toPublic(questao(id)!)),
    };
  });
}

// ---------------------------------------------------------------- Missões
const MISSIONS = [
  { id: 'responder-10', titulo: 'Responda 10 questões', meta: 10, xp: 15, measure: (d: DayNumbers) => d.total },
  { id: 'acertar-7', titulo: 'Acerte 7 questões', meta: 7, xp: 20, measure: (d: DayNumbers) => d.correct },
  { id: 'concluir-fase', titulo: 'Conclua 1 fase da trilha', meta: 1, xp: 25, measure: (d: DayNumbers) => d.phases },
] as const;

export const MISSION_IDS = MISSIONS.map((m) => m.id);

interface DayNumbers { total: number; correct: number; phases: number }

async function dayNumbers(tx: UserTx, day: string): Promise<DayNumbers> {
  const answers = await tx.answersOnDay(day);
  const phases = [...(await tx.completedPhases()).values()].filter((d) => d === day).length;
  return { ...answers, phases };
}

export async function getMissions(store: GameStore, userId: string, now = new Date()): Promise<Mission[]> {
  const day = studyDay(now);
  return store.withUser(userId, async (tx) => {
    const numbers = await dayNumbers(tx, day);
    const claimed = await tx.claimedMissions(day);
    return MISSIONS.map((m) => ({ id: m.id, titulo: m.titulo, meta: m.meta, xp: m.xp, atual: Math.min(m.meta, m.measure(numbers)), resgatada: claimed.has(m.id) }));
  });
}

export async function claimMission(store: GameStore, userId: string, missionId: string, now = new Date()): Promise<{ xpGanho: number; progress: Progress }> {
  const mission = MISSIONS.find((m) => m.id === missionId);
  if (!mission) throw new GameError('ACAO_INVALIDA', 400, 'Missão inválida.');
  const day = studyDay(now);
  return store.withUser(userId, async (tx) => {
    if ((await tx.claimedMissions(day)).has(mission.id)) throw new GameError('MISSAO_RESGATADA', 409, 'Você já resgatou esta missão hoje.');
    if (mission.measure(await dayNumbers(tx, day)) < mission.meta) throw new GameError('MISSAO_INCOMPLETA', 409, 'A missão ainda não foi concluída.');
    await tx.claimMission(day, mission.id);
    const stats = await loadStats(tx, now);
    const next = { ...stats, xp: stats.xp + mission.xp };
    await tx.saveStats(next);
    return { xpGanho: mission.xp, progress: toProgress(next, await tx.plan(), now) };
  });
}

// Baú do dia. Fica guardado junto das missões resgatadas, com um id próprio.
const BAU_ID = 'bau';

async function bauDoDia(tx: UserTx, day: string): Promise<Bau> {
  const numbers = await dayNumbers(tx, day);
  const feitas = Math.min(BAU_MISSOES, MISSIONS.filter((m) => m.measure(numbers) >= m.meta).length);
  const aberto = (await tx.claimedMissions(day)).has(BAU_ID);
  return { estado: aberto ? 'aberto' : feitas >= BAU_MISSOES ? 'pronto' : 'fechado', feitas, precisa: BAU_MISSOES };
}

export async function getBau(store: GameStore, userId: string, now = new Date()): Promise<Bau> {
  return store.withUser(userId, (tx) => bauDoDia(tx, studyDay(now)));
}

export async function abrirBau(store: GameStore, userId: string, now = new Date(), random = Math.random): Promise<{ xpGanho: number; progress: Progress }> {
  const day = studyDay(now);
  return store.withUser(userId, async (tx) => {
    const { estado } = await bauDoDia(tx, day);
    if (estado === 'aberto') throw new GameError('MISSAO_RESGATADA', 409, 'Você já abriu o baú de hoje. Amanhã tem outro.');
    if (estado === 'fechado') throw new GameError('MISSAO_INCOMPLETA', 409, `Complete ${BAU_MISSOES} missões do dia para abrir o baú.`);
    await tx.claimMission(day, BAU_ID);
    const xpGanho = BAU_XP[Math.floor(random() * BAU_XP.length)] ?? BAU_XP[0];
    const stats = await loadStats(tx, now);
    const next = { ...stats, xp: stats.xp + xpGanho };
    await tx.saveStats(next);
    return { xpGanho, progress: toProgress(next, await tx.plan(), now) };
  });
}

// ---------------------------------------------------------------- Disciplinas e ranking (conquistas: server/conquistas.ts)
// Matérias com questão (trilha ou banco) ou que estão no plano do aluno.
export async function getSubjects(store: GameStore, userId: string): Promise<SubjectStats[]> {
  const catalogo = await store.questions.catalog();
  return store.withUser(userId, async (tx) => {
    const plan = await tx.plan();
    const open = await openQuestionIds(tx);
    const states = await tx.questionStates();
    const doPlano = new Set((await tx.studyProfile())?.disciplinas ?? []);
    return DISCIPLINAS.flatMap((d) => {
      const trilha = QUESTOES.filter((q) => q.disciplina === d.id).map((q) => q.id);
      const banco = catalogo.filter((c) => c.disciplina === d.id && !faseDaQuestao(c.id) && (plan === 'pro' || !c.pro)).map((c) => c.id);
      const all = [...trilha, ...banco];
      if (all.length === 0 && !doPlano.has(d.id)) return [];
      return [{
        disciplina: d.id,
        nome: d.nome,
        noPlano: doPlano.has(d.id),
        total: all.length,
        liberadas: trilha.filter((id) => open.has(id)).length + banco.length,
        dominadas: all.filter((id) => states.get(id)?.everCorrect).length,
        pendentes: all.filter((id) => states.get(id) && !states.get(id)!.lastCorrect).length,
      }];
    });
  });
}

// No ranking (que todo aluno vê) aparece só o primeiro nome.
// limparNome: um nome antigo, gravado antes da regra do perfil, sai sem sinais de HTML.
const primeiroNome = (nome: string) => limparNome(nome).split(' ')[0] || 'Aluno';

export async function getRanking(store: GameStore, userId: string, limit = 20, now = new Date()): Promise<{ top: RankingEntry[]; voce: RankingEntry }> {
  const top = await store.topXp(limit);
  const myXp = (await getProgress(store, userId, now)).xp;
  const myName = primeiroNome(top.find((t) => t.userId === userId)?.displayName ?? 'Você');
  return {
    top: top.map((t, i) => ({ posicao: i + 1, nome: primeiroNome(t.displayName), xp: t.xp, voce: t.userId === userId })),
    voce: { posicao: await store.rankOf(myXp), nome: myName, xp: myXp, voce: true },
  };
}
