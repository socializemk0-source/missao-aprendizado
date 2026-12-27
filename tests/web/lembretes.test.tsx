// @vitest-environment jsdom
// Lembretes na tela: convite no fim da sessão, cartão no Perfil e saída da
// conta, contra a rota de verdade. O navegador (permissão, inscrição) é simulado.
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createECDH, randomBytes } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGameHandler } from '../../api/game';
import { createLembretesHandler } from '../../api/lembretes';
import { QUESTOES } from '../../content/trilha';
import { memoryGameStore } from '../../server/game-memory';
import { configEmail } from '../../server/lembretes-email';
import { configLembretes, memoryLembretes } from '../../server/lembretes';
import { esquecerAparelhoAoSair } from '../../src/lib/lembretes';
import { fakeVerify } from '../server/helpers';
import { bridgeApi } from './api-bridge';
import { fakeSupabase, me, renderAt, session } from './render';

const tokenSession = { ...session, access_token: 'ok:u1' } as typeof session;
const signedIn = { status: 'signedIn' as const, session: tokenSession, me };
const ponto = () => createECDH('prime256v1').generateKeys().toString('base64url');
const ENV = { VAPID_PUBLIC_KEY: ponto(), VAPID_PRIVATE_KEY: randomBytes(32).toString('base64url') } as NodeJS.ProcessEnv;
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/este-aparelho';

function navegador(resposta: NotificationPermission = 'granted') {
  let sub: { endpoint: string; options: object; toJSON: () => object; unsubscribe: () => Promise<boolean> } | null = null;
  const pushManager = {
    getSubscription: vi.fn(async () => sub),
    subscribe: vi.fn(async () => {
      const keys = { p256dh: ponto(), auth: randomBytes(16).toString('base64url') };
      sub = { endpoint: ENDPOINT, options: {}, toJSON: () => ({ endpoint: ENDPOINT, keys }), unsubscribe: async () => { sub = null; return true; } };
      return sub;
    }),
  };
  const Notification = { permission: 'default' as NotificationPermission, requestPermission: vi.fn(async () => (Notification.permission = resposta)) };
  vi.stubGlobal('Notification', Notification);
  vi.stubGlobal('PushManager', class {});
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { getRegistration: async () => ({ pushManager, waiting: null }) } });
  return { pushManager, Notification };
}

const RESEND = configEmail({ RESEND_API_KEY: 're_teste_123456789' } as NodeJS.ProcessEnv);
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1';

function setup(env = ENV, comEmail = false) {
  const store = memoryLembretes();
  fakeSupabase({ getSession: async () => ({ data: { session: tokenSession } }) });
  const { calls } = bridgeApi({
    '/api/game': createGameHandler({ verifyToken: fakeVerify, store: memoryGameStore({ plan: () => 'free', names: { u1: 'Maria' } }) }),
    '/api/lembretes': createLembretesHandler({ verifyToken: fakeVerify, store, config: configLembretes(env), push: () => async () => 'ok', configEmail: comEmail ? RESEND : null, segredoAgendador: 'x' }),
  });
  return { store, calls };
}

async function terminarFase(user: ReturnType<typeof userEvent.setup>) {
  renderAt('/fase/fase-01-1', signedIn, { progress: true });
  for (let i = 0; i < 4; i++) {
    const texto = (await screen.findByRole('heading', { level: 2 })).textContent;
    await user.click(screen.getAllByRole('radio')[QUESTOES.find((x) => x.enunciado === texto)!.correta]!);
    await user.click(screen.getByRole('button', { name: 'Verificar' }));
    await user.click(await screen.findByRole('button', { name: 'Continuar' }));
  }
  await screen.findByText('1 dia de sequência');
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (navigator as unknown as Record<string, unknown>).serviceWorker;
});

