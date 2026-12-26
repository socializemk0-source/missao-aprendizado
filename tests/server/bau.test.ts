// Baú do dia (XP surpresa) e o aviso de "primeira resposta do dia".
import { describe, expect, it } from 'vitest';
import { fase, questao } from '../../content/trilha.js';
import { abrirBau, answer, getBau, getProgress } from '../../server/game.js';
import { memoryGameStore } from '../../server/game-memory.js';
import { BAU_XP } from '../../shared/game.js';

const T0 = new Date('2026-09-26T15:00:00Z');
const AMANHA = new Date(T0.getTime() + 24 * 60 * 60 * 1000);
const novo = () => memoryGameStore({ plan: () => 'free', names: { u1: 'Ana' } });
const certa = (id: string) => questao(id)!.correta;

async function fazerFase(store: ReturnType<typeof novo>, faseId: string, now = T0) {
  for (const q of fase(faseId)!.questoes) await answer(store, 'u1', { questionId: q, choice: certa(q), mode: 'trilha' }, now);
}

describe('primeira resposta do dia', () => {
  it('só a primeira resposta de cada dia avisa que a sequência subiu', async () => {
    const store = novo();
    const [a, b] = fase('fase-01-1')!.questoes as [string, string];
    expect((await answer(store, 'u1', { questionId: a, choice: certa(a), mode: 'trilha' }, T0)).primeiraDoDia).toBe(true);
    expect((await answer(store, 'u1', { questionId: b, choice: certa(b), mode: 'trilha' }, T0)).primeiraDoDia).toBe(false);
    const r = await answer(store, 'u1', { questionId: a, choice: certa(a), mode: 'trilha' }, AMANHA);
    expect([r.primeiraDoDia, r.progress.streak]).toEqual([true, 2]);
  });
});

describe('baú do dia', () => {
  it('fechado até completar 2 missões; abre uma vez; volta fechado no dia seguinte', async () => {
    const store = novo();
    expect(await getBau(store, 'u1', T0)).toMatchObject({ estado: 'fechado', feitas: 0, precisa: 2 });
    await expect(abrirBau(store, 'u1', T0)).rejects.toMatchObject({ code: 'MISSAO_INCOMPLETA' });

    // Duas fases: 8 respostas certas = "acerte 7" e "conclua 1 fase".
    await fazerFase(store, 'fase-01-1');
    expect(await getBau(store, 'u1', T0)).toMatchObject({ estado: 'fechado', feitas: 1 });
    await fazerFase(store, 'fase-01-2');
    expect(await getBau(store, 'u1', T0)).toMatchObject({ estado: 'pronto', feitas: 2 });

    const antes = (await getProgress(store, 'u1', T0)).xp;
    const r = await abrirBau(store, 'u1', T0, () => 0.999);
    expect(r.xpGanho).toBe(Math.max(...BAU_XP));
    expect(r.progress.xp).toBe(antes + r.xpGanho);
    expect(await getBau(store, 'u1', T0)).toMatchObject({ estado: 'aberto' });
    await expect(abrirBau(store, 'u1', T0)).rejects.toMatchObject({ code: 'MISSAO_RESGATADA' });
    expect(await getBau(store, 'u1', AMANHA)).toMatchObject({ estado: 'fechado', feitas: 0 });
  });

  it('o prêmio sai sempre da lista mostrada ao aluno', async () => {
    for (const sorte of [0, 0.3, 0.6, 0.999]) {
      const store = novo();
      await fazerFase(store, 'fase-01-1');
      await fazerFase(store, 'fase-01-2');
      expect(BAU_XP).toContain((await abrirBau(store, 'u1', T0, () => sorte)).xpGanho);
    }
  });
});
