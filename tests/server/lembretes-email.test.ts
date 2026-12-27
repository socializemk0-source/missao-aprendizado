// Lembrete por e-mail: só para quem pediu, só quando a notificação não
// chega, dentro do teto do dia, com link para cancelar sem login.
import { createECDH, randomBytes } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLembretesHandler } from '../../api/lembretes.js';
import { configEmail, montarEmail, resend, type EnviarEmail } from '../../server/lembretes-email.js';
import { configLembretes, enviarLembretes, memoryLembretes, montarLembrete, type EnviarPush } from '../../server/lembretes.js';
import { fakeVerify, makeReq, makeRes } from './helpers.js';

const NOITE = new Date('2027-01-10T22:20:00Z'); // 19h20 em Brasília
const SEGREDO = 'segredo-do-agendador-0123456789';
const ponto = () => createECDH('prime256v1').generateKeys().toString('base64url');
const ENV = { VAPID_PUBLIC_KEY: ponto(), VAPID_PRIVATE_KEY: randomBytes(32).toString('base64url') } as NodeJS.ProcessEnv;
const ap = (n: string) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, p256dh: ponto(), auth: randomBytes(16).toString('base64url') });
const EMAIL = configEmail({ RESEND_API_KEY: 're_teste_123456789' } as NodeJS.ProcessEnv)!;

function montar(o: { push?: EnviarPush | null; tetoDia?: number; email?: EnviarEmail | null } = {}) {
  const store = memoryLembretes(() => NOITE);
  const cartas: Parameters<EnviarEmail>[0][] = [];
  const email: EnviarEmail | null = o.email === undefined ? async (c) => { cartas.push(c); return 'ok'; } : o.email;
  const push: EnviarPush | null = o.push === undefined ? async () => 'ok' : o.push;
  const canais = { push, email, tetoEmailDia: o.tetoDia ?? 40 };
  const rodar = () => enviarLembretes(store, canais, NOITE);
  const handler = createLembretesHandler({
    verifyToken: async (t) => (t === 'ok:sem-email' ? { id: 'sem-email', email: null, name: null } : fakeVerify(t)),
    store, config: push ? configLembretes(ENV) : null, push: () => push!, configEmail: email ? EMAIL : null, email: () => email!, segredoAgendador: SEGREDO,
  });
  const chamar = async (req: Parameters<typeof makeReq>[0]) => { const res = makeRes(); await handler(makeReq(req), res); return res; };
  return { store, cartas, rodar, chamar };
}

afterEach(() => vi.restoreAllMocks());

describe('quem recebe por e-mail', () => {
  it('quem pediu, no horário escolhido e sem ter estudado hoje; uma vez só', async () => {
    const { store, cartas, rodar } = montar();
    await store.ligarEmail('a', 'a@teste.dev', 'noite');
    await store.ligarEmail('b', 'b@teste.dev', 'noite');
    await store.ligarEmail('c', 'c@teste.dev', 'manha');
    store.alunos.set('a', { sequencia: 6, ultimoDia: '2027-01-09', revisar: 0 });
    store.alunos.set('b', { sequencia: 6, ultimoDia: '2027-01-10', revisar: 0 });
    expect(await rodar()).toEqual({ horario: 'noite', push: 0, email: 1, falhas: 0, semCota: 0 });
    await rodar();
    expect(cartas.map((c) => c.para)).toEqual(['a@teste.dev']);
    expect(cartas[0]!.lembrete.tipo).toBe('sequencia');
    expect(store.enviados).toEqual([expect.objectContaining({ userId: 'a', canal: 'email' })]);
  });

  it('notificação chegou: não manda e-mail; não chegou em nenhum aparelho: manda', async () => {
    const { store, cartas, rodar } = montar({ push: async (x) => (x.endpoint.endsWith('morto') ? 'sumiu' : 'ok') });
    for (const u of ['vivo', 'morto']) {
      await store.salvar(u, ap(u), 'noite');
      await store.ligarEmail(u, `${u}@teste.dev`, 'noite');
    }
    expect(await rodar()).toMatchObject({ push: 1, email: 1, falhas: 0 });
    expect(cartas.map((c) => c.para)).toEqual(['morto@teste.dev']);
  });

  it('teto do dia: para antes de gastar a cota dos e-mails de cadastro, e conta o que já saiu mais cedo', async () => {
    const { store, cartas, rodar } = montar({ tetoDia: 3 });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await store.reservar('de-manha', '2027-01-10', 'trilha', 'email');
    for (let i = 0; i < 5; i++) await store.ligarEmail(`u${i}`, `u${i}@teste.dev`, 'noite');
    expect(await rodar()).toMatchObject({ email: 2, semCota: 3 });
    expect(cartas).toHaveLength(2);
    expect(store.enviados).toHaveLength(3); // quem ficou de fora não conta como lembrado
  });

  it('Resend sem cota: para de tentar; falha de um endereço não para os outros', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const semCota = vi.fn<EnviarEmail>(async () => 'sem-cota');
    const a = montar({ email: semCota });
    for (let i = 0; i < 20; i++) await a.store.ligarEmail(`u${String(i).padStart(2, '0')}`, 'x@teste.dev', 'noite');
    expect(await a.rodar()).toMatchObject({ email: 0, semCota: 20 });
    expect(semCota.mock.calls.length).toBeLessThanOrEqual(5);
    expect(a.store.enviados).toEqual([]);

    const b = montar({ email: async (c) => (c.para.startsWith('ruim') ? 'falha' : 'ok') });
    await b.store.ligarEmail('u1', 'ruim@teste.dev', 'noite');
    await b.store.ligarEmail('u2', 'bom@teste.dev', 'noite');
    expect(await b.rodar()).toMatchObject({ email: 1, falhas: 1 });
  });

  it('sem o Resend configurado, quem só tem e-mail fica sem aviso e nada quebra', async () => {
    const { store, rodar } = montar({ email: null });
    await store.ligarEmail('a', 'a@teste.dev', 'noite');
    expect(await rodar()).toMatchObject({ push: 0, email: 0, falhas: 0 });
    expect(store.enviados).toEqual([]);
  });
});