describe('convite no fim da sessão', () => {
  it('só pede permissão depois do toque; aceitou, fica ligado para a noite', async () => {
    const { Notification } = navegador();
    const { store } = setup();
    const user = userEvent.setup();
    await terminarFase(user);
    const botao = await screen.findByRole('button', { name: 'Quero o lembrete' });
    expect(Notification.requestPermission).not.toHaveBeenCalled();
    await user.click(botao);
    expect(await screen.findByText(/Combinado! Te chamo entre 19h e 20h/)).toBeInTheDocument();
    expect(await store.doAluno('u1')).toEqual({ horario: 'noite', endpoints: [ENDPOINT], email: false });
  });

  it('"Agora não" some e não volta na próxima sessão', async () => {
    navegador();
    setup();
    const user = userEvent.setup();
    await terminarFase(user);
    await user.click(await screen.findByRole('button', { name: 'Agora não' }));
    expect(screen.queryByText('Quer que eu te chame amanhã?')).toBeNull();
    cleanup();
    setup();
    await terminarFase(user);
    await screen.findByText('Próximo item');
    expect(screen.queryByText('Quer que eu te chame amanhã?')).toBeNull();
  });

  it('negou a permissão: respeita, sem insistir', async () => {
    navegador('denied');
    const { store } = setup();
    const user = userEvent.setup();
    await terminarFase(user);
    await user.click(await screen.findByRole('button', { name: 'Quero o lembrete' }));
    expect(await screen.findByText(/Sem problema, não vou te chamar/)).toBeInTheDocument();
    expect(await store.doAluno('u1')).toBeNull();
  });

  it('navegador que não responde: em 20 s mostra o erro e deixa tentar de novo', async () => {
    const { pushManager } = navegador();
    setup();
    const user = userEvent.setup();
    await terminarFase(user);
    const botao = await screen.findByRole('button', { name: 'Quero o lembrete' });
    pushManager.subscribe.mockImplementation(() => new Promise(() => {}));
    const original = globalThis.setTimeout;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) => original(fn, ms === 20_000 ? 0 : ms)) as typeof setTimeout);
    await user.click(botao);
    expect(await screen.findByText(/não conseguiu ligar as notificações/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Quero o lembrete' })).toBeEnabled();
  });

  it('servidor sem os lembretes, ou navegador sem suporte: o convite não aparece', async () => {
    navegador();
    setup({} as NodeJS.ProcessEnv);
    const user = userEvent.setup();
    await terminarFase(user);
    await screen.findByText('Próximo item');
    expect(screen.queryByText('Quer que eu te chame amanhã?')).toBeNull();
  });
});

describe('cartão no Perfil', () => {
  it('escolhe o horário, liga, troca o horário e desliga', async () => {
    const { pushManager } = navegador();
    const { store } = setup();
    const user = userEvent.setup();
    renderAt('/perfil', signedIn);
    await user.click(await screen.findByRole('radio', { name: 'De manhã' }));
    await user.click(screen.getByRole('button', { name: 'Ligar a notificação' }));
    expect(await screen.findByText(/Ligado neste aparelho.*entre 8h e 9h/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'No almoço' }));
    await waitFor(async () => expect((await store.doAluno('u1'))!.horario).toBe('almoco'));
    await user.click(await screen.findByRole('button', { name: 'Desligar neste aparelho' }));
    expect(await screen.findByRole('button', { name: 'Ligar a notificação' })).toBeInTheDocument();
    expect(await store.doAluno('u1')).toBeNull();
    expect(await pushManager.getSubscription()).toBeNull();
  });

  it('bloqueado no navegador: diz como liberar; iPhone sem o app: manda instalar', async () => {
    navegador().Notification.permission = 'denied';
    setup();
    renderAt('/perfil', signedIn);
    expect(await screen.findByText(/estão bloqueadas neste aparelho/)).toBeInTheDocument();
    cleanup();
    vi.unstubAllGlobals();
    delete (navigator as unknown as Record<string, unknown>).serviceWorker;
    setup();
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE);
    renderAt('/perfil', signedIn);
    expect(await screen.findByText(/a notificação só chega com o app na Tela de Início/)).toBeInTheDocument();
  });

  it('inscrição de outra conta neste navegador não aparece como ligada', async () => {
    const { pushManager } = navegador();
    const { store } = setup();
    await pushManager.subscribe();
    await store.salvar('outra-pessoa', { endpoint: ENDPOINT, p256dh: 'p', auth: 'a' }, 'noite');
    renderAt('/perfil', signedIn);
    expect(await screen.findByRole('button', { name: 'Ligar a notificação' })).toBeInTheDocument();
  });
});

describe('sair da conta', () => {
  it('este aparelho deixa de receber os avisos; sem inscrição, nem chama a rota; erro não impede a saída', async () => {
    const { pushManager } = navegador();
    const { store, calls } = setup();
    await esquecerAparelhoAoSair();
    expect(calls).toEqual([]);
    await pushManager.subscribe();
    await store.salvar('u1', { endpoint: ENDPOINT, p256dh: 'p', auth: 'a' }, 'noite');
    await esquecerAparelhoAoSair();
    expect(await store.doAluno('u1')).toBeNull();
    expect(await pushManager.getSubscription()).toBeNull();
    await pushManager.subscribe();
    vi.stubGlobal('fetch', async () => { throw new TypeError('sem internet'); });
    await esquecerAparelhoAoSair();
    expect(await pushManager.getSubscription()).toBeNull();
  });
});

