// O quarto na tela "Hoje": abre o dia com o Tico e mostra o próximo item.
import { Link } from 'react-router';
import { game } from '../lib/game';
import { useLoad } from '../game/useLoad';
import { FestaConquistas, ProximoMovel } from './Conquistas';
import { Quarto, ehNoite } from './Quarto';
import { arrumacaoDe, visualDe } from './usarCasa';
import { useMemo } from 'react';

const SAUDACOES = ['Bora para mais um dia?', 'Que bom que você voltou!', 'Sua mesa está pronta.', 'Cheguei primeiro hoje!'];

export function QuartoDeHoje() {
  const casa = useLoad(game.casa, []);
  const conquistas = useLoad(game.achievements, []);
  const arrumacao = useMemo(() => (casa.data ? arrumacaoDe(casa.data) : null), [casa.data]);
  if (casa.error) return null; // o plano do dia não depende do quarto
  return (
    <section className="quarto-hoje" aria-label="Casa do Tico">
      <div className="quarto-palco">
        {arrumacao && (
          <Quarto
            arrumacao={arrumacao} piso={visualDe(casa.data, 'piso')} parede={visualDe(casa.data, 'parede')}
            falaInicial={ehNoite() ? 'Boa noite! Uma questão antes de dormir?' : SAUDACOES[new Date().getDate() % SAUDACOES.length]}
          />
        )}
      </div>
      {conquistas.data && (
        <ProximoMovel conquistas={conquistas.data.conquistas}>
          <div className="proximo-acoes">
            <Link to="/casa?decorar=1" className="btn btn-primary btn-sm">Decorar</Link>
            <Link to="/conquistas" className="btn btn-secondary btn-sm">Conquistas</Link>
          </div>
        </ProximoMovel>
      )}
      {conquistas.data && <FestaConquistas conquistas={conquistas.data.conquistas} />}
    </section>
  );
}
