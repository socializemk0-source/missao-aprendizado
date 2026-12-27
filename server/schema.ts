// Tabelas do V2. Ficam no schema "v2" do Postgres para conviver com o V1
// (que usa "public") no mesmo projeto Supabase sem que um altere o outro.
// Toda mudança aqui precisa de uma migração em supabase/migrations/.

import { bigserial, boolean, date, integer, jsonb, numeric, pgSchema, primaryKey, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const v2 = pgSchema('v2');

export const profiles = v2.table('profiles', {
  userId: text('user_id').primaryKey(), // id do usuário no Supabase Auth
  displayName: text('display_name').notNull(),
  targetExam: text('target_exam'),
  preferredBanca: text('preferred_banca'),
  city: text('city'),
  proUntil: timestamp('pro_until', { withTimezone: true }), // migração 0003
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type ProfileRow = typeof profiles.$inferSelect;

export const leads = v2.table('leads', {
  email: text('email').primaryKey(),
  name: text('name'),
  source: text('source').notNull(),
  consentAt: timestamp('consent_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// De onde o aluno veio quando criou a conta (migração 0061).
export const origemCadastro = v2.table('origem_cadastro', {
  userId: text('user_id').primaryKey(),
  utmSource: text('utm_source'),
  utmMedium: text('utm_medium'),
  utmCampaign: text('utm_campaign'),
  utmContent: text('utm_content'),
  utmTerm: text('utm_term'),
  clique: text('clique'), // 'meta' | 'google' | 'tiktok'
  primeiraVisitaEm: timestamp('primeira_visita_em', { withTimezone: true }),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
});

// ---- Jogo (migração 0003) ----

export const userStats = v2.table('user_stats', {
  userId: text('user_id').primaryKey(),
  xp: integer('xp').notNull(),
  hearts: integer('hearts').notNull(),
  heartsUpdatedAt: timestamp('hearts_updated_at', { withTimezone: true }).notNull(),
  streak: integer('streak').notNull(),
  bestStreak: integer('best_streak').notNull(),
  lastStudyDay: date('last_study_day', { mode: 'string' }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  version: integer('version').notNull().default(0), // migração 0015: trava otimista
});

export const questionState = v2.table('question_state', {
  userId: text('user_id').notNull(),
  questionId: text('question_id').notNull(),
  everCorrect: boolean('ever_correct').notNull(),
  lastCorrect: boolean('last_correct').notNull(),
  timesWrong: integer('times_wrong').notNull(),
  // Migração 0011: acertos, revisão espaçada e hora da última resposta.
  timesRight: integer('times_right').notNull().default(0),
  reviewStage: smallint('review_stage').notNull().default(0),
  reviewDue: date('review_due', { mode: 'string' }),
  lastAnswerAt: timestamp('last_answer_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.questionId] })]);

export const answers = v2.table('answers', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  userId: text('user_id').notNull(),
  questionId: text('question_id').notNull(),
  choice: smallint('choice').notNull(),
  correct: boolean('correct').notNull(),
  mode: text('mode').notNull(),
  day: date('day', { mode: 'string' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const phaseCompletions = v2.table('phase_completions', {
  userId: text('user_id').notNull(),
  phaseId: text('phase_id').notNull(),
  day: date('day', { mode: 'string' }).notNull(),
  completedAt: timestamp('completed_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.phaseId] })]);

export const missionClaims = v2.table('mission_claims', {
  userId: text('user_id').notNull(),
  day: date('day', { mode: 'string' }).notNull(),
  missionId: text('mission_id').notNull(),
  claimedAt: timestamp('claimed_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.day, t.missionId] })]);

// ---- Redação (migração 0004) ----
export const essays = v2.table('essays', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull(),
  topicId: text('topic_id').notNull(),
  topicTitle: text('topic_title').notNull(),
  banca: text('banca').notNull(),
  content: text('content').notNull(),
  status: text('status').notNull(), // 'reservada' | 'corrigida'
  score: smallint('score'),
  report: jsonb('report'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  gradedAt: timestamp('graded_at', { withTimezone: true }),
});

// ---- Pagamentos (migração 0005) ----
export const payments = v2.table('payments', {
  paymentId: text('payment_id').primaryKey(),
  userId: text('user_id').notNull(),
  cycle: text('cycle').notNull(),
  days: integer('days').notNull(),
  amount: numeric('amount', { precision: 10, scale: 2 }).notNull(),
  status: text('status').notNull(), // 'approved' | 'refunded'
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// Compras iniciadas no Mercado Pago (migração 0009): a referência liga o
// pagamento ao aluno e permite achá-lo depois se o aviso não chegar.
export const checkouts = v2.table('checkouts', {
  reference: text('reference').primaryKey(),
  userId: text('user_id').notNull(),
  cycle: text('cycle').notNull(),
  paid: boolean('paid').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// ---- Banco de questões e simulados (migração 0006) ----
export const questions = v2.table('questions', {
  id: text('id').primaryKey(),
  disciplina: text('disciplina').notNull(),
  assunto: text('assunto').notNull(),
  enunciado: text('enunciado').notNull(),
  alternativas: jsonb('alternativas').notNull(),
  correta: smallint('correta').notNull(),
  explicacao: text('explicacao').notNull(),
  fonte: jsonb('fonte').notNull(),
  dificuldade: smallint('dificuldade').notNull(),
  status: text('status').notNull().default('ativa'), // 'ativa' | 'revisao' | 'anulada'
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const questionStats = v2.table('question_stats', {
  questionId: text('question_id').primaryKey(),
  respostas: integer('respostas').notNull().default(0),
  acertos: integer('acertos').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const simulados = v2.table('simulados', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull(),
  day: date('day', { mode: 'string' }).notNull(),
  nivel: text('nivel').notNull(),
  disciplinas: text('disciplinas').array().notNull(),
  banca: text('banca'),
  questionIds: text('question_ids').array().notNull(),
  timeLimitSec: integer('time_limit_sec'),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  acertos: integer('acertos'),
  pct: smallint('pct'),
  result: jsonb('result'),
});

// ---- Jogos (migração 0010) ----
export const gameRounds = v2.table('game_rounds', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull(),
  tipo: text('tipo').notNull(),
  disciplina: text('disciplina'),
  day: date('day', { mode: 'string' }).notNull(),
  estado: jsonb('estado').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  pontos: integer('pontos'),
  xp: integer('xp').notNull().default(0),
});

// ---- Casa do Tico (migração 0021): onde cada item está (itemId → lugar) ----
export const casaTico = v2.table('casa_tico', {
  userId: text('user_id').primaryKey(),
  itens: jsonb('itens').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ---- Plano de estudos (migração 0011) ----
export const studyPlans = v2.table('study_plans', {
  userId: text('user_id').primaryKey(),
  carreira: text('carreira'), // content/carreiras.ts; null = plano salvo antes das carreiras
  prova: text('prova').notNull(),
  banca: text('banca'),
  dataProva: date('data_prova', { mode: 'string' }),
  minutosDia: smallint('minutos_dia').notNull(),
  nivel: text('nivel').notNull(),
  disciplinas: text('disciplinas').array().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
