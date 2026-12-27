// Fim da página: o alto da pilha, com o Tico onde a pessoa parou. Só chega à
// bandeira quem respondeu as quatro.
import { Link } from 'react-router';
import { Flamula } from './Flamula';
import { LIVROS } from './Subida';
import type { Subida } from './usar-subida';

export function Fecho({ subida, logado }: { subida: Subida; logado: boolean }) {
  const { atual, proxima, situacao } = subida;
  const total = LIVROS.length;
  const n = Math.min(subida.respostas.length, total);
  const vaiParaConta = situacao === 'falhou' || atual >= total;

  const titulo = situacao === 'falhou' ? 'Sua próxima questão está na trilha.'
    : atual >= total ? 'Agora é a trilha inteira.'
      : n === total ? 'Você chegou na bandeira.'
        : n === 0 ? 'Quatro questões até a bandeira.'
          : n === total - 1 ? 'Falta uma questão até a bandeira.' : `Faltam ${total - n} questões até a bandeira.`;
  const onde = n === total ? { className: 'is-no-alto', alt: 'Tico comemora no alto da pilha de livros, acima das nuvens, embaixo da bandeira' }
    : n === total - 1 ? { className: 'is-quase', alt: 'Tico no livro de Informática, olhando para a bandeira no alto do livro de Direito' }
      : { className: 'is-longe', alt: 'Tico entre as nuvens, olhando para a bandeira no alto da pilha de livros' };

  return (
    <section className="ini-fecho" aria-labelledby="fecho-titulo">
      <div className="ini-dentro ini-fecho-texto">
        <h2 id="fecho-titulo">{titulo}</h2>
        {vaiParaConta
          ? <Link to={logado ? '/jogar' : '/cadastro'} className="ini-botao is-branco">{logado ? 'Ir para a trilha' : 'Criar conta grátis'}</Link>
          : (
            <a href="#desafio" className="ini-botao is-branco" onClick={n === total ? proxima : undefined}>
              {n === total ? 'Ver como fui' : n === 0 ? 'Responder a primeira' : 'Continuar a subida'}
            </a>
          )}
      </div>
      <div className="ini-topo">
        <picture>
          <source media="(max-width: 640px)" srcSet="/landing/topo-celular.webp" />
          <img src="/landing/topo.webp" alt={onde.alt} loading="lazy" width={1360} height={986} />
        </picture>
        <Flamula ventando={n === total} preguicosa />
        <div className={`ini-topo-tico ${onde.className}`} aria-hidden="true">
          <span className="ini-tico-sombra" />
          <img src={`/landing/tico-${n === total ? 'festa' : 'parado'}.webp`} alt="" loading="lazy" width={520} height={560} />
        </div>
        <img src="/landing/nuvem3.webp" alt="" loading="lazy" className="ini-topo-nuvem is-esquerda" />
        <img src="/landing/nuvem0.webp" alt="" loading="lazy" className="ini-topo-nuvem is-direita" />
      </div>
    </section>
  );
}
