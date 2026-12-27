// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { readFileSync, readdirSync } from 'node:fs';
import userEvent from '@testing-library/user-event';
import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setSupabaseForTests } from '../../src/lib/supabase';
import { fakeSupabase, me, renderAt, session } from './render';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('página inicial', () => {
  it('deslogado: chamada principal leva ao cadastro; tem todas as seções', () => {
    renderAt('/', { status: 'signedOut' });
    expect(screen.getAllByRole('link', { name: 'Começar grátis' })[0]).toHaveAttribute('href', '/cadastro');
    for (const name of ['O desafio de hoje: 4 questões, 5 minutos.', 'Como funciona', 'Tudo o que você precisa num lugar só', 'Comece grátis. Vire PRO quando quiser.', 'Dúvidas frequentes']) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    }
  });

  it('hero usa a ilustração nova e não diz que as questões saíram em provas', () => {
    const { container } = renderAt('/', { status: 'signedOut' });
    expect(container.querySelector('img.lp-hero-img')).toHaveAttribute('src', '/landing/hero.webp');
    expect(screen.getByText('Questões no estilo de')).toBeInTheDocument();
    expect(screen.queryByText(/Questões das provas de/)).toBeNull();
  });

  it('a imagem principal carrega já; o Tico do fim da página só quando chegar perto da tela', () => {
    const { container } = renderAt('/', { status: 'signedOut' });
    expect(container.querySelector('img.lp-hero-img')).not.toHaveAttribute('loading');
    expect(container.querySelector('.lp-final img[src="/tico/comemorando.webp"]')).toHaveAttribute('loading', 'lazy');
  });

  it('logado: as chamadas levam para a trilha, sem redirecionar sozinho', () => {
    const { router } = renderAt('/', { status: 'signedIn', session, me });
    expect(router.state.location.pathname).toBe('/');
    expect(screen.getAllByRole('link', { name: 'Continuar minha trilha' })[0]).toHaveAttribute('href', '/jogar');
    expect(screen.queryByRole('link', { name: 'Entrar' })).toBeNull();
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

  it('conta que já há questões de provas oficiais, com um número que o banco confirma', () => {
    renderAt('/', { status: 'signedOut' });
    expect(screen.queryByText(/Hoje são questões autorais/)).toBeNull();
    expect(screen.getAllByText(/Mais de 1\.200 questões de provas oficiais/).length).toBeGreaterThan(0);
    const pasta = 'content/banco';
    const oficiais = readdirSync(pasta).filter((f) => f.endsWith('.json')).flatMap((f) => {
      const j = JSON.parse(readFileSync(`${pasta}/${f}`, 'utf8')) as unknown;
      return (Array.isArray(j) ? j : (j as { questoes?: unknown[] }).questoes ?? []) as { fonte?: { tipo?: string } }[];
    }).filter((q) => q.fonte?.tipo === 'oficial');
    expect(oficiais.length).toBeGreaterThanOrEqual(1200);
  });

  it('planos dizem o limite de simulados do grátis e do PRO', () => {
    renderAt('/', { status: 'signedOut' });
    expect(screen.getByText('1 simulado por dia')).toBeInTheDocument();
    expect(screen.getByText('Simulados ilimitados')).toBeInTheDocument();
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
    expect(feedback).toHaveTextContent('Acertou! +10 XP');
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

  it('planos: trocar para 1 ano mostra o preço anual', async () => {
    renderAt('/', { status: 'signedOut' });
    const pro = screen.getByRole('heading', { name: 'PRO' }).closest('article')!;
    expect(within(pro).getByText('29,90', { exact: false })).toBeInTheDocument();
    await userEvent.click(within(pro).getByRole('button', { name: '1 ano' }));
    expect(within(pro).getByText('239,90', { exact: false })).toBeInTheDocument();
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
    renderAt('/', { status: 'signedOut' });
    await fill();
    await userEvent.click(screen.getByRole('button', { name: 'Quero receber' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Marque a autorização');
    expect(fetchMock.mock.calls.filter((c) => c[0] === '/api/leads')).toHaveLength(0);
  });

  it('com autorização, envia e mostra a confirmação', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    renderAt('/', { status: 'signedOut' });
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
    renderAt('/', { status: 'signedOut' });
    expect(render).toBe(0); // a página inicial não carrega o CAPTCHA à toa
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
    renderAt('/', { status: 'signedOut' });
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

describe('imagem principal', () => {
  it('no celular usa o recorte leve; a imagem tem prioridade alta', () => {
    const { container } = renderAt('/', { status: 'signedOut' });
    const source = container.querySelector('picture.lp-hero-picture source');
    expect(source).toHaveAttribute('media', '(max-width: 640px)');
    expect(source).toHaveAttribute('srcset', '/landing/hero-mobile.webp');
    const img = container.querySelector('picture.lp-hero-picture img');
    expect(img).toHaveAttribute('src', '/landing/hero.webp');
    expect(img).toHaveAttribute('fetchpriority', 'high');
  });
});
