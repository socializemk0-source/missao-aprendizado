// @vitest-environment jsdom
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import userEvent from '@testing-library/user-event';
import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRO_POR_DIA } from '../../api/redacao';
import { REVISAO_DIAS } from '../../server/revisao';
import { CONQUISTAS, conquistaDoPremio } from '../../shared/conquistas';
import { MOVEIS_DA_VITRINE } from '../../src/pages/landing/CasaNaVitrine';
import { setSupabaseForTests } from '../../src/lib/supabase';
import { fakeSupabase, me, renderAt, session } from './render';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('página inicial', () => {
  it('deslogado: as chamadas levam ao cadastro; tem todos os blocos', () => {
    renderAt('/', { status: 'signedOut' });
    expect(screen.getByRole('link', { name: 'Criar conta' })).toHaveAttribute('href', '/cadastro');
    expect(screen.getByRole('link', { name: 'Começar grátis' })).toHaveAttribute('href', '/cadastro');
    expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/entrar');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Concurso se estuda uma questão por vez.');
    for (const name of ['O que você errou volta até criar raiz.', 'Você estuda, a casa do Tico cresce.', /1\.200\s*questões de provas oficiais/, /Dá para estudar de graça\.\s*O PRO tira os limites\./, 'Quatro questões até a bandeira.']) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    }
  });

  it('logado: as chamadas levam para o app, sem redirecionar sozinho', () => {
    const { router } = renderAt('/', { status: 'signedIn', session, me });
    expect(router.state.location.pathname).toBe('/');
    expect(screen.getByRole('link', { name: 'Continuar minha trilha' })).toHaveAttribute('href', '/jogar');
    expect(screen.queryByRole('link', { name: 'Entrar' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Criar conta' })).toBeNull();
  });

  it('link com #desafio (o que o aluno compartilha) abre já no desafio; sem âncora, fica no topo', () => {
    const rolar = vi.fn();
    Element.prototype.scrollIntoView = function (this: Element) { rolar(this.id); };
    renderAt('/', { status: 'signedOut' });
    expect(rolar).not.toHaveBeenCalled();
    cleanup();
    renderAt('/?utm_source=desafio&utm_medium=compartilhar#desafio', { status: 'signedOut' });
    expect(rolar).toHaveBeenCalledWith('desafio');
  });

  it('aviso deixado por outra tela (ex.: conta excluída) aparece no alto', () => {
    const { router } = renderAt('/', { status: 'signedOut' });
    act(() => { void router.navigate('/', { state: { aviso: 'Sua conta foi excluída.' } }); });
    expect(screen.getByText('Sua conta foi excluída.')).toHaveAttribute('role', 'status');
  });

  // Sem o /api/desafio (servidor fora do ar), a questão de demonstração aparece no lugar.
  const semDesafio = () => vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 503 })));

  it('questão de demonstração: só confere depois de escolher; mostra acerto e explicação', async () => {
    semDesafio();
    renderAt('/', { status: 'signedOut' });
    const check = await screen.findByRole('button', { name: 'Conferir resposta' });
    expect(check).toBeDisabled();
    await userEvent.click(screen.getByRole('radio', { name: /75%/ }));
    await userEvent.click(check);
    const feedback = screen.getByRole('status');
    expect(feedback).toHaveTextContent('Acertou!');
    expect(feedback).toHaveTextContent('30 ÷ 40 = 0,75');
    expect(screen.getByRole('radio', { name: /60%/ })).toBeDisabled();
  });

  it('questão de demonstração: erro mostra a resposta certa', async () => {
    semDesafio();
    renderAt('/', { status: 'signedOut' });
    await userEvent.click(await screen.findByRole('radio', { name: /80%/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Conferir resposta' }));
    expect(screen.getByRole('status')).toHaveTextContent('A resposta é 75%');
  });

  it('sem o desafio do dia, a página não promete as quatro questões', async () => {
    semDesafio();
    renderAt('/', { status: 'signedOut' });
    await screen.findByRole('button', { name: 'Conferir resposta' });
    expect(screen.queryByText(/quatro de hoje/)).toBeNull();
    expect(screen.queryByRole('heading', { name: /até a bandeira/ })).toBeNull();
  });
});

// O que a página promete tem de ser o que o app faz.
describe('promessas da página inicial', () => {
  it('conta das questões de provas oficiais com um número que o banco confirma', () => {
    const pasta = 'content/banco';
    const oficiais = readdirSync(pasta).filter((f) => f.endsWith('.json')).flatMap((f) => {
      const j = JSON.parse(readFileSync(`${pasta}/${f}`, 'utf8')) as unknown;
      return (Array.isArray(j) ? j : (j as { questoes?: unknown[] }).questoes ?? []) as { fonte?: { tipo?: string; ano?: number } }[];
    }).filter((q) => q.fonte?.tipo === 'oficial');
    expect(oficiais.length).toBeGreaterThanOrEqual(1200);
    const anos = oficiais.map((q) => q.fonte!.ano!);
    expect([Math.min(...anos), Math.max(...anos)]).toEqual([2021, 2025]);
    renderAt('/', { status: 'signedOut' });
    expect(screen.getByText(/De 2021 a 2025/)).toBeInTheDocument();
  });

  it('os vasos usam os mesmos dias da revisão do servidor', () => {
    expect(REVISAO_DIAS).toEqual([0, 1, 7, 30]);
    renderAt('/', { status: 'signedOut' });
    for (const quando of ['Hoje', 'Amanhã', 'Em 7 dias', 'Em 30 dias']) expect(screen.getByText(quando)).toBeInTheDocument();
  });

  it('cada móvel da vitrine vem mesmo da conquista escrita ao lado', () => {
    for (const m of MOVEIS_DA_VITRINE) {
      const conquista = conquistaDoPremio(m.id)!;
      expect(conquista.descricao.replace('você ', '')).toBe(`${m.como}.`);
    }
    expect(CONQUISTAS).toHaveLength(39);
    const comMovel = CONQUISTAS.filter((c) => c.premios.some((p) => !/^(piso|parede)-/.test(p)));
    expect(comMovel.length / CONQUISTAS.length).toBeGreaterThan(0.9); // "quase todas trazem um móvel"
  });

  it('tabela de preços: limites do grátis e do PRO e os dois preços', () => {
    renderAt('/', { status: 'signedOut' });
    const linha = (nome: string) => within(screen.getByRole('rowheader', { name: nome }).closest('tr')!).getAllByRole('cell').map((c) => c.textContent);
    expect(linha('Trilha')).toEqual(['5 primeiros capítulos', 'Todos os capítulos']);
    expect(linha('Vidas')).toEqual(['5, e voltam sozinhas', 'Sem limite']);
    expect(linha('Simulado')).toEqual(['1 por dia', 'Sem limite']);
    expect(linha('Redação com IA')).toEqual(['1 a cada 7 dias', `Até ${PRO_POR_DIA} por dia`]);
    expect(screen.getByRole('columnheader', { name: /PRO/ })).toHaveTextContent('R$ 29,90');
    expect(screen.getByText(/não renova sozinho/)).toHaveTextContent('239,90');
  });
});

describe('casa do Tico na página inicial', () => {
  it('tocar na conquista põe e tira o móvel do quarto; dá para ver a casa completa', async () => {
    const { container } = renderAt('/', { status: 'signedOut' });
    const movel = (id: string) => container.querySelector(`img[src="/landing/q-${id}.webp"]`);
    expect(movel('escrivaninha')).toBeInTheDocument();
    expect(movel('estante')).toBeNull();
    const botao = screen.getByRole('button', { name: /^Estante/ });
    expect(botao).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(botao);
    expect(botao).toHaveAttribute('aria-pressed', 'true');
    expect(movel('estante')).toBeInTheDocument();
    await userEvent.click(botao);
    expect(movel('estante')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Ver a casa completa' }));
    expect(movel('cheio')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Voltar ao primeiro dia' }));
    expect(movel('cheio')).toBeNull();
    expect(movel('escrivaninha')).toBeNull();
  });
});

describe('/duvidas', () => {
  it('abre sem login, com as respostas e a lista de e-mail; o rodapé da página inicial leva até lá', () => {
    renderAt('/', { status: 'signedOut' });
    expect(within(screen.getByRole('navigation', { name: 'Rodapé' })).getByRole('link', { name: 'Dúvidas' })).toHaveAttribute('href', '/duvidas');
    cleanup();
    renderAt('/duvidas', { status: 'signedOut' });
    expect(screen.getByRole('heading', { name: 'Dúvidas frequentes' })).toBeInTheDocument();
    for (const q of ['É grátis mesmo?', 'De onde vêm as questões?', 'O PRO renova sozinho?']) expect(screen.getByText(q)).toBeInTheDocument();
    expect(screen.getByLabelText('Seu melhor e-mail')).toBeInTheDocument();
  });
});

describe('captura de e-mail', () => {
  // Sem chave de CAPTCHA configurada (o caso com chave está mais abaixo).
  beforeEach(() => setSupabaseForTests({ auth: fakeSupabase() } as unknown as SupabaseClient, null));
  afterEach(() => { delete window.turnstile; });

  async function fill() {
    await userEvent.type(screen.getByLabelText('Seu nome'), 'Maria');
    await userEvent.type(screen.getByLabelText('Seu melhor e-mail'), 'maria@teste.dev');
  }

  it('sem marcar a autorização, não envia', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderAt('/duvidas', { status: 'signedOut' });
    await fill();
    await userEvent.click(screen.getByRole('button', { name: 'Quero receber' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Marque a autorização');
    expect(fetchMock.mock.calls.filter((c) => c[0] === '/api/leads')).toHaveLength(0);
  });

  it('com autorização, envia e mostra a confirmação', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    renderAt('/duvidas', { status: 'signedOut' });
    await fill();
    await userEvent.click(screen.getByLabelText(/Aceito receber e-mails/));
    await userEvent.click(screen.getByRole('button', { name: 'Quero receber' }));
    expect(await screen.findByText('Pronto! Você está na lista.')).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls.find((c) => (c as unknown[])[0] === '/api/leads') as unknown as [string, RequestInit];
    expect(url).toBe('/api/leads');
    expect(JSON.parse(String(init.body))).toMatchObject({ email: 'maria@teste.dev', name: 'Maria', consent: true, website: '' });
  });

  it('com CAPTCHA ligado: só carrega quando mexe no formulário, espera a verificação e manda o token do formulário "lead"', async () => {
    setSupabaseForTests({ auth: fakeSupabase() } as unknown as SupabaseClient, 'chave-teste');
    let render = 0;
    let opcoes: Record<string, unknown> = {};
    window.turnstile = {
      render: (_el: HTMLElement, o: Record<string, unknown>) => { render++; opcoes = o; return `w${render}`; },
      reset: () => {}, remove: () => {}, execute: () => {},
    };
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    renderAt('/duvidas', { status: 'signedOut' });
    expect(render).toBe(0); // a página não carrega o CAPTCHA à toa
    await fill();
    await userEvent.click(screen.getByLabelText(/Aceito receber e-mails/));
    await waitFor(() => expect(render).toBe(1));
    expect(opcoes).toMatchObject({ sitekey: 'chave-teste', action: 'lead' });
    expect(screen.getByRole('button', { name: 'Quero receber' })).toBeDisabled();
    (opcoes.callback as (t: string) => void)('tok-lead');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Quero receber' })).toBeEnabled());
    await userEvent.click(screen.getByRole('button', { name: 'Quero receber' }));
    expect(await screen.findByText('Pronto! Você está na lista.')).toBeInTheDocument();
    const [, init] = fetchMock.mock.calls.find((c) => (c as unknown[])[0] === '/api/leads') as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({ email: 'maria@teste.dev', captchaToken: 'tok-lead' });
  });

  it('erro do servidor aparece e o formulário continua preenchido', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Confira o e-mail digitado.' }), { status: 400 })));
    renderAt('/duvidas', { status: 'signedOut' });
    await fill();
    await userEvent.click(screen.getByLabelText(/Aceito receber e-mails/));
    await userEvent.click(screen.getByRole('button', { name: 'Quero receber' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Confira o e-mail digitado.');
    expect(screen.getByLabelText('Seu melhor e-mail')).toHaveValue('maria@teste.dev');
  });
});

describe('/privacidade', () => {
  it('abre sem login e explica dados, uso, parceiros e direitos', () => {
    renderAt('/privacidade', { status: 'signedOut' });
    for (const name of ['Política de privacidade', 'Quais dados guardamos', 'Para que usamos', 'Com quem compartilhamos', 'Seus direitos']) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    }
  });
});

describe('/termos', () => {
  it('abre sem login e explica conta, PRO, desistência, conteúdo e contato', () => {
    renderAt('/termos', { status: 'signedOut' });
    for (const name of ['Termos de uso', 'O que é o Aprova Tico', 'Sua conta', 'Plano grátis e PRO', 'Desistência e reembolso', 'Conteúdo e direitos', 'Correção de redação', 'Contato']) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    }
    expect(screen.getByText(/7 dias/)).toBeInTheDocument();
    expect(screen.getAllByText(/contato@aprovatico\.com\.br/).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'política de privacidade' })).toHaveAttribute('href', '/privacidade');
    expect(screen.getByText(/69\.457\.590 VITOR FERNANDES DOS SANTOS, CNPJ 69\.457\.590\/0001-82/)).toBeInTheDocument();
  });

  it('rodapé da página inicial leva aos termos; privacidade mostra o e-mail de contato', () => {
    renderAt('/', { status: 'signedOut' });
    const footer = screen.getByRole('navigation', { name: 'Rodapé' });
    expect(within(footer).getByRole('link', { name: 'Termos' })).toHaveAttribute('href', '/termos');
    expect(screen.getByText(/CNPJ 69\.457\.590\/0001-82/)).toBeInTheDocument();
    const insta = within(footer).getByRole('link', { name: 'Instagram' });
    expect(insta).toHaveAttribute('href', 'https://www.instagram.com/aprovatico/');
    expect(insta).toHaveAttribute('rel', expect.stringContaining('noopener'));
    cleanup();
    renderAt('/privacidade', { status: 'signedOut' });
    expect(screen.getByText(/contato@aprovatico\.com\.br/)).toBeInTheDocument();
  });
});

describe('imagens da página inicial', () => {
  it('a ilha carrega já e com prioridade, em versão leve no celular; o que está mais abaixo espera a rolagem', () => {
    const { container } = renderAt('/', { status: 'signedOut' });
    const ilha = container.querySelector('img[src="/landing/ilha.webp"]')!;
    expect(ilha).toHaveAttribute('fetchpriority', 'high');
    expect(ilha).not.toHaveAttribute('loading');
    expect(ilha.closest('picture')!.querySelector('source')).toHaveAttribute('srcset', '/landing/ilha-celular.webp');
    const abaixo = [...container.querySelectorAll('img')].filter((i) => !i.closest('#desafio, header, .ini-ceu'));
    expect(abaixo.length).toBeGreaterThan(8);
    for (const i of abaixo) expect(i, i.getAttribute('src')!).toHaveAttribute('loading', 'lazy');
  });

  it('todas as imagens usadas existem em public/ e nenhuma sobra; o começo da página no celular é leve', () => {
    const codigo = ['src/pages/Landing.tsx', 'src/styles/inicial.css', 'index.html', ...readdirSync('src/pages/landing').map((f) => `src/pages/landing/${f}`)].map((f) => readFileSync(f, 'utf8')).join('\n');
    const peso = (nome: string) => statSync(`public/landing/${nome}.webp`).size;
    for (const f of readdirSync('public/landing')) {
      const nome = f.replace('.webp', '');
      // q-<móvel>, tico-<pose>, flamula0..3 e vaso0..3 são montados no código.
      expect(codigo.includes(`/landing/${f}`) || /^(q-|tico-|flamula\d|vaso\d)/.test(nome), f).toBe(true);
      expect(peso(nome), f).toBeLessThan(160 * 1024);
    }
    const inicio = ['ilha-celular', 'nuvem1', 'tico-aceno', 'tico-parado', 'tico-explica', 'tico-festa', 'tico-abaixa', 'tico-pulo', 'flamula0', 'flamula1', 'flamula2', 'flamula3'];
    expect(inicio.reduce((t, n) => t + peso(n), 0)).toBeLessThan(250 * 1024);
  });
});
