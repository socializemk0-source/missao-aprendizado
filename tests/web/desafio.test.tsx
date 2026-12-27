// @vitest-environment jsdom
// Desafio do Tico na página inicial: 4 questões do dia sem cadastro, corrigidas
// pelo /api/desafio de verdade; placar, sequência de dias no aparelho e o
// convite para criar a conta no fim.
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDesafioHandler } from '../../api/desafio';
import { questao } from '../../content/trilha';
import { desafioDoDia, diaAnterior } from '../../server/desafio';
import { track } from '../../src/lib/marketing';
import { CHAVE_DESAFIO } from '../../src/lib/desafio';
import { LIVROS } from '../../src/pages/landing/Subida';
import { bridgeApi } from './api-bridge';
import { me, renderAt, session } from './render';

vi.mock('../../src/lib/marketing', () => ({ track: vi.fn(() => 'evt-1') }));
const rastreio = vi.mocked(track);

const DIA = '2026-10-25';
const AGORA = Date.parse(`${DIA}T15:00:00Z`);
const hoje = desafioDoDia(DIA);
const certa = (i: number) => questao(hoje.questoes[i]!.id)!.correta;
const errada = (i: number) => (certa(i) + 1) % hoje.questoes[i]!.alternativas.length;

let ligar: () => ReturnType<typeof bridgeApi>;
beforeEach(() => {
  rastreio.mockClear();
  localStorage.clear();
  ligar = () => bridgeApi({ '/api/desafio': createDesafioHandler({ now: () => AGORA }) });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// O GET responde; o POST (correção) cai.
function falharNoPost() {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => (init?.method === 'POST'
    ? new Response('{}', { status: 500 }) : new Response(JSON.stringify(hoje), { status: 200 })));
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock };
}
const opcoes = () => within(screen.getByRole('group', { name: 'Alternativas' })).getAllByRole('button');
const tico = () => screen.getByRole('img', { name: /^Tico (espera|está|chegou)/ });

// Um toque na alternativa já responde: não há botão de conferir.
async function marcar(i: number, escolha: number) {
  await screen.findByRole('heading', { name: hoje.questoes[i]!.enunciado });
  await userEvent.click(opcoes()[escolha]!);
  await screen.findByText(questao(hoje.questoes[i]!.id)!.explicacao);
}
async function responder(i: number, escolha: number) {
  await marcar(i, escolha);
  await userEvent.click(screen.getByRole('button', { name: i < 3 ? `Próxima: ${hoje.questoes[i + 1]!.disciplinaNome}` : 'Ver como fui' }));
}

