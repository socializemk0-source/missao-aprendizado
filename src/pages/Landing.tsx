import '@fontsource-variable/gabarito/index.css';
import fonte from '@fontsource-variable/gabarito/files/gabarito-latin-wght-normal.woff2?url';
import { useEffect } from 'react';
import { preload } from 'react-dom';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { BRAND, COMPANY, INSTAGRAM_URL } from '../app/nav';
import { PRO_OPTIONS } from '../app/plans';
import { useAoAparecer } from '../lib/usar-visto';
import { CartaoDoDesafio } from './landing/CartaoDoDesafio';
import { CasaNaVitrine } from './landing/CasaNaVitrine';
import { Fecho } from './landing/Fecho';
import { Ilha } from './landing/Subida';
import { useSubida } from './landing/usar-subida';

// A revisão espaçada de verdade (server/revisao.ts).
const VASOS = [
  { quando: 'Hoje', texto: 'Você errou. A questão entra na revisão.', alt: 'Vaso cortado mostrando uma semente na terra' },
  { quando: 'Amanhã', texto: 'Acertou na revisão? Ela volta para confirmar.', alt: 'Vaso com um broto e a primeira raiz' },
  { quando: 'Em 7 dias', texto: 'Acertou outra vez? Uma semana de folga.', alt: 'Vaso com uma planta crescendo e raízes se abrindo' },
  { quando: 'Em 30 dias', texto: 'Continua acertando? Só no mês que vem.', alt: 'Vaso com uma laranjeira carregada e raízes por toda a terra' },
];

const LISTA = [
  { titulo: 'Cinco matérias', texto: 'Português, Raciocínio Lógico, Informática, Direito Constitucional e Direito Administrativo.' },
  { titulo: 'Simulado', texto: 'Do fácil ao difícil, com cronômetro se quiser.' },
  { titulo: 'Redação com IA', texto: 'Nota estimada por critério e os trechos para melhorar.' },
];

const COMPARACAO = [
  { item: 'Trilha', gratis: '5 primeiros capítulos', pro: 'Todos os capítulos' },
  { item: 'Vidas', gratis: '5, e voltam sozinhas', pro: 'Sem limite' },
  { item: 'Simulado', gratis: '1 por dia', pro: 'Sem limite' },
  { item: 'Redação com IA', gratis: '1 a cada 7 dias', pro: 'Até 20 por dia' },
];

const preco = (id: (typeof PRO_OPTIONS)[number]['id']) => PRO_OPTIONS.find((o) => o.id === id)!;

