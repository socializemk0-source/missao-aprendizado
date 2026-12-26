// Lembretes de estudo (notificação no celular): quem recebe, o que diz e as
// regras de /api/lembretes. Nenhum envio de verdade: o "push" é simulado.
import { createECDH, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLembretesHandler } from '../../api/lembretes.js';
import {
  configLembretes, endpointPermitido, enviarLembretes, horarioDaHora, memoryLembretes, montarLembrete, valeLembrar,
  type EnviarPush, type Lembrete,
} from '../../server/lembretes.js';
import { HORARIOS, horario } from '../../shared/lembretes.js';
import { fakeVerify, makeReq, makeRes } from './helpers.js';

const SEGREDO = 'segredo-do-agendador-0123456789';
const HOJE = '2027-01-10';
const NOITE = new Date('2027-01-10T22:20:00Z'); // 19h20 em Brasília

function chaves() {
  const ecdh = createECDH('prime256v1');
  return { p256dh: ecdh.generateKeys().toString('base64url'), auth: randomBytes(16).toString('base64url') };
}
const inscricao = (n: string, host = 'fcm.googleapis.com') => ({ endpoint: `https://${host}/fcm/send/${n}`, ...chaves() });
const ENV = { VAPID_PUBLIC_KEY: chaves().p256dh, VAPID_PRIVATE_KEY: randomBytes(32).toString('base64url') } as NodeJS.ProcessEnv;

function montar(opcoes: { env?: NodeJS.ProcessEnv; push?: EnviarPush; agora?: Date } = {}) {
  const enviados: { endpoint: string; lembrete: Lembrete }[] = [];
  const push: EnviarPush = opcoes.push ?? (async (a, lembrete) => { enviados.push({ endpoint: a.endpoint, lembrete }); return 'ok'; });
  const store = memoryLembretes(() => opcoes.agora ?? NOITE);
  const handler = createLembretesHandler({
    verifyToken: fakeVerify, store, config: configLembretes(opcoes.env ?? ENV), push: () => push, segredoAgendador: SEGREDO,
  });
  const chamar = async (req: Parameters<typeof makeReq>[0]) => {
    const res = makeRes();
    await handler(makeReq(req), res);
    return res;
  };
  return { store, enviados, push, chamar };
}

const so = (push: EnviarPush) => ({ push, email: null, tetoEmailDia: 0 });

afterEach(() => vi.restoreAllMocks());

describe('quando lembrar', () => {
  it('todo dia nos 3 primeiros dias fora, depois cada vez menos, e para depois de 30', () => {
    const dias = Array.from({ length: 60 }, (_, d) => d).filter(valeLembrar);
    expect(dias).toEqual([0, 1, 2, 3, 5, 7, 14, 30]);
  });

  it('o horário sai da hora de Brasília, com folga para atraso do agendador', () => {
    const as = (h: string) => horarioDaHora(new Date(`2027-01-10T${h}:59:00Z`));
    expect([as('11'), as('15'), as('22')]).toEqual(['manha', 'almoco', 'noite']);
    expect([as('10'), as('18'), as('03')]).toEqual([null, null, null]);
  });

  it('o agendamento da Vercel bate com o horário prometido ao aluno', () => {
    const { crons } = JSON.parse(readFileSync('vercel.json', 'utf8')) as { crons: { path: string; schedule: string }[] };
    expect(crons.map((c) => c.path)).toEqual(HORARIOS.map(() => '/api/lembretes'));
    expect(crons.map((c) => {
      const [min, hora, ...resto] = c.schedule.split(' ');
      expect([min, ...resto]).toEqual(['0', '*', '*', '*']); // uma vez por dia (limite do plano grátis)
      return horarioDaHora(new Date(Date.UTC(2027, 0, 10, Number(hora), 30)));
    })).toEqual(HORARIOS.map((h) => h.id));
  });
});

