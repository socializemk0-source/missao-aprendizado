// Casa do Tico pelo /api/game: cada conquista libera itens, pisos e paredes; o
// aluno escolhe o lugar. O servidor decide o que está liberado e se cabe.
import { describe, expect, it } from 'vitest';
import { createGameHandler } from '../../api/game.js';
import { memoryGameStore } from '../../server/game-memory.js';
import { ITENS_CASA, VISUAIS, VISUAL_INICIAL, area, lerPos, porQueNaoCabe, textoPos, type Arrumacao } from '../../shared/casa.js';
import { CONQUISTAS } from '../../shared/conquistas.js';
import { fakeVerify, makeReq, makeRes } from './helpers.js';

function setup() {
  const store = memoryGameStore();
  const handler = createGameHandler({ verifyToken: fakeVerify, store });
  const call = async (method: string, action: string, body?: unknown, token = 'ok:u1') => {
    const res = makeRes();
    const headers = method === 'POST' ? { 'idempotency-key': crypto.randomUUID() } : undefined;
    await handler(makeReq({ method, query: { action }, body, token, headers }), res);
    return res;
  };
  const concluirFase = () => store.withUser('u1', (tx) => tx.completePhase('fase-01-1', '2026-10-19'));
  // Uma questão respondida libera a escrivaninha; dez liberam o cacto.
  const responder = (n: number) => store.withUser('u1', async (tx) => {
    for (let i = 0; i < n; i++) await tx.saveQuestionState({ questionId: `q${i}`, everCorrect: false, lastCorrect: false, timesWrong: 1, timesRight: 0, reviewStage: 0, reviewDue: null, lastAnsweredAt: null });
  });
  type Item = { id: string; liberado: boolean; lugarAtual: string | null; comoLiberar: { titulo: string } | null };
  const item = (body: { itens: Item[] }, id: string) => body.itens.find((i) => i.id === id)!;
  return { store, call, concluirFase, responder, item };
}

describe('catálogo da casa', () => {
  it('todo item e todo visual é prêmio de exatamente uma conquista, e todo prêmio existe', () => {
    const premios = CONQUISTAS.flatMap((c) => c.premios).sort();
    expect(premios).toEqual([...ITENS_CASA.map((i) => i.id), ...VISUAIS.map((x) => x.id)].sort());
    expect(new Set(CONQUISTAS.map((c) => c.id)).size).toBe(CONQUISTAS.length);
  });

  it('a arrumação padrão completa cabe no quarto, sem um item em cima do outro', () => {
    const arrumacao: Arrumacao = {};
    for (const i of ITENS_CASA) {
      if (!i.padrao) continue;
      const pos = lerPos(i.padrao);
      expect(pos, i.id).not.toBeNull();
      expect(porQueNaoCabe(i.id, pos!, arrumacao), i.id).toBeNull();
      arrumacao[i.id] = i.padrao;
    }
  });

  it('girar troca a largura pela profundidade; a posição vai e volta em texto', () => {
    const cama = ITENS_CASA.find((i) => i.id === 'cama')!;
    expect(area(cama, lerPos('c:0:0:0')!)).toEqual({ x0: 0, x1: 10, y0: 0, y1: 6 });
    expect(area(cama, lerPos('c:0:0:1')!)).toEqual({ x0: 0, x1: 6, y0: 0, y1: 10 });
    for (const t of ['c:3:14:2', 'd:0:7', 'e:21:6']) expect(textoPos(lerPos(t)!)).toBe(t);
    for (const t of ['chao-1', 'c:1:2', 'c:1:2:4', 'x:1:1', '']) expect(lerPos(t)).toBeNull();
  });
});

