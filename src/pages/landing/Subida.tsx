// A ilha: quatro livros empilhados, um por matéria do Desafio do Tico, e uma
// bandeira no alto. As medidas são em % da imagem /landing/ilha.webp.
import { Flamula } from './Flamula';
import type { Subida } from './usar-subida';

// Na ordem das questões do desafio (server/desafio.ts); um teste confere.
export const LIVROS = [
  { nome: 'Português', cor: '#ff6a58' },
  { nome: 'Lógica', cor: '#ffbd3a' },
  { nome: 'Informática', cor: '#45bfcc' },
  { nome: 'Direito', cor: '#7ea2ff' },
] as const;

// Onde o Tico pisa: na grama e em cima de cada livro.
const DEGRAUS = [[36.44, 77.6], [29.31, 58.2], [63.32, 48.65], [39.23, 37.6], [49.32, 28.5]] as const;
const CERTO = 'M31 26 L45 34 L69 15';
const VOLTA = 'M66 17 A19 9.5 0 1 0 69 29 M66 7 L67 18 L52 17';
const POSES = ['aceno', 'parado', 'explica', 'festa'] as const;

export function Ilha({ respostas, pulando }: Pick<Subida, 'respostas' | 'pulando'>) {
  const n = Math.min(respostas.length, LIVROS.length);
  const pose = n === 0 ? 'aceno' : n === LIVROS.length ? 'festa' : respostas[n - 1]!.acertou ? 'parado' : 'explica';
  const [x, y] = DEGRAUS[n]!;
  const onde = n === 0 ? 'Tico espera na grama, no pé da pilha'
    : n === LIVROS.length ? 'Tico chegou ao alto, ao lado da bandeira' : `Tico está em cima do livro de ${LIVROS[n - 1]!.nome}`;
  return (
    <div className="ini-ilha">
      <picture>
        <source media="(max-width: 640px)" srcSet="/landing/ilha-celular.webp" />
        <img
          src="/landing/ilha.webp" fetchPriority="high" width={1000} height={1088}
          alt="Uma ilha com quatro livros gigantes empilhados: Português, Lógica, Informática e Direito, e uma bandeira no alto"
        />
      </picture>
      <Flamula ventando={pulando || n === LIVROS.length} />
      {LIVROS.map((l, k) => {
        const r = respostas[k];
        const [dx, dy] = DEGRAUS[k + 1]!;
        return (
          <svg
            key={l.nome} aria-hidden="true" viewBox="0 0 100 50" style={{ left: `${dx}%`, top: `${dy}%` }}
            className={`ini-disco ${r ? (r.acertou ? 'is-certo' : 'is-volta') : k === n ? 'is-proximo' : ''}`}
          >
            <ellipse cx="50" cy="25" rx="46" ry="22" />
            <path d={!r || r.acertou ? CERTO : VOLTA} />
          </svg>
        );
      })}
      <div
        role="img" aria-label={onde} data-pose={pose} style={{ left: `${x}%`, top: `${y}%` }}
        className={`ini-tico ${pulando ? 'is-pulando' : n === 0 ? 'is-calmo' : n === LIVROS.length ? 'is-feliz' : ''}`}
      >
        <div>
          <span className="ini-tico-sombra" />
          <div className="ini-tico-poses">
            {POSES.map((p) => (
              <img key={p} src={`/landing/tico-${p}.webp`} alt="" className={p === pose ? 'is-atual' : ''} fetchPriority={p === 'aceno' ? 'auto' : 'low'} />
            ))}
            <img src="/landing/tico-abaixa.webp" alt="" className="is-abaixando" fetchPriority="low" />
            <img src="/landing/tico-pulo.webp" alt="" className="is-no-ar" fetchPriority="low" />
          </div>
        </div>
      </div>
    </div>
  );
}
