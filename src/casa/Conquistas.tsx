// Peças de conquista: cartão com prêmios e progresso, lista com filtros, o
// cartão do próximo móvel e a festa de quando sai uma conquista nova.

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { VISUAIS, itemCasa } from '../../shared/casa';
import { CATEGORIAS, proximaConquista, type ConquistaCategoria } from '../../shared/conquistas';
import type { Achievement } from '../../shared/game';
import { useAuth } from '../auth/AuthProvider';
import { Confetti } from '../components/Confetti';
import { game } from '../lib/game';
import { play } from '../lib/sound';
import { Bar } from '../pages/Painel';
import '../styles/casa.css';
import { urlMovel, urlVisual } from './arte';

const nomePremio = (id: string) => itemCasa(id)?.nome ?? (VISUAIS.find((v) => v.id === id) ? `${id.startsWith('piso') ? 'Piso' : 'Parede'}: ${VISUAIS.find((v) => v.id === id)!.nome}` : id);

export function Premio({ id, grande = false }: { id: string; grande?: boolean }) {
  const visual = !itemCasa(id);
  return (
    <span className={`premio ${visual ? 'premio-visual' : ''} ${grande ? 'premio-grande' : ''}`} title={nomePremio(id)}>
      <img src={visual ? urlVisual(id, true) : urlMovel(id)} alt="" loading="lazy" decoding="async" draggable={false} />
    </span>
  );
}

export function CartaoConquista({ c }: { c: Achievement }) {
  return (
    <li className={`conquista ${c.conquistada ? 'is-feita' : ''}`}>
      <div className="conquista-premios" aria-hidden="true">{c.premios.slice(0, 3).map((p) => <Premio key={p} id={p} />)}</div>
      <div className="conquista-texto">
        <strong>{c.titulo}</strong>
        <span className="muted">{c.descricao}</span>
        <span className="conquista-ganha">Ganha: {c.premios.map(nomePremio).join(', ')}</span>
        {c.conquistada
          ? <span className="conquista-ok"><span aria-hidden="true">✓</span> Conquistada</span>
          : (
            <span className="conquista-progresso">
              <Bar value={c.atual} max={c.meta} label={`${c.titulo}: ${c.atual} de ${c.meta}`} />
              <span className="muted">{c.atual.toLocaleString('pt-BR')}/{c.meta.toLocaleString('pt-BR')}</span>
            </span>
          )}
      </div>
    </li>
  );
}

export function ListaConquistas({ conquistas }: { conquistas: Achievement[] }) {
  const [filtro, setFiltro] = useState<ConquistaCategoria | 'todas'>('todas');
  const lista = conquistas.filter((c) => filtro === 'todas' || c.categoria === filtro);
  return (
    <>
      <div className="filtros" role="group" aria-label="Filtrar conquistas">
        {[{ id: 'todas' as const, nome: 'Todas' }, ...CATEGORIAS].map((f) => {
          const dela = conquistas.filter((c) => f.id === 'todas' || c.categoria === f.id);
          return (
            <button key={f.id} type="button" className="filtro" aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>
              {f.nome} <small>{dela.filter((c) => c.conquistada).length}/{dela.length}</small>
            </button>
          );
        })}
      </div>
      <ul className="conquistas" aria-label="Conquistas">{lista.map((c) => <CartaoConquista key={c.id} c={c} />)}</ul>
    </>
  );
}