describe('o que o lembrete diz', () => {
  const base = { dias: 1, sequencia: 0, revisar: 0, hoje: HOJE };

  it('sequência em jogo vem primeiro e mostra o número certo', () => {
    const l = montarLembrete({ ...base, sequencia: 6, revisar: 4 });
    expect(l.tipo).toBe('sequencia');
    expect(l.titulo).toMatch(/6|dia 7/);
    expect(l.url).toBe('/hoje');
  });

  it('com revisão vencida, leva para a revisão; singular e plural certos', () => {
    expect(montarLembrete({ ...base, revisar: 1 })).toMatchObject({ tipo: 'revisao', titulo: '1 questão voltou pra revisão', url: '/revisar' });
    expect(montarLembrete({ ...base, dias: 3, revisar: 8 }).titulo).toBe('8 questões voltaram pra revisão');
  });

  it('não fala em sequência de quem já a perdeu', () => {
    for (const dias of [2, 3, 5, 7, 14, 30]) expect(montarLembrete({ ...base, dias, sequencia: 9 }).tipo).not.toBe('sequencia');
  });

  it('o último avisa que é o último', () => {
    expect(montarLembrete({ ...base, dias: 30, revisar: 5 }).corpo).toMatch(/último lembrete/);
  });

  it('todo texto cabe na notificação, varia de um dia para o outro e não promete aprovação', () => {
    const vistos = new Set<string>();
    for (const dias of [0, 1, 2, 3, 5, 7, 14, 30]) for (const sequencia of [0, 1, 12]) for (const revisar of [0, 1, 40]) for (let d = 10; d < 17; d++) {
      const l = montarLembrete({ dias, sequencia, revisar, hoje: `2027-01-${d}` });
      vistos.add(l.titulo);
      expect(l.titulo.length, l.titulo).toBeLessThanOrEqual(48);
      expect(l.corpo.length, l.corpo).toBeLessThanOrEqual(120);
      expect(`${l.titulo} ${l.corpo}`).not.toMatch(/aprovad|aprovação|garant|passe em|última chance|undefined|NaN/i);
    }
    expect(vistos.size).toBeGreaterThan(6);
  });
});

describe('envio do horário', () => {
  it('manda para quem escolheu este horário e ainda não estudou hoje', async () => {
    const { store, enviados, push } = montar();
    await store.salvar('nao-estudou', inscricao('a'), 'noite');
    await store.salvar('ja-estudou', inscricao('b'), 'noite');
    await store.salvar('de-manha', inscricao('c'), 'manha');
    store.alunos.set('nao-estudou', { sequencia: 4, ultimoDia: '2027-01-09', revisar: 0 });
    store.alunos.set('ja-estudou', { sequencia: 4, ultimoDia: HOJE, revisar: 0 });
    store.alunos.set('de-manha', { sequencia: 4, ultimoDia: '2027-01-09', revisar: 0 });
    expect(await enviarLembretes(store, so(push), NOITE)).toEqual({ horario: 'noite', push: 1, email: 0, falhas: 0, semCota: 0 });
    expect(enviados.map((e) => e.endpoint)).toEqual([expect.stringContaining('/a')]);
    expect(enviados[0]!.lembrete.titulo).toMatch(/4|dia 5/);
  });

  it('o agendador rodando duas vezes (ou ao mesmo tempo) não repete o aviso', async () => {
    const { store, enviados, push } = montar();
    await store.salvar('u1', inscricao('a'), 'noite');
    await Promise.all([enviarLembretes(store, so(push), NOITE), enviarLembretes(store, so(push), NOITE)]);
    await enviarLembretes(store, so(push), NOITE);
    expect(enviados).toHaveLength(1);
  });

  it('dois aparelhos: um aviso em cada; aparelho que sumiu é esquecido', async () => {
    const { store } = montar();
    const [a, b] = [inscricao('a'), inscricao('b')];
    await store.salvar('u1', a, 'noite');
    await store.salvar('u1', b, 'noite');
    const push = vi.fn<EnviarPush>(async (x) => (x.endpoint === a.endpoint ? 'sumiu' : 'ok'));
    expect(await enviarLembretes(store, so(push), NOITE)).toMatchObject({ push: 1 });
    expect(push).toHaveBeenCalledTimes(2);
    expect((await store.doAluno('u1'))!.endpoints).toEqual([b.endpoint]);
  });

  it('se nada chegou, o dia não conta como lembrado; falha de um aluno não para os outros', async () => {
    const { store } = montar();
    await store.salvar('u1', inscricao('quebra'), 'noite');
    await store.salvar('u2', inscricao('b'), 'noite');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const push = vi.fn<EnviarPush>(async (x) => { if (x.endpoint.endsWith('quebra')) throw new Error('rede'); return 'ok'; });
    expect(await enviarLembretes(store, so(push), NOITE)).toEqual({ horario: 'noite', push: 1, email: 0, falhas: 1, semCota: 0 });
    expect(store.enviados.map((e) => e.userId)).toEqual(['u2']);
  });

  it('fora dos horários não manda nada', async () => {
    const { store, enviados, push } = montar();
    await store.salvar('u1', inscricao('a'), 'noite');
    expect(await enviarLembretes(store, so(push), new Date('2027-01-10T06:00:00Z'))).toEqual({ horario: null, push: 0, email: 0, falhas: 0, semCota: 0 });
    expect(enviados).toEqual([]);
  });
});