describe('por e-mail', () => {
  const ligado = { horario: 'noite', endpoints: [], email: true };

  it('iPhone sem o app: o convite oferece o e-mail, com o endereço da conta', async () => {
    const { store } = setup(ENV, true);
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE);
    const user = userEvent.setup();
    await terminarFase(user);
    expect(await screen.findByText(/maria@teste\.dev/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Por e-mail' }));
    expect(await screen.findByText(/Combinado! Te mando um e-mail entre 19h e 20h/)).toBeInTheDocument();
    expect(await store.doAluno('u1')).toEqual(ligado);
    // Já ligado: o convite não volta.
    cleanup();
    await setup(ENV, true).store.ligarEmail('u1', 'maria@teste.dev', 'noite');
    await terminarFase(user);
    await screen.findByText('Próximo item');
    expect(screen.queryByText('Quer que eu te chame amanhã?')).toBeNull();
  });

  it('negou a notificação: oferece o e-mail uma vez, e nada é ligado sem o toque', async () => {
    navegador('denied');
    const { store } = setup(ENV, true);
    const user = userEvent.setup();
    await terminarFase(user);
    await user.click(await screen.findByRole('button', { name: 'Quero o lembrete' }));
    expect(await screen.findByRole('button', { name: 'Por e-mail' })).toBeInTheDocument();
    expect(await store.doAluno('u1')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Agora não' }));
    expect(screen.queryByRole('button', { name: 'Por e-mail' })).toBeNull();
  });

  it('Perfil: liga e desliga o e-mail sem mexer na notificação, e troca o horário', async () => {
    navegador();
    const { store } = setup(ENV, true);
    const user = userEvent.setup();
    renderAt('/perfil', signedIn);
    const chave = await screen.findByRole('checkbox', { name: /Lembrete por e-mail/ });
    expect(chave).not.toBeChecked();
    expect(screen.getByText(/Vai para maria@teste\.dev/)).toBeInTheDocument();
    await user.click(chave);
    expect(await screen.findByText(/Ligado por e-mail.*entre 19h e 20h/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'De manhã' }));
    await waitFor(async () => expect(await store.doAluno('u1')).toEqual({ ...ligado, horario: 'manha' }));
    await user.click(screen.getByRole('button', { name: 'Ligar a notificação' }));
    await screen.findByRole('button', { name: 'Desligar neste aparelho' });
    await waitFor(() => expect(chave).toBeEnabled());
    await user.click(chave);
    await waitFor(async () => expect(await store.doAluno('u1')).toEqual({ horario: 'manha', endpoints: [ENDPOINT], email: false }));
  });

  it('só o e-mail disponível no servidor: o cartão aparece sem a parte da notificação', async () => {
    navegador();
    setup({} as NodeJS.ProcessEnv, true);
    renderAt('/perfil', signedIn);
    expect(await screen.findByRole('checkbox', { name: /Lembrete por e-mail/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ligar/ })).toBeNull();
  });
});

describe('/sair-do-lembrete', () => {
  it('sem login: só desliga depois do toque, e o código some do endereço', async () => {
    const { store, calls } = setup(ENV, true);
    fakeSupabase();
    await store.ligarEmail('u1', 'maria@teste.dev', 'noite');
    const { sair } = (await store.candidatos('noite', '2000-01-01', '', 1))[0]!.email!;
    const { router } = renderAt(`/sair-do-lembrete#${sair}`, { status: 'signedOut' });
    const botao = await screen.findByRole('button', { name: 'Desligar o lembrete' });
    expect(calls).toEqual([]);
    await waitFor(() => expect(router.state.location.hash).toBe(''));
    await userEvent.click(botao);
    expect(await screen.findByRole('heading', { name: 'Lembrete desligado' })).toBeInTheDocument();
    expect(await store.doAluno('u1')).toBeNull();
  });

  it('link incompleto: explica e leva ao Perfil', async () => {
    renderAt('/sair-do-lembrete#cortado', { status: 'signedOut' });
    expect(await screen.findByText(/link está incompleto/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Desligar pelo Perfil' })).toHaveAttribute('href', '/perfil#lembretes');
  });
});