export function ProximoMovel({ conquistas, children }: { conquistas: Achievement[]; children?: React.ReactNode }) {
  const c = proximaConquista(conquistas);
  const feitas = conquistas.filter((x) => x.conquistada).length;
  return (
    <section className="card proximo" aria-label="Próximo item do quarto">
      {c ? (
        <>
          <p className="proximo-topo"><span>Próximo item</span><small>{feitas}/{conquistas.length} conquistas</small></p>
          <div className="proximo-corpo">
            <Premio id={c.premios[0]!} grande />
            <div>
              <strong>{nomePremio(c.premios[0]!)}</strong>
              <span className="muted">{c.descricao}</span>
              <span className="conquista-progresso">
                <Bar value={c.atual} max={c.meta} label={`${c.titulo}: ${c.atual} de ${c.meta}`} />
                <span className="muted">{c.atual.toLocaleString('pt-BR')}/{c.meta.toLocaleString('pt-BR')}</span>
              </span>
            </div>
          </div>
        </>
      ) : <p><strong>Quarto completo!</strong> Você liberou tudo. O Tico está emocionado.</p>}
      {children}
    </section>
  );
}

// ---------------------------------------------------------------- Festa
const chaveVistas = (aluno: string) => `aprova-tico:conquistas-vistas:${aluno}`;

/** Conquistas novas desde a última vez neste aparelho. Na primeira vez, só anota as que já existem. */
export function separarNovas(aluno: string, conquistas: Achievement[]): Achievement[] {
  const feitas = conquistas.filter((c) => c.conquistada);
  try {
    const guardado = localStorage.getItem(chaveVistas(aluno));
    localStorage.setItem(chaveVistas(aluno), JSON.stringify(feitas.map((c) => c.id)));
    if (guardado === null) return feitas.length <= 2 ? feitas.filter((c) => c.id !== 'casa-nova') : [];
    const vistas = new Set(JSON.parse(guardado) as string[]);
    return feitas.filter((c) => !vistas.has(c.id));
  } catch {
    return [];
  }
}

/** Mostra a festa das conquistas novas. Sem `conquistas`, busca sozinha (fim de uma sessão de questões). */
export function FestaConquistas({ conquistas }: { conquistas?: Achievement[] }) {
  const { session } = useAuth();
  const aluno = session?.user.id;
  const [fila, setFila] = useState<Achievement[]>([]);
  const botao = useRef<HTMLButtonElement>(null);
  const atual = fila[0];

  useEffect(() => {
    if (!aluno) return;
    let vivo = true;
    const mostrar = (l: Achievement[]) => { if (vivo) setFila((f) => [...f, ...separarNovas(aluno, l)]); };
    if (conquistas) mostrar(conquistas);
    else game.achievements().then((r) => mostrar(r.conquistas)).catch(() => {}); // a festa nunca atrapalha o estudo
    return () => { vivo = false; };
  }, [aluno, conquistas]);

  useEffect(() => {
    if (!atual) return;
    play('conquista');
    botao.current?.focus({ preventScroll: true });
  }, [atual]);

  if (!atual) return null;
  const fechar = () => setFila((f) => f.slice(1));
  const movel = atual.premios.find((p) => itemCasa(p));
  // Direto no <body>: a animação de entrada das telas prenderia o fundo escuro dentro delas.
  return createPortal(
    <div className="festa" role="dialog" aria-modal="true" aria-labelledby="festa-titulo" onKeyDown={(e) => { if (e.key === 'Escape') fechar(); }}>
      <Confetti pieces={44} />
      <div className="festa-cartao" key={atual.id}>
        <p className="festa-selo">Conquista!</p>
        <h2 id="festa-titulo">{atual.titulo}</h2>
        <div className="festa-premios"><span className="festa-raios" aria-hidden="true" />{atual.premios.map((p) => <Premio key={p} id={p} grande />)}</div>
        <p className="festa-ganhou">Chegou no quarto: <strong>{atual.premios.map(nomePremio).join(', ')}</strong></p>
        <div className="festa-acoes">
          <Link to={movel ? `/casa?item=${movel}` : '/casa'} className="btn btn-primary" onClick={() => setFila([])}>Ver no quarto</Link>
          <button type="button" className="btn btn-secondary" ref={botao} onClick={fechar}>{fila.length > 1 ? `Próxima (${fila.length - 1})` : 'Continuar'}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