export function Landing() {
  preload(fonte, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
  const { status } = useAuth();
  // Aviso deixado por outra tela (ex.: "Sua conta foi excluída").
  const { state, hash: ancora } = useLocation();
  const aviso = (state as { aviso?: string } | null)?.aviso;
  const logado = status === 'signedIn';
  const subida = useSubida();
  const planosVisto = useAoAparecer('at_plans_section_viewed');

  // Link que já chega com #desafio (o do compartilhar): a página só existe depois
  // que o React monta, e aí o navegador já desistiu de procurar a âncora.
  useEffect(() => {
    const id = window.location.hash.slice(1) || ancora.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView({ behavior: 'instant', block: 'start' });
    // Só na chegada: os cliques dentro da página o navegador já resolve.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="landing inicial">
      <div className="ini-barra">
        <header className="ini-dentro ini-cabecalho">
          <Link to="/" className="ini-marca-nome">{BRAND.first} {BRAND.second}</Link>
          <nav aria-label="Principal">
            <a href="#planos" className="ini-so-largo">Preços</a>
            {logado
              ? <Link to="/hoje" className="is-destaque">Continuar estudando</Link>
              : <><Link to="/entrar">Entrar</Link><Link to="/cadastro" className="is-destaque">Criar conta</Link></>}
          </nav>
        </header>
      </div>

      <main>
        <div className="ini-ceu">
          <img className="ini-nuvem is-meio" src="/landing/nuvem0.webp" alt="" fetchPriority="low" />
          <img className="ini-nuvem is-direita" src="/landing/nuvem1.webp" alt="" fetchPriority="low" />
          <img className="ini-nuvem is-esquerda" src="/landing/nuvem1.webp" alt="" fetchPriority="low" />
          {aviso && <p className="alert alert-success landing-aviso" role="status">{aviso}</p>}

          {/* 1. As quatro questões do dia, jogáveis, sem cadastro */}
          <section id="desafio" className="ini-dentro ini-abertura" aria-labelledby="abertura-titulo">
            <div className="ini-abertura-texto">
              <h1 id="abertura-titulo">Concurso se estuda uma questão por vez.</h1>
              <p>{subida.situacao === 'falhou' ? 'Experimente uma agora. Não precisa de cadastro.' : 'Responda as quatro de hoje e leve o Tico até a bandeira. Não precisa de cadastro.'}</p>
            </div>
            <div className="ini-abertura-ilha"><Ilha respostas={subida.respostas} pulando={subida.pulando} /></div>
            <div className="ini-abertura-cartao"><CartaoDoDesafio subida={subida} /></div>
          </section>
        </div>
        {/* 2. O erro que volta */}
        <section className="ini-revisao" aria-labelledby="revisao-titulo">
          <div className="ini-mesa" aria-hidden="true" />
          <div className="ini-dentro">
            <div className="ini-revisao-texto">
              <h2 id="revisao-titulo">O que você errou volta até criar raiz.</h2>
              <p>Você não monta cronograma de revisão. O Tico guarda cada erro e traz a questão de volta no dia certo.</p>
            </div>
            <ol className="ini-vasos">
              {VASOS.map((v, i) => (
                <li key={v.quando}>
                  <div className="ini-vaso"><img src={`/landing/vaso${i}.webp`} alt={v.alt} loading="lazy" width={356} height={523} /></div>
                  <div><strong>{v.quando}</strong><p>{v.texto}</p></div>
                </li>
              ))}
            </ol>
            <p className="ini-semente">Errou de novo no caminho? Ela volta para a semente.</p>
          </div>
        </section>

        {/* 3. A casa que cresce */}
        <CasaNaVitrine />

        {/* 4. Provas oficiais e as telas de verdade */}
        <section className="ini-provas" aria-labelledby="provas-titulo">
          <div className="ini-dentro">
            <div className="ini-provas-texto">
              <h2 id="provas-titulo"><span>Mais de </span><span className="is-numero">1.200 </span><span>questões de provas oficiais.</span></h2>
              <p>De 2021 a 2025, com órgão, ano e gabarito conferido. As da trilha são escritas pela nossa equipe, e cada questão diz de onde veio.</p>
              <dl>{LISTA.map((l) => <div key={l.titulo}><dt>{l.titulo}</dt><dd>{l.texto}</dd></div>)}</dl>
            </div>
            <div className="ini-telas">
              <figure>
                <figcaption>Abre o app e já sabe o que estudar hoje.</figcaption>
                <div><img src="/landing/tela-hoje.webp" alt="Tela Hoje do aplicativo, com o quarto do Tico e o próximo item" loading="lazy" width={700} height={1423} /></div>
              </figure>
              <figure>
                <figcaption>Fecha a fase e a sequência começa.</figcaption>
                <div><img src="/landing/tela-fim.webp" alt="Tela de fase concluída, com 4 acertos em 4 respostas e 1 dia de sequência" loading="lazy" width={700} height={1423} /></div>
              </figure>
            </div>
          </div>
        </section>

        {/* 5. Preços */}
        <section id="planos" ref={planosVisto} className="ini-dentro ini-planos" aria-labelledby="planos-titulo">
          <h2 id="planos-titulo"><span>Dá para estudar de graça. </span><span>O PRO tira os limites.</span></h2>
          <div className="ini-tabela">
            <img src="/landing/tico-sentado.webp" alt="Tico sentado em cima da coluna do PRO" loading="lazy" width={440} height={737} />
            <table>
              <thead>
                <tr>
                  <td />
                  <th scope="col">Grátis <strong>R$ 0</strong> <span>sem cartão</span></th>
                  <th scope="col">PRO <strong>R$ {preco('monthly').price}</strong> <span>{preco('monthly').period}</span></th>
                </tr>
              </thead>
              <tbody>{COMPARACAO.map((c) => <tr key={c.item}><th scope="row">{c.item}</th><td>{c.gratis}</td><td>{c.pro}</td></tr>)}</tbody>
            </table>
          </div>
          <div className="ini-planos-acao">
            {logado
              ? <Link to="/jogar" className="ini-botao">Continuar minha trilha</Link>
              : <Link to="/cadastro" className="ini-botao">Começar grátis</Link>}
            <p>O PRO é um pagamento único, por PIX ou cartão, e não renova sozinho. O ano inteiro sai por R$&nbsp;{preco('annual').price}.</p>
          </div>
        </section>

        {/* 6. De volta à subida */}
        <Fecho subida={subida} logado={logado} />
      </main>

      <footer className="ini-dentro ini-rodape">
        <span>© {new Date().getFullYear()} {BRAND.first} {BRAND.second} · CNPJ {COMPANY.cnpj}</span>
        <nav aria-label="Rodapé">
          <Link to="/duvidas">Dúvidas</Link>
          <Link to="/privacidade">Privacidade</Link>
          <Link to="/termos">Termos</Link>
          <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">Instagram</a>
        </nav>
      </footer>
    </div>
  );
}
