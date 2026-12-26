// Quarto com tudo no lugar padrão e troca de piso e parede (página inicial).
import { useState } from 'react';
import { QUARTO_COMPLETO, VISUAIS } from '../../shared/casa';
import { urlVisual } from './arte';
import { Quarto } from './Quarto';

const COMBINACOES = [['creme', 'madeira'], ['azul', 'claro'], ['tijolo', 'pedra'], ['tropical', 'lajota'], ['noite', 'carpete']] as const;

export function QuartoCompleto() {
  const [k, setK] = useState(0);
  const [parede, piso] = COMBINACOES[k]!;
  return (
    <>
      <Quarto arrumacao={QUARTO_COMPLETO} piso={`piso-${piso}`} parede={`parede-${parede}`} falaInicial="Oi! Eu sou o Tico. Entra, a casa é sua." noite={false} />
      <div className="lp-casa-cores" role="group" aria-label="Trocar a decoração">
        {COMBINACOES.map(([p], i) => (
          <button key={p} type="button" aria-pressed={k === i} aria-label={VISUAIS.find((v) => v.id === `parede-${p}`)!.nome} onClick={() => setK(i)}>
            <img src={urlVisual(`parede-${p}`, true)} alt="" />
          </button>
        ))}
      </div>
    </>
  );
}
