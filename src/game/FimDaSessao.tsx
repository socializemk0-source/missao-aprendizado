// O que vem depois da última questão: a sequência de hoje, as missões (com o
// resgate ali mesmo), o baú, o próximo item do quarto e o botão da próxima
// fase. Se alguma parte não carregar, ela some e o "Voltar" continua lá.

import { Suspense, lazy, useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { Achievement, Bau, Mission } from '../../shared/game';
import { Icon } from '../components/Icon';
import { ConviteLembrete } from '../components/Lembretes';
import { game } from '../lib/game';
import { play } from '../lib/sound';
import { BauDoDia } from './Bau';
import { useProgress } from './ProgressProvider';

const FestaConquistas = lazy(() => import('../casa/Conquistas').then((m) => ({ default: m.FestaConquistas })));
const ProximoMovel = lazy(() => import('../casa/Conquistas').then((m) => ({ default: m.ProximoMovel })));

type Proxima = { id: string; titulo: string } | 'pro' | null;

export function FimDaSessao({ sequencia, exitTo, nextLabel, onNext }: {
  sequencia: number; // dias seguidos, se esta sessão abriu o dia (0 = já tinha estudado hoje)
  exitTo: string;
  nextLabel?: string;
  onNext?: () => void;
}) {
  const [dia, setDia] = useState<{ missoes: Mission[]; bau: Bau } | null>(null);
  const [conquistas, setConquistas] = useState<Achievement[] | null>(null);
  const [proxima, setProxima] = useState<Proxima>(null);
  const [buscando, setBuscando] = useState(true);

  useEffect(() => {
    let vivo = true;
    const semErro = () => {};
    game.missions().then((d) => vivo && setDia(d)).catch(semErro);
    game.achievements().then((d) => vivo && setConquistas(d.conquistas)).catch(semErro);
    game.trail().then(({ capitulos }) => {
      if (!vivo) return;
      const fases = capitulos.flatMap((c) => c.fases);
      setProxima(fases.find((f) => f.status === 'available') ?? (fases.some((f) => f.status === 'pro') ? 'pro' : null));
    }).catch(semErro).finally(() => vivo && setBuscando(false));
    return () => { vivo = false; };
  }, []);

  const temPrincipal = Boolean(onNext && nextLabel);
  const irParaFase = proxima && proxima !== 'pro' && (
    <Link to={`/fase/${proxima.id}`} className={`btn ${temPrincipal ? 'btn-secondary' : 'btn-primary'}`}>Próxima fase: {proxima.titulo}</Link>
  );
  return (
    <>
      {sequencia > 0 && <Sequencia dias={sequencia} />}
      {dia && (
        <>
          {dia.bau.estado === 'pronto' && <BauDoDia bau={dia.bau} />}
          <ul className="fim-missoes" aria-label="Missões de hoje">
            {dia.missoes.map((m) => <Missao key={m.id} missao={m} />)}
          </ul>
          {dia.bau.estado !== 'pronto' && <BauDoDia bau={dia.bau} />}
        </>
      )}
      <Suspense fallback={null}>
        {conquistas && <ProximoMovel conquistas={conquistas} />}
        {conquistas && <FestaConquistas conquistas={conquistas} />}
      </Suspense>
      {sequencia > 0 && <ConviteLembrete />}
      {/* O próximo passo fica sempre à mão no celular; o resto, embaixo. */}
      <div className="fim-principal">
        {temPrincipal ? <button type="button" className="btn btn-primary" onClick={onNext}>{nextLabel}</button>
          : irParaFase || (buscando && <span className="btn btn-primary fim-espera" aria-hidden="true">Próxima fase</span>)}
      </div>
      <div className="quiz-end-actions">
        {temPrincipal && irParaFase}
        {proxima === 'pro' && <Link to="/planos" className="btn btn-secondary">Ver os próximos capítulos no PRO</Link>}
        <Link to={exitTo} className="btn btn-secondary">Voltar</Link>
      </div>
      <p className="muted fim-salvo">Seu progresso já está salvo. Pode parar aqui quando quiser.</p>
    </>
  );
}

function Sequencia({ dias }: { dias: number }) {
  const naSemana = ((dias - 1) % 7) + 1;
  return (
    <section className="fim-sequencia" aria-label="Sequência de dias">
      <span className="fim-chama" aria-hidden="true"><Icon name="flame" size={34} /></span>
      <div>
        <strong>{dias === 1 ? '1 dia de sequência' : `${dias} dias de sequência`}</strong>
        <span>{dias === 1 ? 'Começou! Amanhã vira 2.' : `Hoje está garantido. Amanhã vira ${dias + 1}.`}</span>
        <ol className="fim-dias" aria-hidden="true">
          {Array.from({ length: 7 }, (_, i) => <li key={i} className={i < naSemana ? (i === naSemana - 1 ? 'is-hoje' : 'is-feito') : ''} />)}
        </ol>
      </div>
    </section>
  );
}

function Missao({ missao: m }: { missao: Mission }) {
  const { setProgress } = useProgress();
  const [resgatada, setResgatada] = useState(m.resgatada);
  const [enviando, setEnviando] = useState(false);
  const completa = m.atual >= m.meta;

  async function resgatar() {
    setEnviando(true);
    try {
      setProgress((await game.claim(m.id)).progress);
      setResgatada(true);
      play('fim');
    } catch {
      // Fica o botão para tentar de novo; a tela de missões mostra o motivo.
    } finally {
      setEnviando(false);
    }
  }

  return (
    <li>
      <div className="mission-main">
        <span>{m.titulo}</span>
        <div className="bar" role="progressbar" aria-label={`${m.titulo}: ${m.atual} de ${m.meta}`} aria-valuemin={0} aria-valuemax={m.meta} aria-valuenow={m.atual}>
          <span style={{ width: `${(m.atual / m.meta) * 100}%` }} />
        </div>
      </div>
      {resgatada ? <span className="pill pill-done">+{m.xp} XP ✓</span>
        : completa ? <button type="button" className="btn btn-primary btn-sm" disabled={enviando} onClick={() => void resgatar()}>Resgatar +{m.xp} XP</button>
          : <span className="muted">{m.atual}/{m.meta}</span>}
    </li>
  );
}
