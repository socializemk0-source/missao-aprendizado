// Conquistas do aluno: junta os números (sempre do banco, nunca da tela) e
// compara com a lista de shared/conquistas.ts.

import { FASES, QUESTOES, TRILHA } from '../content/trilha.js';
import { CONQUISTAS, type Medidas } from '../shared/conquistas.js';
import type { Achievement } from '../shared/game.js';
import { loadStats, type GameStore } from './game.js';

const daTrilha = new Map(QUESTOES.map((q) => [q.id, q.disciplina]));

export async function getMedidas(store: GameStore, userId: string, now = new Date()): Promise<Medidas> {
  const catalogo = await store.questions.catalog();
  return store.withUser(userId, async (tx) => {
    const stats = await loadStats(tx, now);
    const feitas = await tx.completedPhases();
    const estados = [...(await tx.questionStates()).values()];
    const certas = new Set(estados.filter((s) => s.everCorrect).map((s) => s.questionId));
    const materias = new Set<string>();
    for (const id of certas) { const d = daTrilha.get(id); if (d) materias.add(d); }
    for (const q of catalogo) if (certas.has(q.id)) materias.add(q.disciplina);
    const simulados = await tx.simuladosEntregues();
    return {
      conta: 1,
      plano: (await tx.studyProfile()) ? 1 : 0,
      respostas: estados.reduce((n, s) => n + s.timesRight + s.timesWrong, 0),
      fases: feitas.size,
      capitulos: TRILHA.filter((c) => c.fases.every((f) => feitas.has(f.id))).length,
      trilha: FASES.every((f) => feitas.has(f.id)) ? 1 : 0,
      xp: stats.xp,
      sequencia: stats.bestStreak,
      dias: await tx.studyDays(),
      materias: materias.size,
      simulados: simulados.total,
      melhorSimulado: simulados.melhorPct,
      jogos: (await tx.roundRecords()).length,
      dominadas: certas.size,
      corrigidas: estados.filter((s) => s.everCorrect && s.timesWrong > 0).length,
    };
  });
}

export async function getAchievements(store: GameStore, userId: string, now = new Date()): Promise<Achievement[]> {
  const medidas = await getMedidas(store, userId, now);
  return CONQUISTAS.map(({ medida, ...c }) => ({ ...c, atual: Math.min(c.meta, medidas[medida]), conquistada: medidas[medida] >= c.meta }));
}
