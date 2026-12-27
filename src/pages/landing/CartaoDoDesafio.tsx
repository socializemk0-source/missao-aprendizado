import { useEffect, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../auth/AuthProvider';
import { Icon } from '../../components/Icon';
import { textoParaCompartilhar } from '../../lib/desafio';
import { track } from '../../lib/marketing';
import { motionOn } from '../../lib/prefs';
import { useAoAparecer } from '../../lib/usar-visto';
import { DemoQuestion } from './DemoQuestion';
import { LIVROS } from './Subida';
import type { Subida } from './usar-subida';

const letra = (i: number) => String.fromCharCode(65 + i);

// O cartão ao lado da ilha: a questão, a explicação e, no fim, o resultado.
export function CartaoDoDesafio({ subida }: { subida: Subida }) {
  if (subida.situacao === 'falhou') return <DemoQuestion />;
  if (subida.situacao === 'carregando') {
    return <div className="ini-cartao is-carregando" aria-busy="true"><p>Carregando as questões de hoje…</p></div>;
  }
  return <Pronto subida={subida} />;
}

type Titulo = RefObject<HTMLHeadingElement | null>;

function Pronto({ subida }: { subida: Subida }) {
  const { atual } = subida;
  const visto = useAoAparecer('at_daily_challenge_viewed');
  // Ao trocar de questão, o botão em que a pessoa estava some: o foco vai para
  // o título novo. No celular, depois de uma explicação longa, a ilha ficou lá
  // em cima: a página volta até ela, para a pessoa ver onde o Tico chegou.
  // Na chegada à página, não mexe em nada.
  const titulo = useRef<HTMLHeadingElement>(null);
  const antes = useRef(atual);
  useEffect(() => {
    if (antes.current === atual) return;
    antes.current = atual;
    titulo.current?.focus({ preventScroll: true });
    const ilha = document.querySelector('.ini-ilha');
    if (ilha && ilha.getBoundingClientRect().top < 0) ilha.scrollIntoView({ behavior: motionOn() ? 'smooth' : 'instant', block: 'start' });
  }, [atual]);
  return (
    <div ref={visto} className="ini-cartao desafio">
      {atual < subida.desafio!.questoes.length ? <Pergunta key={atual} subida={subida} titulo={titulo} /> : <Resultado subida={subida} titulo={titulo} />}
    </div>
  );
}

function Pergunta({ subida, titulo }: { subida: Subida; titulo: Titulo }) {
  const { atual, enviando, erro, responder, proxima } = subida;
  const { questoes } = subida.desafio!;
  const questao = questoes[atual]!;
  const resposta = subida.progresso!.respostas[questao.id];
  const certoErrado = questao.alternativas.length === 2;
  const seguinte = questoes[atual + 1];

  return (
    <>
      <p className="ini-faixa" style={{ background: LIVROS[atual]?.cor }}><span>{questao.disciplinaNome}</span><span>{atual + 1} de {questoes.length}</span></p>
      <div className="ini-miolo">
        <h2 ref={titulo} tabIndex={-1} className="ini-pergunta">{questao.enunciado}</h2>
        <div className={`ini-opcoes ${certoErrado ? 'is-duas' : ''}`} role="group" aria-label="Alternativas">
          {questao.alternativas.map((alt, i) => {
            const marcada = resposta ? resposta.escolha === i : enviando === i;
            const cor = resposta ? (i === resposta.correta ? 'is-certa' : marcada ? 'is-trocada' : '') : '';
            return (
              <button
                key={i} type="button" className={`ini-opcao ${cor}`} aria-pressed={marcada}
                aria-disabled={Boolean(resposta) || enviando !== null} onClick={() => void responder(i)}
              >
                <span className="ini-letra" aria-hidden={certoErrado}>{certoErrado ? alt.charAt(0) : letra(i)}</span><span>{alt}</span>
              </button>
            );
          })}
        </div>
        {erro && <p className="alert alert-error" role="alert">{erro}</p>}
        {resposta ? (
          <div className="ini-explica" role="status">
            <p>
              <strong>{resposta.acertou ? 'Acertou!' : certoErrado ? `Quase. O gabarito é ${questao.alternativas[resposta.correta]}.` : `Quase. A certa é a letra ${letra(resposta.correta)}.`}</strong>
              {resposta.explicacao}
            </p>
            <button type="button" className="ini-botao" onClick={proxima}>
              {seguinte ? `Próxima: ${seguinte.disciplinaNome}` : 'Ver como fui'}
            </button>
          </div>
        ) : (
          <p className="ini-dica">{enviando !== null ? 'Conferindo…' : 'Se errar, o Tico sobe do mesmo jeito e explica o porquê.'}</p>
        )}
      </div>
    </>
  );
}

function Resultado({ subida, titulo }: { subida: Subida; titulo: Titulo }) {
  const { status } = useAuth();
  const [aviso, setAviso] = useState<string | null>(null);
  const desafio = subida.desafio!;
  const progresso = subida.progresso!;
  const total = desafio.questoes.length;
  const acertos = subida.respostas.filter((r) => r.acertou).length;
  const texto = textoParaCompartilhar(desafio, progresso, window.location.origin);
  const compartilhado = (method: string) => track('at_daily_challenge_shared', { challenge: desafio.numero, method }, { proprio: true });

  // No celular, abre o "compartilhar" do aparelho; no computador, copia o texto.
  async function compartilhar() {
    setAviso(null);
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ text: texto });
        compartilhado('share');
      } catch {
        // A pessoa fechou a janela de compartilhar: nada a fazer.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(texto);
      setAviso('Copiado! Agora é só colar no WhatsApp ou no Instagram.');
      compartilhado('copiar');
    } catch {
      setAviso('Não deu para copiar. Use o botão do WhatsApp.');
    }
  }

  return (
    <div className="ini-miolo ini-resultado">
      <div>
        <h2 ref={titulo} tabIndex={-1}>Chegou na bandeira!</h2>
        <p>{acertos === total ? 'Você acertou as quatro.' : `Você acertou ${acertos} de ${total}.`}</p>
      </div>
      <ul aria-label="Seu placar de hoje">
        {desafio.questoes.map((q) => {
          const ok = progresso.respostas[q.id]!.acertou;
          return <li key={q.id} className={ok ? 'is-certa' : 'is-trocada'}><strong>{q.disciplinaNome}</strong><span>{ok ? 'Acertou' : 'Errou'}</span></li>;
        })}
      </ul>
      {status === 'signedIn'
        ? <Link to="/hoje" className="ini-botao">Continuar estudando</Link>
        : <Link to="/cadastro" className="ini-botao">Criar conta grátis e seguir na trilha</Link>}
      <p className="ini-sequencia"><strong>{progresso.sequencia === 1 ? '1 dia seguido' : `${progresso.sequencia} dias seguidos`}</strong> <span>Amanhã tem outras quatro.</span></p>
      <div className="ini-compartilhar">
        <button type="button" onClick={() => void compartilhar()}><Icon name="share" size={18} /> Compartilhar resultado</button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer"
          onClick={() => compartilhado('whatsapp')}
        >
          Mandar no WhatsApp
        </a>
      </div>
      {aviso && <p role="status">{aviso}</p>}
    </div>
  );
}
