// Liga o fetch do navegador (jsdom) aos handlers de verdade de api/*.ts,
// com stores em memória. Assim os testes de tela exercitam as regras do
// servidor, sem mock de resposta escrito à mão.

import { vi } from 'vitest';
import type { ApiRequest, ApiResponse } from '../../server/http.js';

type Handler = (req: ApiRequest, res: ApiResponse) => Promise<void> | void;

export function bridgeApi(routes: Record<string, Handler>) {
  const calls: { path: string; method: string; body: unknown }[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input), 'http://localhost');
    const handler = routes[url.pathname];
    if (!handler) return new Response(JSON.stringify({ error: 'Rota inexistente.' }), { status: 404 });
    const headers: Record<string, string> = {};
    new Headers(init.headers).forEach((v, k) => { headers[k] = v; });
    const body = typeof init.body === 'string' ? init.body : undefined;
    const method = init.method ?? 'GET';
    calls.push({ path: url.pathname + url.search, method, body: body ? JSON.parse(body) : undefined });
    let status = 200;
    let payload: unknown;
    await handler(
      { method, headers, query: Object.fromEntries(url.searchParams), body },
      {
        status(code) { status = code; return this; },
        json(b) { payload = b; },
        setHeader() {},
      },
    );
    return new Response(JSON.stringify(payload ?? {}), { status });
  });
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, calls };
}

// /api/auth de verdade (cadastro e "esqueci a senha"), com o Supabase Auth
// e a Cloudflare simulados. goTrue: o que o Supabase responde.
export async function authApi(goTrue: (acao: string, corpo: Record<string, unknown>) => { status?: number; body: unknown } = () => ({ body: { id: 'u1', identities: [{}] } })) {
  const { createAuthHandler } = await import('../../api/auth.js');
  const { memoryOrigens } = await import('../../server/origem.js');
  const origens = memoryOrigens();
  const pedidos: { acao: string; corpo: Record<string, unknown> }[] = [];
  const tokens: unknown[] = [];
  const handler = createAuthHandler({
    env: { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'chave-admin' },
    origens,
    send: (async (url: string, init: RequestInit) => {
      const acao = new URL(url).pathname.split('/').pop()!;
      const corpo = JSON.parse(String(init.body)) as Record<string, unknown>;
      pedidos.push({ acao, corpo });
      const r = goTrue(acao, corpo);
      return new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
    }) as unknown as typeof fetch,
    turnstile: async (token, o) => {
      tokens.push([token, o.uso]);
      return { ok: true, hostname: null, action: null, motivo: 'desligado' };
    },
  });
  const bridge = bridgeApi({ '/api/auth': handler });
  return { ...bridge, pedidos, tokens, origens };
}
