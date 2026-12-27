// @vitest-environment jsdom
// Origem do cadastro: por e-mail vai junto com o formulário (o link de
// confirmação pode abrir em outro navegador); pelo Google, na volta.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/auth/AuthProvider';
import { capturarOrigem, limparOrigemParaTestes } from '../../src/lib/atribuicao';
import { limparConsentimentoParaTestes, definirConsentimento } from '../../src/lib/consentimento';
import { enviarOrigemSocial, limparEnvioParaTestes, origemParaCadastro } from '../../src/lib/origem-cadastro';
import { setSupabaseForTests } from '../../src/lib/supabase';
import { authApi } from './api-bridge';
import { fakeSupabase, renderAt } from './render';

const BIO = '?utm_source=ig&utm_medium=social&utm_content=link_in_bio&fbclid=abc123';

beforeEach(() => {
  vi.stubEnv('VITE_EXIGIR_CONSENTIMENTO', ''); // como em produção hoje
  localStorage.clear();
  limparOrigemParaTestes();
  limparConsentimentoParaTestes();
  limparEnvioParaTestes();
});
afterEach(() => {
  cleanup();
  setSupabaseForTests(null);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('origemParaCadastro', () => {
  it('manda UTMs e só o tipo do clique, nunca o id do clique', () => {
    capturarOrigem(BIO);
    const o = origemParaCadastro()!;
    expect(o).toEqual({ utm_source: 'ig', utm_medium: 'social', utm_content: 'link_in_bio', clique: 'meta', primeira_visita_em: expect.any(String) });
    expect(JSON.stringify(o)).not.toContain('abc123');
  });

  it('gclid → google, ttclid → tiktok; sem origem → undefined', () => {
    expect(origemParaCadastro()).toBeUndefined();
    capturarOrigem('?gclid=1');
    expect(origemParaCadastro()?.clique).toBe('google');
    limparOrigemParaTestes();
    capturarOrigem('?ttclid=1');
    expect(origemParaCadastro()?.clique).toBe('tiktok');
  });

  it('com o aviso de cookies ligado, só depois do aceite', () => {
    vi.stubEnv('VITE_EXIGIR_CONSENTIMENTO', 'true');
    capturarOrigem(BIO);
    expect(origemParaCadastro()).toBeUndefined();
    definirConsentimento(true);
    expect(origemParaCadastro()).toBeDefined();
  });
});

describe('cadastro por e-mail', () => {
  async function cadastrar() {
    renderAt('/cadastro', { status: 'signedOut' });
    await userEvent.type(screen.getByLabelText('Nome'), 'Maria');
    await userEvent.type(screen.getByLabelText('E-mail'), 'maria@teste.dev');
    await userEvent.type(screen.getByLabelText('Senha'), 'senha1234');
    await userEvent.type(screen.getByLabelText('Confirme a senha'), 'senha1234');
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    await screen.findByRole('heading', { name: 'Confirme seu e-mail' });
  }

  it('a origem vai para o nosso servidor e é gravada na conta; o Supabase não recebe', async () => {
    fakeSupabase();
    capturarOrigem(BIO);
    const { pedidos, origens } = await authApi();
    await cadastrar();
    expect(origens.linhas.get('u1')).toMatchObject({ utm_source: 'ig', utm_content: 'link_in_bio', clique: 'meta' });
    expect(pedidos[0]!.corpo).toEqual({ email: 'maria@teste.dev', password: 'senha1234', data: { name: 'Maria' } });
  });

  it('veio direto: cadastra igual, sem origem', async () => {
    fakeSupabase();
    const { origens } = await authApi();
    await cadastrar();
    expect(origens.linhas.size).toBe(0);
  });
});

describe('cadastro pelo Google', () => {
  const AGORA = Date.parse('2026-12-28T12:00:00Z');
  const usuario = (o: { provider?: string; criado?: number } = {}) => ({
    id: 'u-google', created_at: new Date(o.criado ?? AGORA - 30_000).toISOString(), app_metadata: { provider: o.provider ?? 'google' },
  });
  function servidor(status = 200) {
    fakeSupabase({ getSession: vi.fn(async () => ({ data: { session: { access_token: 'tok' } } })) });
    const f = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{}', { status }));
    vi.stubGlobal('fetch', f);
    return f;
  }

  it('conta nova: manda a origem uma vez só', async () => {
    const f = servidor();
    capturarOrigem(BIO);
    await Promise.all([enviarOrigemSocial(usuario(), AGORA), enviarOrigemSocial(usuario(), AGORA)]);
    await enviarOrigemSocial(usuario(), AGORA + 5000);
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0]!;
    expect([url, init?.method]).toEqual(['/api/me', 'POST']);
    expect(JSON.parse(String(init?.body))).toEqual({ origem: expect.objectContaining({ utm_source: 'ig', clique: 'meta' }) });
  });

  it('falhou: não quebra nada e tenta de novo na próxima', async () => {
    const f = servidor(500);
    capturarOrigem(BIO);
    await enviarOrigemSocial(usuario(), AGORA);
    await enviarOrigemSocial(usuario(), AGORA);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('conta antiga, conta de e-mail ou sem origem: não manda', async () => {
    const f = servidor();
    await enviarOrigemSocial(usuario(), AGORA);
    capturarOrigem(BIO);
    await enviarOrigemSocial(usuario({ criado: AGORA - 7_200_000 }), AGORA);
    await enviarOrigemSocial(usuario({ provider: 'email' }), AGORA);
    expect(f).not.toHaveBeenCalled();
  });

  it('o AuthProvider manda na volta do Google', async () => {
    const f = servidor();
    capturarOrigem(BIO);
    const recem = { ...usuario(), created_at: new Date(Date.now() - 20_000).toISOString() };
    fakeSupabase({
      getSession: vi.fn(async () => ({ data: { session: { access_token: 'tok', user: recem } } })),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe() {} } } })),
    });
    render(<AuthProvider><p>app</p></AuthProvider>);
    await waitFor(() => expect(f.mock.calls.some(([u, i]) => u === '/api/me' && i?.method === 'POST')).toBe(true));
  });
});
