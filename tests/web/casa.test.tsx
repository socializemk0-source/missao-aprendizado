// @vitest-environment jsdom
// Casa do Tico pela tela, contra o /api/game de verdade (store em memória):
// itens liberados por conquista, escolher o lugar, mover e guardar na caixa.
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { createGameHandler } from '../../api/game';
import { memoryGameStore } from '../../server/game-memory';
import { ITENS_CASA, QUARTO_COMPLETO, VISUAIS, itemCasa, lerPos } from '../../shared/casa';
import { desenho, urlMovel, urlVisual } from '../../src/casa/arte';
import { alcance, bloco, ocupadas, profundidade, type Bloco } from '../../src/casa/geometria';
import { fakeVerify } from '../server/helpers';
import { bridgeApi } from './api-bridge';
import { fakeSupabase, me, renderAt, session } from './render';

const tokenSession = { ...session, access_token: 'ok:u1' } as typeof session;
const signedIn = { status: 'signedIn' as const, session: tokenSession, me };

function setup() {
  const store = memoryGameStore();
  fakeSupabase({ getSession: async () => ({ data: { session: tokenSession } }) });
  bridgeApi({ '/api/game': createGameHandler({ verifyToken: fakeVerify, store }) });
  return store;
}

afterEach(() => { cleanup(); localStorage.clear(); });

