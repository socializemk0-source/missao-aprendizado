// Origem do cadastro: o que o navegador manda é conferido e reduzido antes de
// ir para o banco, e uma falha aqui nunca impede a conta de ser criada.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMeHandler } from '../../api/me.js';
import type { VerifyToken } from '../../server/auth.js';
import { memoryOrigens, type OrigemStore } from '../../server/origem.js';
import { limparOrigemCadastro } from '../../shared/origem.js';
import { makeReq, makeRes, memoryProfiles } from './helpers.js';

const AGORA = new Date('2026-12-28T12:00:00Z');
const VISITA = '2026-12-27T20:00:00.000Z';

afterEach(() => vi.restoreAllMocks());

describe('limparOrigemCadastro', () => {
  it('guarda os UTMs, o tipo do clique e a data da primeira visita', () => {
    expect(limparOrigemCadastro({ utm_source: 'ig', utm_medium: 'social', utm_content: 'link_in_bio', clique: 'meta', primeira_visita_em: VISITA }, AGORA)).toEqual({
      utm_source: 'ig', utm_medium: 'social', utm_campaign: null, utm_content: 'link_in_bio', utm_term: null, clique: 'meta', primeira_visita_em: VISITA,
    });
  });

  it('só o tipo do clique, sem UTM, também é uma origem', () => {
    expect(limparOrigemCadastro({ clique: 'google' }, AGORA)).toMatchObject({ clique: 'google', utm_source: null, primeira_visita_em: null });
  });

  it('corta em 120 caracteres e tira sinais de HTML e de controle', () => {
    const o = limparOrigemCadastro({ utm_source: ' <b>ig</b>\n ', utm_campaign: 'x'.repeat(500) }, AGORA)!;
    expect(o.utm_source).toBe('big/b');
    expect(o.utm_campaign).toHaveLength(120);
  });

  it('id de clique, campo desconhecido e tipo de clique inventado não entram', () => {
    const o = limparOrigemCadastro({ utm_source: 'ig', fbclid: 'abc', user_id: 'outro', clique: 'orkut' }, AGORA)!;
    expect(o).toEqual({ utm_source: 'ig', utm_medium: null, utm_campaign: null, utm_content: null, utm_term: null, clique: null, primeira_visita_em: null });
  });

  it('data inválida, no futuro ou velha demais vira vazia; a origem continua', () => {
    for (const primeira_visita_em of ['ontem', '2027-01-20T00:00:00Z', '2026-10-01T00:00:00Z', 7]) {
      expect(limparOrigemCadastro({ utm_source: 'ig', primeira_visita_em }, AGORA)).toMatchObject({ utm_source: 'ig', primeira_visita_em: null });
    }
  });

  it('nada que sirva → null', () => {
    for (const v of [undefined, null, 'ig', 3, [], {}, { utm_source: '  ' }, { utm_source: 5 }, { primeira_visita_em: VISITA }]) {
      expect(limparOrigemCadastro(v, AGORA)).toBeNull();
    }
  });
});

describe('POST /api/me — origem do cadastro pelo Google', () => {
  const MIN = 60_000;
  function setup(o: { criadaHa?: number | null; origens?: OrigemStore } = {}) {
    const criada = o.criadaHa === undefined ? MIN : o.criadaHa;
    const verifyToken: VerifyToken = async (t) => (t === 'ok'
      ? { id: 'u1', email: 'u1@teste.dev', name: 'U', criadoEm: criada === null ? null : new Date(AGORA.getTime() - criada).toISOString() }
      : null);
    const origens = memoryOrigens();
    const handler = createMeHandler({ verifyToken, profiles: memoryProfiles(), origens: o.origens ?? origens, now: () => AGORA });
    const post = async (body: unknown, token = 'ok') => {
      const res = makeRes();
      await handler(makeReq({ method: 'POST', token, body }), res);
      return res;
    };
    return { post, origens };
  }

  it('conta nova: grava com o id do token, nunca o do corpo', async () => {
    const { post, origens } = setup();
    const res = await post({ origem: { utm_source: 'ig', user_id: 'u2' }, userId: 'u2' });
    expect([res.statusCode, res.body]).toEqual([200, { ok: true }]);
    expect([...origens.linhas.keys()]).toEqual(['u1']);
    expect(origens.linhas.get('u1')).toMatchObject({ utm_source: 'ig' });
  });

  it('a primeira origem vale: mandar outra não troca', async () => {
    const { post, origens } = setup();
    await post({ origem: { utm_source: 'ig' } });
    await post({ origem: { utm_source: 'outra' } });
    expect(origens.linhas.get('u1')).toMatchObject({ utm_source: 'ig' });
  });

  it('conta antiga (ou sem data de criação) que clicou num anúncio não é cadastro: não grava', async () => {
    for (const criadaHa of [2 * 60 * MIN, null]) {
      const { post, origens } = setup({ criadaHa });
      const res = await post({ origem: { utm_source: 'ig' } });
      expect([res.statusCode, res.body]).toEqual([200, { ok: true }]);
      expect(origens.linhas.size).toBe(0);
    }
  });

  it('sem login → 401; origem vazia → 400', async () => {
    const { post, origens } = setup();
    expect((await post({ origem: { utm_source: 'ig' } }, 'forjado')).statusCode).toBe(401);
    expect((await post({ origem: {} })).statusCode).toBe(400);
    expect((await post(null)).statusCode).toBe(400);
    expect(origens.linhas.size).toBe(0);
  });

  it('banco falhou → 500, para o app tentar de novo depois', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { post } = setup({ origens: { registrar: async () => { throw new Error('sem tabela'); } } });
    expect((await post({ origem: { utm_source: 'ig' } })).statusCode).toBe(500);
  });
});
