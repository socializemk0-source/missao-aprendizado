// Produto geral: as matérias que a trilha não cobre chegam ao aluno pelo
// banco de questões (v2.questions). Prática, simulado, painel de matérias
// e plano de estudos têm que enxergar o banco, não só a trilha.
import { describe, expect, it } from 'vitest';
import { FASES, fase, questao } from '../../content/trilha.js';
import type { Questao } from '../../content/types.js';
import { getPlano, saveStudyProfile } from '../../server/estudo.js';
import { GameError, answer, getPracticeSession, getSubjects } from '../../server/game.js';
import { memoryGameStore } from '../../server/game-memory.js';
import { contentSource } from '../../server/questions.js';
import { getSimuladoOptions, startSimulado } from '../../server/simulado.js';
import type { PerfilEstudo } from '../../shared/estudo.js';

const T0 = new Date('2026-10-01T15:00:00Z');
const seq = () => { let i = 0; return () => ((i++ * 0.61803) % 1); };

const penal = (n: number, dificuldade: 1 | 2 | 3 = 2): Questao => ({
  id: `cb-penal-${n}`, disciplina: 'penal', assunto: 'Crimes contra a pessoa', dificuldade,
  enunciado: `Item ${n} de Direito Penal importado de prova oficial, usado nos testes.`, alternativas: ['Certo', 'Errado'], correta: n % 2,
  explicacao: `${n % 2 === 0 ? 'Certo' : 'Errado'}. Explicação de teste com tamanho suficiente para passar.`,
  fonte: { tipo: 'oficial', banca: 'Cebraspe', orgao: 'PF', cargo: 'Agente', ano: 2025 },
});
const BANCO = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => penal(n, ((n % 3) + 1) as 1 | 2 | 3));
const BANCO_PT: Questao[] = BANCO.map((q) => ({ ...q, id: q.id.replace('penal', 'pt'), disciplina: 'portugues', assunto: 'Crase' }));

const PERFIL: PerfilEstudo = {
  carreira: 'policial', prova: 'Polícia Federal — Agente', banca: 'Cebraspe', dataProva: null,
  minutosDia: 60, nivel: 'intermediario', disciplinas: ['portugues', 'penal'],
};

const setup = (plan: 'free' | 'pro' = 'free') => memoryGameStore({ plan: () => plan, questions: contentSource(BANCO) });

describe('praticar uma matéria que só existe no banco', () => {
  it('sem questão no banco nem na trilha: SEM_CONTEUDO com aviso de "em breve"', async () => {
    const store = memoryGameStore();
    await expect(getPracticeSession(store, 'u1', 'penal')).rejects.toMatchObject({ code: 'SEM_CONTEUDO', message: /Em breve/ });
    await expect(getPracticeSession(store, 'u1', 'rlm')).rejects.toMatchObject({ code: 'SEM_CONTEUDO', message: /trilha/ });
    await expect(getPracticeSession(store, 'u1', 'astrologia')).rejects.toBeInstanceOf(GameError);
  });

  it('monta a sessão com as questões do banco, nunca respondidas primeiro, e aceita a resposta no modo pratica', async () => {
    const store = setup();
    const s1 = await getPracticeSession(store, 'u1', 'penal', 10, seq());
    expect(s1.titulo).toBe('Praticar Direito Penal');
    expect(s1.subtitulo).toBe('Questões da trilha e do banco de provas');
    expect(s1.questoes).toHaveLength(10);
    expect(s1.questoes.every((q) => q.id.startsWith('cb-penal-'))).toBe(true);
    // o gabarito não vai para a tela
    expect(Object.keys(s1.questoes[0]!)).not.toContain('correta');

    const q = s1.questoes[0]!;
    const r = await answer(store, 'u1', { questionId: q.id, choice: BANCO.find((b) => b.id === q.id)!.correta, mode: 'pratica' }, T0);
    expect(r.correct).toBe(true);
    expect(r.xpGanho).toBe(10);
    expect(r.progress.hearts).toBe(5); // praticar não gasta vida

    // a respondida vai para o fim; as 2 que sobraram entram
    const s2 = await getPracticeSession(store, 'u1', 'penal', 10, seq());
    const ids = s2.questoes.map((x) => x.id);
    expect(ids).toHaveLength(10);
    expect(ids.indexOf(q.id)).toBe(-1);
  });

  it('mistura a trilha aberta com o banco, uma de cada, começando pela trilha', async () => {
    const store = memoryGameStore({ questions: contentSource(BANCO_PT) });
    const ids = (await getPracticeSession(store, 'u1', 'portugues', 10, seq())).questoes.map((q) => q.id);
    const abertas = fase('fase-01-1')!.questoes;
    expect(ids).toHaveLength(10);
    expect(new Set(ids).size).toBe(10);
    expect(ids.filter((id) => abertas.includes(id)).sort()).toEqual([...abertas].sort());
    expect(ids.slice(0, 8).map((id) => abertas.includes(id))).toEqual([true, false, true, false, true, false, true, false]);
  });

  it('com a trilha inteira dominada, a sessão vem do banco de provas', async () => {
    const store = memoryGameStore({ plan: () => 'pro', questions: contentSource(BANCO_PT) });
    // as fases abrem em sequência, passando por todas as matérias
    const dominadas = FASES.flatMap((f) => f.questoes);
    for (const id of dominadas) await answer(store, 'u1', { questionId: id, choice: questao(id)!.correta, mode: 'trilha' }, T0);
    const ids = (await getPracticeSession(store, 'u1', 'portugues', 10, seq())).questoes.map((q) => q.id);
    expect(ids).toHaveLength(10);
    expect(ids.filter((id) => dominadas.includes(id))).toEqual([]);
  });

  it('a questão errada volta antes das dominadas, e as dominadas só completam a sessão', async () => {
    const store = memoryGameStore({ questions: contentSource(BANCO_PT.slice(0, 3)) });
    const [certa, errada] = fase('fase-01-1')!.questoes as [string, string];
    await answer(store, 'u1', { questionId: certa, choice: questao(certa)!.correta, mode: 'pratica' }, T0);
    const q = questao(errada)!;
    await answer(store, 'u1', { questionId: errada, choice: (q.correta + 1) % q.alternativas.length, mode: 'pratica' }, T0);
    const ids = (await getPracticeSession(store, 'u1', 'portugues', 10, seq())).questoes.map((x) => x.id);
    expect(ids).toHaveLength(7);
    expect(ids.at(-1)).toBe(certa);
    expect(ids.indexOf(errada)).toBeLessThan(ids.indexOf(certa));
  });

  it('questão do banco fora da prática e da revisão continua recusada na trilha', async () => {
    const store = setup();
    await expect(answer(store, 'u1', { questionId: 'cb-penal-1', choice: 0, mode: 'trilha' }, T0)).rejects.toMatchObject({ code: 'QUESTAO_INEXISTENTE' });
  });
});

