// Vitrine da Casa do Tico: a pessoa toca na conquista e o móvel chega no
// quarto. Todas as camadas têm o mesmo tamanho do quarto (já encaixadas).
import { useState } from 'react';

// ids e textos de shared/conquistas.ts; um teste confere que cada móvel vem
// mesmo da conquista escrita ao lado.
export const MOVEIS_DA_VITRINE = [
  { id: 'escrivaninha', nome: 'Escrivaninha', como: 'Responda sua primeira questão' },
  { id: 'planta', nome: 'Planta', como: 'Estude 3 dias seguidos' },
  { id: 'quadro', nome: 'Quadro da montanha', como: 'Estude 7 dias seguidos' },
  { id: 'estante', nome: 'Estante', como: 'Acerte questões de 5 matérias' },
  { id: 'mural', nome: 'Mural de recados', como: 'Acerte 5 questões que tinha errado' },
  { id: 'caramelo', nome: 'Caramelo', como: 'Acerte 20 questões que tinha errado' },
] as const;
type MovelId = (typeof MOVEIS_DA_VITRINE)[number]['id'];

// Do fundo para a frente do quarto.
const CAMADAS: MovelId[] = ['quadro', 'mural', 'planta', 'estante', 'escrivaninha', 'caramelo'];
const TODOS = MOVEIS_DA_VITRINE.map((m) => m.id);

const Camada = ({ nome, alt = '', chega = false }: { nome: string; alt?: string; chega?: boolean }) => (
  <img src={`/landing/q-${nome}.webp`} alt={alt} loading="lazy" width={1200} height={998} className={chega ? 'is-chegando' : ''} />
);

export function CasaNaVitrine() {
  const [tem, setTem] = useState<MovelId[]>(['escrivaninha', 'planta']);
  const [cheia, setCheia] = useState(false);

  function tocar(id: MovelId) {
    // Com a casa completa na tela, tocar num móvel tira só ele.
    setTem(cheia ? TODOS.filter((x) => x !== id) : tem.includes(id) ? tem.filter((x) => x !== id) : [...tem, id]);
    setCheia(false);
  }
  function encher() {
    if (cheia) setTem([]);
    setCheia(!cheia);
  }

  const nomes = MOVEIS_DA_VITRINE.filter((m) => tem.includes(m.id)).map((m) => m.nome.toLowerCase());
  return (
    <section className="ini-casa" aria-labelledby="casa-titulo" id="casa">
      <div className="ini-dentro">
        <div className="ini-casa-texto">
          <h2 id="casa-titulo">Você estuda, a casa do Tico cresce.</h2>
          <p>São 39 conquistas, e quase todas trazem um móvel. Toque para ver chegar.</p>
        </div>
        <div className="ini-quarto">
          <Camada nome="base" alt={cheia ? 'Quarto do Tico completo, com sofá, aquário, estante e fliperama' : `Quarto do Tico com ${nomes.length ? nomes.join(', ') : 'cama e uma caixa de mudança'}`} />
          {!cheia && CAMADAS.filter((id) => tem.includes(id)).map((id) => <Camada key={id} nome={id} chega />)}
          <Camada nome="frente" />
          {cheia && <Camada nome="cheio" chega />}
        </div>
        <div className="ini-conquistas">
          {MOVEIS_DA_VITRINE.map((m) => (
            <button key={m.id} type="button" aria-pressed={cheia || tem.includes(m.id)} onClick={() => tocar(m.id)}>
              <span className="ini-marca" aria-hidden="true"><svg width="16" height="14" viewBox="0 0 16 14"><path d="M2 7 L6.5 11.5 L14 2.5" /></svg></span>
              <span><strong>{m.nome}</strong> <span>{m.como}</span></span>
            </button>
          ))}
          <button type="button" className="ini-botao is-branco" onClick={encher}>{cheia ? 'Voltar ao primeiro dia' : 'Ver a casa completa'}</button>
        </div>
      </div>
    </section>
  );
}