describe('Casa do Tico', () => {
  it('mostra o quarto com o Tico, o próximo item e as conquistas com os prêmios', async () => {
    setup();
    renderAt('/casa', signedIn, { progress: true });
    const quarto = await screen.findByRole('group', { name: 'Quarto do Tico' });
    expect(within(quarto).getByRole('button', { name: 'Conversar com o Tico' })).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Próximo item do quarto' })).toHaveTextContent('Escrivaninha');
    const lista = screen.getByRole('list', { name: 'Conquistas' });
    expect(within(lista).getByText('Primeiro passo').closest('li')).toHaveTextContent('Ganha: Cadeira de estudo');
    await userEvent.setup().click(screen.getByRole('button', { name: /Treino/ }));
    expect(within(lista).queryByText('Primeiro passo')).toBeNull();
  });

  it('tocar no Tico faz ele falar', async () => {
    setup();
    renderAt('/casa', signedIn, { progress: true });
    const tico = await screen.findByRole('button', { name: 'Conversar com o Tico' });
    await userEvent.setup().click(tico);
    expect(document.querySelector('.q-fala')?.textContent).toBeTruthy();
  });

  it('decorar: guarda na caixa, põe de volta e tudo fica salvo no servidor', async () => {
    const store = setup();
    const salvo = () => store.withUser('u1', (tx) => tx.casa());
    const user = userEvent.setup();
    renderAt('/casa', signedIn, { progress: true });
    await user.click(await screen.findByRole('button', { name: 'Decorar' }));
    const quarto = screen.getByRole('group', { name: 'Quarto do Tico' });
    const caixa = screen.getByRole('list', { name: 'Seus itens' });
    await user.click(within(caixa).getByRole('button', { name: /Cama/ }));
    await user.click(screen.getByRole('button', { name: 'Guardar na caixa' }));
    expect(within(quarto).queryByRole('button', { name: 'Cama' })).toBeNull();
    await waitFor(async () => expect(await salvo()).toMatchObject({ cama: 'caixa' }));
    await user.click(within(caixa).getByRole('button', { name: /Cama.*Na caixa/ }));
    expect(within(quarto).getByRole('button', { name: 'Cama' })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(async () => expect(await salvo()).toMatchObject({ cama: 'c:14:18:0' }));
  });

  it('decorar pelo teclado: a seta muda de lugar, R gira, e lugar ocupado avisa sem salvar', async () => {
    const store = setup();
    const salvo = () => store.withUser('u1', (tx) => tx.casa());
    const user = userEvent.setup();
    renderAt('/casa?decorar=1', signedIn, { progress: true });
    const caixote = await screen.findByRole('button', { name: 'Caixa da mudança' });
    caixote.focus();
    await user.keyboard('{ArrowDown}');
    await waitFor(async () => expect(await salvo()).toMatchObject({ caixote: 'c:7:6:0' }));
    await user.keyboard('r');
    await waitFor(async () => expect(await salvo()).toMatchObject({ caixote: 'c:7:6:1' }));
    // Encosta na cama (x a partir de 14, y a partir de 18) e tenta passar por cima.
    await user.keyboard('{ArrowRight>9/}{ArrowDown>5/}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Já tem algo aqui: Cama.');
    expect(await salvo()).toMatchObject({ caixote: 'c:7:15:1' });
  });

  it('piso e parede: usa os liberados; o bloqueado mostra como liberar', async () => {
    const store = setup();
    await store.withUser('u1', async (tx) => {
      for (let i = 0; i < 10; i++) await tx.saveQuestionState({ questionId: `q${i}`, everCorrect: false, lastCorrect: false, timesWrong: 1, timesRight: 0, reviewStage: 0, reviewDue: null, lastAnsweredAt: null });
    });
    const user = userEvent.setup();
    renderAt('/casa?decorar=1', signedIn, { progress: true });
    await user.click(await screen.findByRole('tab', { name: 'Piso e parede' }));
    expect(screen.getByRole('button', { name: /Tijolinho Faça 90% ou mais em um simulado/ })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Madeira clara' }));
    await waitFor(async () => expect(await store.withUser('u1', (tx) => tx.casa())).toMatchObject({ _piso: 'piso-claro' }));
  });

  it('conquista nova: festa com o prêmio, uma vez só', async () => {
    const store = setup();
    localStorage.setItem('aprova-tico:conquistas-vistas:u1', JSON.stringify(['casa-nova']));
    await store.withUser('u1', (tx) => tx.completePhase('fase-01-1', '2026-10-19'));
    const { unmount } = renderAt('/casa', signedIn, { progress: true });
    const festa = await screen.findByRole('dialog', { name: 'Primeiro passo' });
    expect(festa).toHaveTextContent('Chegou no quarto: Cadeira de estudo');
    expect(within(festa).getByRole('link', { name: 'Ver no quarto' })).toHaveAttribute('href', '/casa?item=cadeira');
    await userEvent.setup().click(within(festa).getByRole('button', { name: 'Continuar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    unmount();
    renderAt('/casa', signedIn, { progress: true });
    await screen.findByRole('list', { name: 'Conquistas' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a casa aparece no menu e na tela de conquistas', async () => {
    setup();
    renderAt('/conquistas', signedIn, { progress: true });
    expect(screen.getAllByRole('link', { name: /Casa do Tico/ })[0]).toHaveAttribute('href', '/casa');
  });
});

describe('desenho do quarto', () => {
  it('todo item e todo visual tem as imagens; quem está na frente é desenhado depois', () => {
    for (const i of ITENS_CASA) for (const g of i.lugar === 'chao' ? [0, 1, 2, 3] : [0, 1]) {
      expect(desenho(i.id, g), `${i.id}_${g}`).toBeDefined();
      expect(existsSync(`public${urlMovel(i.id, g)}`), urlMovel(i.id, g)).toBe(true);
    }
    for (const x of VISUAIS) for (const mini of [false, true]) expect(existsSync(`public${urlVisual(x.id, mini)}`), x.id).toBe(true);
    const b = (id: string) => [id, bloco(itemCasa(id)!, lerPos(QUARTO_COMPLETO[id]!)!, QUARTO_COMPLETO)] as [string, Bloco];
    const ordem = profundidade(['sofa', 'mesa', 'trofeu', 'poltrona', 'cama', 'escrivaninha', 'cacto', 'cadeira'].map(b));
    const depois = (x: string, y: string) => expect(ordem.get(x)!, `${x} na frente de ${y}`).toBeGreaterThan(ordem.get(y)!);
    depois('sofa', 'mesa'); depois('trofeu', 'mesa'); depois('mesa', 'poltrona'); depois('cacto', 'escrivaninha'); depois('cadeira', 'escrivaninha');
  });

  it('o Tico desvia dos móveis: o caminho nunca pisa num lugar ocupado', () => {
    const nao = ocupadas(QUARTO_COMPLETO);
    const mapa = alcance({ x: 11, y: 10 }, nao);
    expect(mapa.lugares.length).toBeGreaterThan(30);
    for (const l of mapa.lugares) {
      let antes = { x: 11, y: 10 };
      for (const c of mapa.caminho(l)) {
        expect(nao.has(c.x * 23 + c.y)).toBe(false);
        expect(Math.abs(c.x - antes.x) + Math.abs(c.y - antes.y)).toBe(1);
        antes = c;
      }
    }
  });
});
