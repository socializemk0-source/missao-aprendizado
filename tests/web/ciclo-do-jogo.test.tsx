// @vitest-environment jsdom
// O que acontece quando a sessão termina: próxima fase, sequência, missões, baú
// e próximo item do quarto. Contra o motor de verdade.
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { createGameHandler } from '../../api/game';
import { QUESTOES, fase } from '../../content/trilha';
import { answer as responder } from '../../server/game';
import { memoryGameStore } from '../../server/game-memory';
import { fakeVerify } from '../server/helpers';
import { bridgeApi } from './api-bridge';
import { fakeSupabase, me, renderAt, session } from './render';

const tokenSession = { ...session, access_token: 'ok:u1' } as typeof session;
const signedIn = { status: 'signedIn' as const, session: tokenSession, me };

function setup() {
  const store = memoryGameStore({ plan: () => 'free', names: { u1: 'Maria' } });
  fakeSupabase({ getSession: async () => ({ data: { session: tokenSession } }) });
  bridgeApi({ '/api/game': createGameHandler({ verifyToken: fakeVerify, store }) });
  return store;
}

async function acertarTudo(user: ReturnType<typeof userEvent.setup>, n: number) {
  for (let i = 0; i < n; i++) {
    const texto = (await screen.findByRole('heading', { level: 2 })).textContent;
    const q = QUESTOES.find((x) => x.enunciado === texto)!;
    await user.click(screen.getAllByRole('radio')[q.correta]!);
    await user.click(screen.getByRole('button', { name: 'Verificar' }));
    await user.click(await screen.findByRole('button', { name: 'Continuar' }));
  }
}

afterEach(cleanup);

describe('fim da sessão', () => {
  it('fase concluída: mostra o dia da sequência, as missões e leva direto para a próxima fase', async () => {
    setup();
    const user = userEvent.setup();
    const { router } = renderAt('/fase/fase-01-1', signedIn, { progress: true });
    await screen.findByRole('heading', { name: 'Acentuação gráfica' });
    await acertarTudo(user, 4);
    expect(await screen.findByText('1 dia de sequência')).toBeInTheDocument();
    expect(await screen.findByRole('progressbar', { name: 'Acerte 7 questões: 4 de 7' })).toBeInTheDocument();
    expect(await screen.findByText('Próximo item')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: `Próxima fase: ${fase('fase-01-2')!.titulo}` }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/fase/fase-01-2'));
    expect(await screen.findByRole('heading', { level: 1, name: fase('fase-01-2')!.titulo })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Verificar' })).toBeDisabled();
  });

  it('segunda sessão do dia não repete a sequência; missão pronta é resgatada ali e o baú abre', async () => {
    const store = setup();
    for (const id of fase('fase-01-1')!.questoes) {
      await responder(store, 'u1', { questionId: id, choice: QUESTOES.find((q) => q.id === id)!.correta, mode: 'trilha' });
    }
    const user = userEvent.setup();
    renderAt('/fase/fase-01-2', signedIn, { progress: true });
    await acertarTudo(user, 4);
    const missao = (await screen.findByText('Acerte 7 questões')).closest('li')!;
    expect(screen.queryByText(/de sequência$/)).toBeNull();
    await user.click(within(missao).getByRole('button', { name: 'Resgatar +20 XP' }));
    expect(await within(missao).findByText('+20 XP ✓')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Abrir o baú do dia' }));
    expect(await screen.findByText(/^\+(20|25|30|40|60) XP no baú!$/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Abrir o baú do dia' })).toBeNull();
  });

  it('prática: "Praticar mais" abre outra rodada com questões na tela', async () => {
    setup();
    const user = userEvent.setup();
    renderAt('/praticar/portugues', signedIn, { progress: true });
    await screen.findByRole('heading', { name: /Praticar/ });
    await acertarTudo(user, 4);
    await user.click(await screen.findByRole('button', { name: 'Praticar mais' }));
    expect(await screen.findByRole('button', { name: 'Verificar' })).toBeDisabled();
  });
});

describe('baú na tela de missões', () => {
  it('fechado, diz quantas missões faltam e o que pode sair', async () => {
    setup();
    renderAt('/missoes', signedIn, { progress: true });
    expect(await screen.findByText('Baú do dia')).toBeInTheDocument();
    expect(screen.getByText(/Complete 2 missões para abrir/)).toBeInTheDocument();
    expect(screen.getByText(/de 20 a 60 XP/)).toBeInTheDocument();
  });
});