describe('/api/lembretes: agendador', () => {
  it('só com o segredo certo; sem segredo configurado, ninguém dispara', async () => {
    const { store, enviados, chamar } = montar();
    await store.salvar('u1', inscricao('a'), 'noite');
    expect((await chamar({ headers: { 'user-agent': 'vercel-cron/1.0' } })).statusCode).toBe(401);
    expect((await chamar({ token: `${SEGREDO}x` })).statusCode).toBe(401);
    expect(enviados).toEqual([]);
    const ok = await chamar({ token: SEGREDO });
    expect([ok.statusCode, ok.body]).toEqual([200, { horario: 'noite', push: 1, email: 0, falhas: 0, semCota: 0 }]);

    const res = makeRes();
    await createLembretesHandler({ verifyToken: fakeVerify, store, config: configLembretes(ENV), push: () => async () => 'ok', segredoAgendador: undefined })(makeReq({ token: 'undefined' }), res);
    expect(res.statusCode).toBe(401);
  });
});

describe('/api/lembretes: aluno', () => {
  const ligar = (extra: Record<string, unknown> = {}, n = 'a') => {
    const { endpoint, p256dh, auth } = inscricao(n);
    return { inscricao: { endpoint, keys: { p256dh, auth } }, horario: 'noite', ...extra };
  };

  it('exige login em tudo', async () => {
    const { chamar } = montar();
    for (const method of ['GET', 'POST', 'PATCH', 'DELETE']) expect([method, (await chamar({ method, body: ligar() })).statusCode]).toEqual([method, 401]);
    expect((await chamar({ method: 'PUT' })).statusCode).toBe(405);
  });

  it('liga, confirma com uma notificação, muda o horário e desliga', async () => {
    const { chamar, enviados } = montar();
    const token = 'ok:u1';
    expect((await chamar({ token })).body).toEqual({ disponivel: true, emailDisponivel: false, chave: ENV.VAPID_PUBLIC_KEY, horario: null, endpoints: [], email: false });
    const corpo = ligar();
    const post = await chamar({ token, method: 'POST', body: corpo });
    expect([post.statusCode, post.body]).toEqual([200, { horario: 'noite', endpoints: [corpo.inscricao.endpoint], email: false }]);
    expect(enviados[0]!.lembrete.corpo).toContain(horario('noite').quando);
    // O mesmo aparelho de novo não repete a confirmação.
    await chamar({ token, method: 'POST', body: corpo });
    expect(enviados).toHaveLength(1);
    expect((await chamar({ token, method: 'PATCH', body: { horario: 'manha' } })).body.horario).toBe('manha');
    expect((await chamar({ token, method: 'DELETE', body: { endpoint: corpo.inscricao.endpoint } })).body).toEqual({ horario: null, endpoints: [], email: false });
  });

  it('recusa horário inválido, chave malformada e endereço que não é de serviço de notificação', async () => {
    const { chamar, store } = montar();
    const token = 'ok:u1';
    const ruins = [
      ligar({ horario: 'madrugada' }),
      { ...ligar(), inscricao: { endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'curta', auth: 'x' } } },
      { ...ligar(), inscricao: { ...ligar().inscricao, endpoint: 'https://169.254.169.254/latest' } },
      { ...ligar(), inscricao: { ...ligar().inscricao, endpoint: 'http://localhost:5432/' } },
      {},
    ];
    for (const body of ruins) expect((await chamar({ token, method: 'POST', body })).statusCode).toBe(400);
    expect(await store.doAluno('u1')).toBeNull();
    expect((await chamar({ token, method: 'PATCH', body: { horario: 'noite' } })).statusCode).toBe(404); // nada ligado
  });

  it('um aluno não vê nem desliga o aparelho de outro', async () => {
    const { chamar, store } = montar();
    const corpo = ligar();
    await chamar({ token: 'ok:u1', method: 'POST', body: corpo });
    expect((await chamar({ token: 'ok:u2' })).body.endpoints).toEqual([]);
    await chamar({ token: 'ok:u2', method: 'DELETE', body: { endpoint: corpo.inscricao.endpoint } });
    expect((await store.doAluno('u1'))!.endpoints).toHaveLength(1);
  });

  it('no mesmo aparelho com outra conta, os avisos passam para a conta nova', async () => {
    const { chamar, store } = montar();
    const corpo = ligar();
    await chamar({ token: 'ok:u1', method: 'POST', body: corpo });
    await chamar({ token: 'ok:u2', method: 'POST', body: corpo });
    expect(await store.doAluno('u1')).toBeNull();
    expect((await store.doAluno('u2'))!.endpoints).toHaveLength(1);
  });

  it('guarda no máximo 5 aparelhos por aluno (ficam os mais novos)', async () => {
    const { chamar, store } = montar();
    for (let i = 0; i < 7; i++) await chamar({ token: 'ok:u1', method: 'POST', body: ligar({}, `n${i}`) });
    const { endpoints } = (await store.doAluno('u1'))!;
    expect(endpoints).toHaveLength(5);
    expect(endpoints.some((e) => e.endsWith('n0'))).toBe(false);
  });

  it('sem as chaves na Vercel: avisa que não está disponível, não guarda nada e o agendador não quebra', async () => {
    const { chamar, store } = montar({ env: {} as NodeJS.ProcessEnv });
    expect((await chamar({ token: 'ok:u1' })).body).toEqual({ disponivel: false, emailDisponivel: false, chave: null, horario: null, endpoints: [], email: false });
    expect((await chamar({ token: 'ok:u1', method: 'POST', body: ligar() })).statusCode).toBe(503);
    expect(await store.doAluno('u1')).toBeNull();
    expect((await chamar({ token: SEGREDO })).statusCode).toBe(503);
  });
});

describe('peças', () => {
  it('endpointPermitido: só https dos serviços de notificação dos navegadores', () => {
    for (const ok of ['https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://web.push.apple.com/x', 'https://wns2-by3p.notify.windows.com/w/?token=x']) expect([ok, endpointPermitido(ok)]).toEqual([ok, true]);
    for (const nao of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.golpe.com/x', 'https://golpe.com/fcm.googleapis.com', 'https://fcm.googleapis.com:8443/x', 'https://u:p@fcm.googleapis.com/x', 'https://notify.windows.com.br/x', 'lixo']) expect([nao, endpointPermitido(nao)]).toEqual([nao, false]);
  });

  it('configLembretes: chave faltando ou malformada desliga em vez de quebrar', () => {
    expect(configLembretes(ENV)).toMatchObject({ publica: ENV.VAPID_PUBLIC_KEY, assunto: 'mailto:contato@aprovatico.com.br' });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(configLembretes({} as NodeJS.ProcessEnv)).toBeNull();
    expect(configLembretes({ ...ENV, VAPID_PRIVATE_KEY: 'abc' })).toBeNull();
  });
});