describe('casa do Tico', () => {
  it('sem login → 401', async () => {
    const { call } = setup();
    expect((await call('GET', 'casa', undefined, 'forjado')).statusCode).toBe(401);
  });

  it('casa nova: os itens da mudança já vêm arrumados; o resto está bloqueado, com a conquista que libera', async () => {
    const { call, item } = setup();
    const res = await call('GET', 'casa');
    expect(res.statusCode).toBe(200);
    expect(res.body.itens.filter((i: { liberado: boolean }) => i.liberado).map((i: { id: string }) => i.id)).toEqual(['cama', 'relogio', 'caixote']);
    expect(item(res.body, 'cama')).toMatchObject({ lugarAtual: 'c:14:18:0', comoLiberar: null });
    expect(item(res.body, 'cadeira')).toMatchObject({ liberado: false, lugarAtual: null, comoLiberar: { titulo: 'Primeiro passo', atual: 0, meta: 1 } });
    expect(res.body.visuais.filter((v: { emUso: boolean }) => v.emUso).map((v: { id: string }) => v.id)).toEqual([VISUAL_INICIAL.piso, VISUAL_INICIAL.parede]);
  });

  it('item bloqueado não entra na casa → 409 ITEM_BLOQUEADO', async () => {
    const { call } = setup();
    const res = await call('POST', 'casa-colocar', { item: 'cadeira', lugar: 'c:0:0:0' });
    expect([res.statusCode, res.body.code]).toEqual([409, 'ITEM_BLOQUEADO']);
  });

  it('a conquista libera o item, que já aparece no lugar padrão; o aluno muda e fica salvo', async () => {
    const { call, concluirFase, item } = setup();
    await concluirFase();
    expect(item((await call('GET', 'casa')).body, 'cadeira')).toMatchObject({ liberado: true, lugarAtual: 'c:4:14:2' });
    const res = await call('POST', 'casa-colocar', { item: 'cadeira', lugar: 'c:0:0:3' });
    expect(res.statusCode).toBe(200);
    expect(item((await call('GET', 'casa')).body, 'cadeira').lugarAtual).toBe('c:0:0:3');
  });

  it('lugar padrão ocupado: o item novo espera na caixa, sem tirar o que o aluno arrumou', async () => {
    const { call, concluirFase, item } = setup();
    await call('POST', 'casa-colocar', { item: 'cama', lugar: 'c:2:12:0' });
    await concluirFase();
    const casa = (await call('GET', 'casa')).body;
    expect([item(casa, 'cama').lugarAtual, item(casa, 'cadeira').liberado, item(casa, 'cadeira').lugarAtual]).toEqual(['c:2:12:0', true, null]);
  });

  it('guardar na caixa fica guardado, e dá para pôr de volta', async () => {
    const { call, item } = setup();
    await call('POST', 'casa-colocar', { item: 'relogio', lugar: null });
    expect(item((await call('GET', 'casa')).body, 'relogio').lugarAtual).toBeNull();
    // Mexer em outro item não tira o relógio da caixa.
    await call('POST', 'casa-colocar', { item: 'cama', lugar: 'c:0:0:0' });
    expect(item((await call('GET', 'casa')).body, 'relogio').lugarAtual).toBeNull();
    expect(item((await call('POST', 'casa-colocar', { item: 'relogio', lugar: 'd:0:4' })).body, 'relogio').lugarAtual).toBe('d:0:4');
  });

  it('não cabe → 400 LUGAR_INVALIDO: ocupado, fora do quarto, tipo errado, janela e porta', async () => {
    const { call } = setup();
    const casos: [string, string, RegExp][] = [
      ['caixote', 'c:16:18:0', /Já tem algo aqui: Cama/],
      ['cama', 'c:20:0:0', /passa do limite/],
      ['relogio', 'd:0:11', /passa do limite/],
      ['relogio', 'c:0:0:0', /vai na parede/],
      ['cama', 'd:0:0', /vai no chão/],
      ['relogio', 'd:12:4', /janela/],
      ['relogio', 'e:16:4', /porta/],
    ];
    for (const [i, lugar, motivo] of casos) {
      const res = await call('POST', 'casa-colocar', { item: i, lugar });
      expect([res.statusCode, res.body.code], lugar).toEqual([400, 'LUGAR_INVALIDO']);
      expect(res.body.error, lugar).toMatch(motivo);
    }
  });

  it('item pequeno fica em cima da escrivaninha, acompanha a mudança e volta para a caixa se ela for guardada', async () => {
    const { call, responder, item } = setup();
    await responder(10);
    expect(item((await call('GET', 'casa')).body, 'cacto').lugarAtual).toBe('c:0:14:0'); // padrão: em cima da mesa
    const mudou = (await call('POST', 'casa-colocar', { item: 'escrivaninha', lugar: 'c:1:10:0' })).body;
    expect([item(mudou, 'escrivaninha').lugarAtual, item(mudou, 'cacto').lugarAtual]).toEqual(['c:1:10:0', 'c:1:12:0']);
    const guardou = (await call('POST', 'casa-colocar', { item: 'escrivaninha', lugar: null })).body;
    expect([item(guardou, 'escrivaninha').lugarAtual, item(guardou, 'cacto').lugarAtual]).toEqual([null, null]);
  });

  it('piso e parede: só os liberados; a troca fica salva mesmo depois de mexer nos móveis', async () => {
    const { call, responder } = setup();
    const bloqueado = await call('POST', 'casa-visual', { visual: 'piso-claro' });
    expect([bloqueado.statusCode, bloqueado.body.code]).toEqual([409, 'ITEM_BLOQUEADO']);
    await responder(10);
    expect((await call('POST', 'casa-visual', { visual: 'piso-claro' })).statusCode).toBe(200);
    await call('POST', 'casa-colocar', { item: 'cama', lugar: 'c:0:0:0' });
    const emUso = (await call('GET', 'casa')).body.visuais.filter((v: { emUso: boolean }) => v.emUso).map((v: { id: string }) => v.id);
    expect(emUso).toEqual(['piso-claro', 'parede-creme']);
  });

  it('arrumação do formato antigo (chao-2) não quebra: os itens voltam para o lugar padrão', async () => {
    const { call, store, item } = setup();
    await store.withUser('u1', (tx) => tx.saveCasa({ cama: 'chao-1', relogio: 'parede-2' }));
    const casa = (await call('GET', 'casa')).body;
    expect([item(casa, 'cama').lugarAtual, item(casa, 'relogio').lugarAtual]).toEqual(['c:14:18:0', 'e:21:6']);
  });

  it('item, lugar ou visual que não existe → 400', async () => {
    const { call } = setup();
    for (const body of [{ item: 'piscina', lugar: 'c:0:0:0' }, { item: 'cama', lugar: 'telhado' }, { item: 'cama' }, null]) {
      expect((await call('POST', 'casa-colocar', body)).statusCode, JSON.stringify(body)).toBe(400);
    }
    expect((await call('POST', 'casa-visual', { visual: 'piso-ouro' })).statusCode).toBe(400);
  });

  it('cada aluno tem a sua casa', async () => {
    const { call, item } = setup();
    await call('POST', 'casa-colocar', { item: 'cama', lugar: 'c:0:0:0' });
    expect(item((await call('GET', 'casa', undefined, 'ok:u2')).body, 'cama').lugarAtual).toBe('c:14:18:0');
  });
});

describe('conquistas', () => {
  it('mostram o progresso até a meta e os prêmios', async () => {
    const { call, responder } = setup();
    await responder(4);
    const lista = (await call('GET', 'conquistas')).body.conquistas;
    expect(lista).toHaveLength(CONQUISTAS.length);
    expect(lista.find((c: { id: string }) => c.id === 'respostas-10')).toMatchObject({ atual: 4, meta: 10, conquistada: false, categoria: 'comeco', premios: ['capacho', 'cacto', 'piso-claro'] });
    expect(lista.find((c: { id: string }) => c.id === 'primeira-resposta')).toMatchObject({ atual: 1, meta: 1, conquistada: true });
  });

  it('dias diferentes de estudo contam mesmo sem sequência', async () => {
    const { call, store } = setup();
    await store.withUser('u1', async (tx) => {
      for (const day of ['2026-10-01', '2026-10-01', '2026-10-05', '2026-10-09', '2026-10-20', '2026-11-02']) await tx.addAnswer({ questionId: 'q', choice: 0, correct: true, mode: 'trilha', day });
    });
    expect((await call('GET', 'conquistas')).body.conquistas.find((c: { id: string }) => c.id === 'dias-5')).toMatchObject({ conquistada: true });
  });
});
