// Baú do dia: XP surpresa para quem completa 2 missões. O servidor sorteia o
// valor e só deixa abrir uma vez por dia; aqui é só a tampa abrindo.

import { useState } from 'react';
import { BAU_XP, type Bau } from '../../shared/game';
import { Confetti } from '../components/Confetti';
import { game } from '../lib/game';
import { play, vibrar } from '../lib/sound';
import { useProgress } from './ProgressProvider';
import { useLoad } from './useLoad';

function Desenho({ aberto }: { aberto: boolean }) {
  return (
    <svg className={`bau-desenho ${aberto ? 'is-aberto' : ''}`} viewBox="0 0 96 88" aria-hidden="true">
      <ellipse cx="48" cy="82" rx="38" ry="5" fill="rgba(20, 40, 60, .14)" />
      {aberto && <g fill="#ffd75e"><circle cx="34" cy="40" r="8" /><circle cx="50" cy="35" r="9" /><circle cx="65" cy="41" r="7" /></g>}
      <rect x="12" y="42" width="72" height="38" rx="7" fill="#a8622a" />
      <path d="M12 56h72M30 42v38M66 42v38" stroke="#7d4419" strokeWidth="4" />
      <g className="bau-tampa">
        <path d="M12 44V32a20 20 0 0 1 20-20h32a20 20 0 0 1 20 20v12z" fill="#c67a38" />
        <path d="M30 13v31M66 13v31M12 42h72" stroke="#7d4419" strokeWidth="4" />
      </g>
      <rect x="40" y="38" width="16" height="17" rx="4" fill="#f5b700" stroke="#b98500" strokeWidth="2" />
    </svg>
  );
}

/** O baú na tela Hoje: busca sozinho e some se não carregar ou se já foi aberto antes. */
export function BauDeHoje() {
  const { data } = useLoad(game.missions, []);
  return data && data.bau.estado !== 'aberto' ? <BauDoDia bau={data.bau} /> : null;
}

export function BauDoDia({ bau, aoAbrir }: { bau: Bau; aoAbrir?: () => void }) {
  const { setProgress } = useProgress();
  const [ganhou, setGanhou] = useState<number | null>(null);
  const [abrindo, setAbrindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const aberto = ganhou !== null || bau.estado === 'aberto';

  async function abrir() {
    setAbrindo(true);
    setErro(null);
    try {
      const r = await game.abrirBau();
      setGanhou(r.xpGanho);
      setProgress(r.progress);
      play('conquista');
      vibrar([20, 40, 20, 40, 60]);
      aoAbrir?.();
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não deu para abrir agora. Tente de novo.');
    } finally {
      setAbrindo(false);
    }
  }

  return (
    <section className={`card bau ${bau.estado === 'pronto' && !aberto ? 'is-pronto' : ''}`} aria-label="Baú do dia">
      {ganhou !== null && <Confetti />}
      <Desenho aberto={aberto} />
      <div className="bau-texto">
        <strong>Baú do dia</strong>
        {ganhou !== null ? (
          <span className="bau-ganhou" role="status">+{ganhou} XP no baú!</span>
        ) : aberto ? (
          <span className="muted">Você já abriu o de hoje. Amanhã tem outro.</span>
        ) : bau.estado === 'pronto' ? (
          <span className="muted">Pronto para abrir. Quanto será que tem?</span>
        ) : (
          <span className="muted">Complete {bau.precisa} missões para abrir ({bau.feitas} de {bau.precisa}). Vem de {Math.min(...BAU_XP)} a {Math.max(...BAU_XP)} XP.</span>
        )}
        {erro && <span className="bau-erro" role="alert">{erro}</span>}
      </div>
      {bau.estado === 'pronto' && !aberto && (
        <button type="button" className="btn btn-primary" disabled={abrindo} onClick={() => void abrir()} aria-label="Abrir o baú do dia">
          {abrindo ? 'Abrindo…' : 'Abrir'}
        </button>
      )}
    </section>
  );
}