describe('painel de matérias com o banco', () => {
  it('lista as matérias com questão (trilha ou banco) e as do plano do aluno', async () => {
    const store = setup();
    await saveStudyProfile(store, 'u1', { ...PERFIL, disciplinas: ['portugues', 'penal', 'contabilidade'] });
    await answer(store, 'u1', { questionId: 'cb-penal-2', choice: 0, mode: 'pratica' }, T0); // certa (2 % 2 = 0)
    const lista = await getSubjects(store, 'u1');
    expect(lista.map((s) => s.disciplina)).toEqual(['portugues', 'rlm', 'informatica', 'constitucional', 'administrativo', 'penal', 'contabilidade']);
    expect(lista.find((s) => s.disciplina === 'penal')).toMatchObject({ nome: 'Direito Penal', noPlano: true, total: 12, liberadas: 12, dominadas: 1, pendentes: 0 });
    expect(lista.find((s) => s.disciplina === 'contabilidade')).toMatchObject({ noPlano: true, total: 0, liberadas: 0 });
    expect(lista.find((s) => s.disciplina === 'rlm')).toMatchObject({ noPlano: false, total: 16 });
  });
});

describe('simulado com o banco', () => {
  it('só oferece as matérias que têm questão e aceita matéria fora da trilha', async () => {
    const store = setup();
    const op = await getSimuladoOptions(store, 'u1', T0);
    expect(op.disciplinas.map((d) => d.id)).toEqual(['portugues', 'rlm', 'informatica', 'constitucional', 'administrativo', 'penal']);
    expect(op.contagem.filter((c) => c.disciplina === 'penal').reduce((s, c) => s + c.n, 0)).toBe(12);
    const sessao = await startSimulado(store, 'u1', { nivel: 'misto', disciplinas: ['penal'], banca: 'Cebraspe', quantidade: 10, cronometro: false }, T0, seq());
    expect(sessao.questoes).toHaveLength(10);
    expect(sessao.questoes.every((q) => q.disciplina === 'penal')).toBe(true);
  });
});

describe('plano de estudos com matéria do banco', () => {
  it('a matéria só do banco conta como aberta: entra na semana com peso normal e vira tarefa de praticar', async () => {
    const store = setup();
    await saveStudyProfile(store, 'u1', PERFIL);
    const p = await getPlano(store, 'u1', T0);
    if (!p.configurado) throw new Error('sem plano');
    expect(p.semana.flatMap((d) => d.disciplinas.map((x) => x.id))).toContain('penal');
    const praticar = p.tarefas.find((t) => t.tipo === 'praticar')!;
    expect(['/praticar/portugues', '/praticar/penal']).toContain(praticar.link);
    expect(p.quantoFalta.fasesTotal).toBe(fase('fase-01-1') ? 4 : 0); // só as fases de Português contam na trilha
  });

  it('sem questão no banco, a matéria nova fica com peso menor na semana e a tarefa de praticar vai para a matéria aberta', async () => {
    const store = memoryGameStore();
    await saveStudyProfile(store, 'u1', PERFIL);
    const p = await getPlano(store, 'u1', T0);
    if (!p.configurado) throw new Error('sem plano');
    expect(p.tarefas.find((t) => t.tipo === 'praticar')?.link).toBe('/praticar/portugues');
    expect(questao('pt-acent-1')).toBeDefined();
  });
});