describe('/api/lembretes: e-mail', () => {
  const token = 'ok:u1';

  it('liga com o e-mail do login (nunca um da tela), acompanha o horário e desliga', async () => {
    const { chamar, store } = montar();
    expect((await chamar({ token })).body).toMatchObject({ disponivel: true, emailDisponivel: true, email: false });
    const r = await chamar({ token, method: 'POST', body: { email: true, horario: 'almoco', endereco: 'vitima@teste.dev', para: 'vitima@teste.dev' } });
    expect([r.statusCode, r.body]).toEqual([200, { horario: 'almoco', endpoints: [], email: true }]);
    expect((await store.candidatos('almoco', '2027-01-10', '', 10))[0]!.email).toMatchObject({ endereco: 'u1@teste.dev' });
    expect((await chamar({ token, method: 'PATCH', body: { horario: 'manha' } })).body.horario).toBe('manha');
    // Ligar a notificação depois leva o horário novo para os dois.
    const a = ap('x');
    await chamar({ token, method: 'POST', body: { inscricao: { endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, horario: 'noite' } });
    const [c] = await store.candidatos('noite', '2027-01-10', '', 10);
    expect([c!.aparelhos.length, c!.email?.endereco]).toEqual([1, 'u1@teste.dev']);
    expect((await chamar({ token, method: 'DELETE', body: { email: true } })).body).toEqual({ horario: 'noite', endpoints: [a.endpoint], email: false });
  });

  it('conta sem e-mail: 400; Resend desligado: 503 e a tela não oferece', async () => {
    expect((await montar().chamar({ token: 'ok:sem-email', method: 'POST', body: { email: true, horario: 'noite' } })).statusCode).toBe(400);
    const { chamar } = montar({ email: null });
    expect((await chamar({ token })).body.emailDisponivel).toBe(false);
    expect((await chamar({ token, method: 'POST', body: { email: true, horario: 'noite' } })).statusCode).toBe(503);
  });

  it('só com o e-mail configurado (sem as chaves da notificação) o agendador também funciona', async () => {
    const { chamar, store, cartas } = montar({ push: null });
    await store.ligarEmail('u1', 'u1@teste.dev', 'noite');
    expect((await chamar({ token: SEGREDO })).body).toMatchObject({ push: 0, email: 1 });
    expect(cartas).toHaveLength(1);
  });

  it('cancelar pelo link: sem login, um clique, sem revelar se o link existe', async () => {
    const { chamar, store } = montar();
    await store.ligarEmail('u1', 'u1@teste.dev', 'noite');
    const { sair } = (await store.candidatos('noite', '2027-01-10', '', 10))[0]!.email!;
    // Abrir o link (antivírus de e-mail abre sozinho) não cancela: leva à página com o botão.
    const get = await chamar({ query: { sair } });
    expect([get.statusCode, get.headers.Location]).toEqual([302, `/sair-do-lembrete#${sair}`]);
    expect(await store.doAluno('u1')).not.toBeNull();
    const outro = await chamar({ method: 'POST', query: { sair: '00000000-0000-4000-8000-000000000000' } });
    const certo = await chamar({ method: 'POST', query: { sair }, body: 'List-Unsubscribe=One-Click' });
    expect([outro.statusCode, outro.body]).toEqual([certo.statusCode, certo.body]);
    expect(certo.statusCode).toBe(200);
    expect(await store.doAluno('u1')).toBeNull();
    expect((await chamar({ method: 'POST', query: { sair: "x' or 1=1" } })).statusCode).toBe(400);
  });
});

describe('a mensagem', () => {
  const carta = { para: 'a@teste.dev', sair: '11111111-2222-4333-8444-555555555555', chave: 'u1:2027-01-10', lembrete: montarLembrete({ dias: 1, sequencia: 6, revisar: 0, hoje: '2027-01-10' }) };

  it('tem botão para o app, motivo do envio, link para cancelar e versão em texto', () => {
    const { html, text, subject } = montarEmail(carta, 'https://www.aprovatico.com.br');
    expect(subject).toBe(carta.lembrete.titulo);
    for (const corpo of [html, text]) {
      expect(corpo).toContain('https://www.aprovatico.com.br/hoje');
      expect(corpo).toContain(`https://www.aprovatico.com.br/sair-do-lembrete#${carta.sair}`);
      expect(corpo).toMatch(/porque ligou o lembrete/);
    }
    expect(html).not.toMatch(/<script|<form|http:\/\//);
    expect(montarEmail({ ...carta, lembrete: { ...carta.lembrete, titulo: '<b>x</b>' } }, 'https://x.dev').html).toContain('&lt;b&gt;');
  });

  it('pedido ao Resend: remetente do domínio, cancelar em um clique e chave contra repetição', async () => {
    const send = vi.fn(async (_u: string, _i: RequestInit) => new Response('{"id":"1"}', { status: 200 }));
    expect(await resend(EMAIL, send as unknown as typeof fetch)(carta)).toBe('ok');
    const [url, init] = send.mock.calls[0]!;
    expect(url).toBe('https://api.resend.com/emails');
    const corpo = JSON.parse(String(init.body)) as { from: string; to: string[]; reply_to: string; headers: Record<string, string> };
    expect(corpo).toMatchObject({ from: 'Tico, do Aprova Tico <lembrete@aprovatico.com.br>', to: ['a@teste.dev'], reply_to: 'contato@aprovatico.com.br' });
    expect(corpo.headers).toEqual({
      'List-Unsubscribe': `<https://www.aprovatico.com.br/api/lembretes?sair=${carta.sair}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    });
    const chave = new Headers(init.headers).get('Idempotency-Key')!;
    expect(chave).toMatch(/^[0-9a-f]{64}$/); // sem o id do aluno à mostra
  });

  it('respostas do Resend: cota acabou, excesso de pedidos e erro; o log não leva o endereço', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const com = (status: number, name: string) => resend(EMAIL, (async () => new Response(JSON.stringify({ name, message: 'para a@teste.dev' }), { status })) as unknown as typeof fetch)(carta);
    expect(await com(429, 'daily_quota_exceeded')).toBe('sem-cota');
    expect(await com(429, 'monthly_quota_exceeded')).toBe('sem-cota');
    expect(await com(429, 'rate_limit_exceeded')).toBe('falha');
    expect(await com(422, 'validation_error')).toBe('falha');
    expect(JSON.stringify(aviso.mock.calls)).not.toContain('a@teste.dev');
  });

  it('configEmail: sem chave, desligado; teto padrão de 40 por dia, ajustável', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(configEmail({} as NodeJS.ProcessEnv)).toBeNull();
    expect(configEmail({ RESEND_API_KEY: 'errada' } as NodeJS.ProcessEnv)).toBeNull();
    expect(EMAIL).toMatchObject({ tetoDia: 40, site: 'https://www.aprovatico.com.br' });
    const com = (v: string) => configEmail({ RESEND_API_KEY: 're_teste_123456789', LEMBRETES_EMAIL_MAX_DIA: v } as NodeJS.ProcessEnv)!.tetoDia;
    expect([com('200'), com('0'), com('abc'), com('-5')]).toEqual([200, 0, 40, 40]);
  });
});