describe('Desafio do Tico na página inicial', () => {
  it('mostra a matéria, a 1ª questão e o Tico no pé da pilha; não tem botão de conferir', async () => {
    ligar();
    renderAt('/', { status: 'signedOut' });
    expect(await screen.findByRole('heading', { name: hoje.questoes[0]!.enunciado })).toBeInTheDocument();
    const cartao = within(document.querySelector<HTMLElement>('.desafio')!);
    expect(cartao.getByText(hoje.questoes[0]!.disciplinaNome)).toBeInTheDocument();
    expect(cartao.getByText('1 de 4')).toBeInTheDocument();
    expect(opcoes()).toHaveLength(hoje.questoes[0]!.alternativas.length);
    expect(tico()).toHaveAccessibleName('Tico espera na grama, no pé da pilha');
    expect(screen.queryByRole('button', { name: 'Conferir resposta' })).toBeNull();
  });

  it('errou: mostra a certa e a explicação, o Tico sobe do mesmo jeito e explica; não dá para trocar a resposta', async () => {
    const { calls } = ligar();
    renderAt('/', { status: 'signedOut' });
    await marcar(0, errada(0));
    const q = hoje.questoes[0]!;
    const gabarito = q.alternativas.length === 2 ? `O gabarito é ${q.alternativas[certa(0)]}` : `A certa é a letra ${String.fromCharCode(65 + certa(0))}`;
    const feedback = within(document.querySelector<HTMLElement>('.desafio')!).getByRole('status');
    expect(feedback).toHaveTextContent(gabarito);
    expect(feedback).toHaveTextContent(questao(q.id)!.explicacao);
    expect(tico()).toHaveAccessibleName('Tico está em cima do livro de Português');
    expect(tico()).toHaveAttribute('data-pose', 'explica');
    await userEvent.click(opcoes()[certa(0)]!);
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);
  });

  it('a ordem das matérias do desafio é a ordem dos livros da pilha, todos os dias', () => {
    for (let d = 0; d < 40; d++) {
      const dia = new Date(Date.parse(`${DIA}T00:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10);
      const qs = desafioDoDia(dia).questoes;
      expect(qs.map((q) => q.disciplina).slice(0, 3)).toEqual(['portugues', 'rlm', 'informatica']);
      expect(['constitucional', 'administrativo']).toContain(qs[3]!.disciplina);
      expect(qs).toHaveLength(LIVROS.length);
    }
  });

  it('servidor falhou na hora de conferir: avisa e deixa tentar de novo, sem o Tico subir', async () => {
    const { fetchMock } = falharNoPost();
    renderAt('/', { status: 'signedOut' });
    await screen.findByRole('heading', { name: hoje.questoes[0]!.enunciado });
    await userEvent.click(opcoes()[0]!);
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível');
    expect(tico()).toHaveAccessibleName('Tico espera na grama, no pé da pilha');
    await userEvent.click(opcoes()[0]!);
    expect(fetchMock.mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === 'POST')).toHaveLength(2);
  });

  it('4 respondidas: resultado, 1 dia seguido e convite para criar a conta', async () => {
    const { calls } = ligar();
    renderAt('/', { status: 'signedOut' });
    await responder(0, certa(0));
    await responder(1, errada(1));
    await responder(2, certa(2));
    await responder(3, certa(3));
    expect(await screen.findByRole('heading', { name: 'Chegou na bandeira!' })).toBeInTheDocument();
    expect(screen.getByText('Você acertou 3 de 4.')).toBeInTheDocument();
    expect(screen.getByText('1 dia seguido')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Seu placar de hoje' })).getAllByRole('listitem').map((l) => l.textContent)).toEqual(
      hoje.questoes.map((q, i) => `${q.disciplinaNome}${i === 1 ? 'Errou' : 'Acertou'}`));
    expect(tico()).toHaveAccessibleName('Tico chegou ao alto, ao lado da bandeira');
    expect(screen.getByRole('link', { name: 'Criar conta grátis e seguir na trilha' })).toHaveAttribute('href', '/cadastro');
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(4);
  });

  it('voltou à página no mesmo dia: continua de onde parou, sem responder de novo', async () => {
    ligar();
    const primeira = renderAt('/', { status: 'signedOut' });
    await responder(0, certa(0));
    primeira.unmount();
    renderAt('/', { status: 'signedOut' });
    expect(await screen.findByRole('heading', { name: hoje.questoes[1]!.enunciado })).toBeInTheDocument();
    expect(tico()).toHaveAccessibleName('Tico está em cima do livro de Português');
    expect(screen.getByRole('heading', { name: 'Faltam 3 questões até a bandeira.' })).toBeInTheDocument();
  });

  it('jogou ontem também: a sequência sobe; pulou um dia: recomeça', async () => {
    localStorage.setItem(CHAVE_DESAFIO, JSON.stringify({ dia: diaAnterior(DIA), respostas: {}, ultimoDia: diaAnterior(DIA), sequencia: 4 }));
    ligar();
    const r = renderAt('/', { status: 'signedOut' });
    for (let i = 0; i < 4; i++) await responder(i, certa(i));
    expect(await screen.findByText('5 dias seguidos')).toBeInTheDocument();
    expect(screen.getByText('Você acertou as quatro.')).toBeInTheDocument();
    r.unmount();

    localStorage.setItem(CHAVE_DESAFIO, JSON.stringify({ dia: '2026-10-20', respostas: {}, ultimoDia: '2026-10-20', sequencia: 9 }));
    renderAt('/', { status: 'signedOut' });
    for (let i = 0; i < 4; i++) await responder(i, certa(i));
    expect(await screen.findByText('1 dia seguido')).toBeInTheDocument();
  });

  it('logado: o fim leva para o estudo do dia', async () => {
    ligar();
    renderAt('/', { status: 'signedIn', session, me });
    for (let i = 0; i < 4; i++) await responder(i, certa(i));
    await screen.findByRole('heading', { name: 'Chegou na bandeira!' });
    const card = within(document.querySelector<HTMLElement>('.desafio')!);
    expect(card.getByRole('link', { name: 'Continuar estudando' })).toHaveAttribute('href', '/hoje');
    expect(card.queryByRole('link', { name: 'Criar conta grátis e seguir na trilha' })).toBeNull();
  });

  it('servidor fora do ar: aparece a questão de demonstração no lugar', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 503 })));
    renderAt('/', { status: 'signedOut' });
    expect(await screen.findByRole('heading', { name: /acertou 30/ })).toBeInTheDocument();
  });

  it('manda os eventos de cada resposta e do fim do desafio', async () => {
    ligar();
    renderAt('/', { status: 'signedOut' });
    await responder(0, errada(0));
    expect(rastreio).toHaveBeenCalledWith('at_daily_challenge_answered',
      { challenge: hoje.numero, question: 1, discipline: hoje.questoes[0]!.disciplina, correct: false }, { proprio: true });
    for (let i = 1; i < 4; i++) await responder(i, certa(i));
    await waitFor(() => expect(rastreio).toHaveBeenCalledWith('at_daily_challenge_completed', { challenge: hoje.numero, score: 3, streak: 1 }, { proprio: true }));
  });

  it('compartilhar: manda o placar em quadradinhos, a nota, a sequência e o link do desafio', async () => {
    const share = vi.fn(async () => {});
    vi.stubGlobal('navigator', { ...navigator, share });
    ligar();
    renderAt('/', { status: 'signedOut' });
    await responder(0, certa(0));
    await responder(1, errada(1));
    await responder(2, certa(2));
    await responder(3, certa(3));
    await userEvent.click(await screen.findByRole('button', { name: 'Compartilhar resultado' }));
    const { text } = (share.mock.calls[0] as unknown as [{ text: string }])[0];
    expect(text).toContain(`Desafio do Tico nº ${hoje.numero}: 3/4`);
    expect(text).toContain('🟩🟥🟩🟩');
    expect(text).toContain('🔥 1 dia seguido');
    expect(text).toContain(`${window.location.origin}/?utm_source=desafio&utm_medium=compartilhar#desafio`);
    expect(rastreio).toHaveBeenCalledWith('at_daily_challenge_shared', { challenge: hoje.numero, method: 'share' }, { proprio: true });
  });

  it('sem o compartilhar do celular: copia o texto e avisa', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { ...navigator, share: undefined, clipboard: { writeText } });
    ligar();
    renderAt('/', { status: 'signedOut' });
    for (let i = 0; i < 4; i++) await responder(i, certa(i));
    await userEvent.click(await screen.findByRole('button', { name: 'Compartilhar resultado' }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('🟩🟩🟩🟩'));
    expect(await screen.findByText('Copiado! Agora é só colar no WhatsApp ou no Instagram.')).toBeInTheDocument();
    expect(rastreio).toHaveBeenCalledWith('at_daily_challenge_shared', { challenge: hoje.numero, method: 'copiar' }, { proprio: true });
  });

  it('botão do WhatsApp já leva o texto pronto', async () => {
    ligar();
    renderAt('/', { status: 'signedOut' });
    for (let i = 0; i < 4; i++) await responder(i, certa(i));
    const zap = await screen.findByRole('link', { name: 'Mandar no WhatsApp' });
    const href = zap.getAttribute('href')!;
    expect(href.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(href.slice('https://wa.me/?text='.length))).toContain(`Desafio do Tico nº ${hoje.numero}: 4/4`);
    expect(zap).toHaveAttribute('target', '_blank');
    expect(zap).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('o Tico reage: acena no começo, explica no erro, comemora no alto', async () => {
    ligar();
    renderAt('/', { status: 'signedOut' });
    await screen.findByRole('heading', { name: hoje.questoes[0]!.enunciado });
    expect(tico()).toHaveAttribute('data-pose', 'aceno');
    await responder(0, certa(0));
    expect(tico()).toHaveAttribute('data-pose', 'parado');
    await responder(1, errada(1));
    expect(tico()).toHaveAttribute('data-pose', 'explica');
    await responder(2, certa(2));
    await responder(3, certa(3));
    expect(tico()).toHaveAttribute('data-pose', 'festa');
  });

  it('próxima questão: o foco vai para ela e, se a ilha saiu da tela, a página volta até o Tico', async () => {
    const rolar = vi.fn();
    Element.prototype.scrollIntoView = function (this: Element) { rolar(this.className); };
    ligar();
    renderAt('/', { status: 'signedOut' });
    await responder(0, certa(0));
    expect(screen.getByRole('heading', { name: hoje.questoes[1]!.enunciado })).toHaveFocus();
    expect(rolar).not.toHaveBeenCalled(); // a ilha está na tela: não mexe na rolagem
    document.querySelector('.ini-ilha')!.getBoundingClientRect = () => ({ top: -200 }) as DOMRect;
    await responder(1, certa(1));
    expect(rolar).toHaveBeenCalledWith('ini-ilha');
  });
});
