// Casa do Tico: o quarto que o aluno monta. Cada conquista libera um item, um
// piso ou uma parede (o servidor decide). "Decorar" abre a caixa: toque num item
// para pôr no quarto, arraste para mudar de lugar, gire ou guarde.

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router';
import { QUARTO, VISUAIS, area, itemCasa, lerPos, vaga, type Pos } from '../../shared/casa';
import { urlVisual } from '../casa/arte';
import { FestaConquistas, ListaConquistas, Premio, ProximoMovel } from '../casa/Conquistas';
import { Quarto } from '../casa/Quarto';
import type { TicoVivoRef } from '../casa/TicoVivo';
import { arrumacaoDe, usarCasa, visualDe } from '../casa/usarCasa';
import { Icon } from '../components/Icon';
import { LoadState, useLoad } from '../game/useLoad';
import { game } from '../lib/game';

type Aba = 'itens' | 'visual' | 'conquistas';
const ABAS: { id: Aba; nome: string }[] = [{ id: 'itens', nome: 'Itens' }, { id: 'visual', nome: 'Piso e parede' }, { id: 'conquistas', nome: 'Conquistas' }];

/** Um quarto de volta sem sair do lugar (na parede: passa para a outra parede). */
function girado(id: string, pos: Pos): Pos {
  if (pos.onde !== 'c') return { ...pos, onde: pos.onde === 'd' ? 'e' : 'd' };
  const item = itemCasa(id)!, a = area(item, pos);
  const novo: Pos = { ...pos, r: ((pos.r + 1) % 4) as 0 };
  const b = area(item, novo), l = b.x1 - b.x0, f = b.y1 - b.y0;
  const meio = (v0: number, v1: number, tam: number) => Math.max(0, Math.min(QUARTO - tam, Math.floor((v0 + v1 - tam) / 2)));
  return { ...novo, x: meio(a.x0, a.x1, l), y: meio(a.y0, a.y1, f) };
}

const TECLAS: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

export function Casa() {
  const loaded = useLoad(game.casa, []);
  const conquistas = useLoad(game.achievements, []);
  const q = usarCasa(loaded.data);
  const [busca, setBusca] = useSearchParams();
  const destaque = busca.get('item');
  const [decorando, setDecorando] = useState(busca.get('decorar') === '1');
  const [aba, setAba] = useState<Aba>(decorando ? 'itens' : 'conquistas');
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const tico = useRef<TicoVivoRef>(null);
  const item = escolhido ? itemCasa(escolhido) : null;
  const pos = escolhido ? lerPos(q.arrumacao[escolhido] ?? '') : null;
  const liberados = q.casa?.itens.filter((i) => i.liberado) ?? [];
  const pronto = q.casa !== null;

  // Veio da festa da conquista: o Tico vai até o item novo e comemora.
  useEffect(() => {
    if (!pronto || !destaque || decorando) return;
    const p = lerPos(q.arrumacao[destaque] ?? ''), it = itemCasa(destaque);
    if (!it) return;
    if (!p) { setDecorando(true); setAba('itens'); return; }
    const t = setTimeout(() => {
      if (p.onde === 'c') tico.current?.ir(p.x + it.prof, p.y + it.larg, it.fala);
      else tico.current?.festejar(it.fala);
    }, 1800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pronto, destaque]);

  const escolher = (id: string | null) => {
    if (q.solto && q.solto.id !== id) q.desistir();
    q.limparErro();
    setEscolhido(id);
  };
  const tocarItem = (id: string) => {
    if (q.arrumacao[id]) return escolher(escolhido === id ? null : id);
    if (q.solto) q.desistir();
    if (q.tirarDaCaixa(id)) setEscolhido(id);
  };
  const girar = () => {
    if (!escolhido || !pos) return;
    const novo = girado(escolhido, pos);
    if (novo.onde === 'c') { q.colocar(escolhido, novo); return; }
    // Na outra parede, o mesmo canto pode estar ocupado: procura a vaga mais perto.
    const sem = { ...q.arrumacao };
    delete sem[escolhido];
    const alternativa = [0, 1, -1, 2, -2, 3, -3, 4, -4, 6, -6, 8, -8, 10, -10, 14, -14, 18, -18]
      .map((d) => ({ ...novo, u: novo.u + d }))
      .find((p) => p.u >= 0 && q.cabe(escolhido, p));
    q.colocar(escolhido, alternativa ?? vaga(escolhido, sem) ?? novo);
  };
  const guardar = () => { if (escolhido) { q.colocar(escolhido, null); setEscolhido(null); } };
  const teclar = (e: KeyboardEvent, id: string) => {
    const p = lerPos(q.arrumacao[id] ?? '');
    const passo = TECLAS[e.key];
    if (passo && p) {
      e.preventDefault();
      setEscolhido(id);
      const a = area(itemCasa(id)!, p);
      const [dx, dy] = passo;
      if (p.onde === 'c') q.mover(id, { ...p, x: Math.max(0, Math.min(QUARTO - (a.x1 - a.x0), p.x + dx)), y: Math.max(0, Math.min(QUARTO - (a.y1 - a.y0), p.y + dy)) });
      else q.mover(id, { ...p, u: Math.max(0, Math.min(QUARTO - (a.x1 - a.x0), p.u + dy)), z: Math.max(0, Math.min(12 - (a.y1 - a.y0), p.z - dx)) });
    } else if (e.key === 'r' || e.key === 'R') girar();
    else if (e.key === 'Delete') guardar();
    else if (e.key === 'Escape') escolher(null);
  };
  const terminar = () => {
    escolher(null);
    setDecorando(false);
    setAba('conquistas');
    if (busca.size) setBusca({}, { replace: true });
    setTimeout(() => tico.current?.festejar('Ficou lindo demais!'), 300);
  };
  const comecar = () => { setDecorando(true); setAba('itens'); };

  const arrumacaoDaTela = q.arrumacao;
  const parada = useMemo(() => (q.casa ? arrumacaoDe(q.casa) : {}), [q.casa]);

  return (
    <>
      <header className="page-head casa-topo">
        <div>
          <p className="eyebrow">Casa do Tico</p>
          <h1 className="page-title">Seu quarto, suas regras</h1>
          <p className="muted">Cada conquista libera um item novo. Você escolhe onde ele fica.</p>
        </div>
        {pronto && (decorando
          ? <button type="button" className="btn btn-primary" onClick={terminar}>Pronto</button>
          : <button type="button" className="btn btn-primary" onClick={comecar}>Decorar</button>)}
      </header>
      <LoadState loaded={loaded}>
        {pronto && (
          <div className="casa-tela">
            <div className="casa-esquerda">
              <div className="quarto-palco">
                <Quarto
                  arrumacao={decorando ? arrumacaoDaTela : parada} piso={visualDe(q.casa, 'piso')} parede={visualDe(q.casa, 'parede')}
                  ticoRef={tico} destaque={decorando ? null : destaque}
                  decorar={decorando ? { escolhido, invalido: q.invalido, onEscolher: escolher, onMover: q.mover, onSoltar: q.soltar, onColocar: q.colocar, onTecla: teclar } : undefined}
                />
              </div>
              {decorando && (
                <div className="casa-barra" role="status">
                  {item && pos ? (
                    <>
                      <p><strong>{item.nome}</strong> <span className="muted">Arraste ou toque no lugar.</span></p>
                      <div className="casa-barra-acoes">
                        <button type="button" className="btn btn-secondary btn-sm" onClick={girar}><Icon name="rotate" size={16} /> {pos.onde === 'c' ? 'Girar' : 'Trocar de parede'}</button>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={guardar}>Guardar na caixa</button>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => escolher(null)}>{q.solto ? 'Cancelar' : 'Ok'}</button>
                      </div>
                    </>
                  ) : <p className="muted">Toque num item do quarto ou da caixa para mudar de lugar.</p>}
                </div>
              )}
              {q.erro && <p className="alert alert-error" role="alert">{q.erro}</p>}
            </div>

            <div className="casa-direita">
              {!decorando && conquistas.data && <ProximoMovel conquistas={conquistas.data.conquistas} />}
              {decorando && (
                <div className="casa-abas" role="tablist" aria-label="Decoração">
                  {ABAS.map((a) => (
                    <button key={a.id} type="button" role="tab" aria-selected={aba === a.id} className="casa-aba" onClick={() => setAba(a.id)}>{a.nome}</button>
                  ))}
                </div>
              )}
              {aba === 'itens' && (
                <ul className="caixa" aria-label="Seus itens">
                  {liberados.map((i) => {
                    const nome = itemCasa(i.id)!.nome, noQuarto = Boolean(q.arrumacao[i.id]);
                    return (
                      <li key={i.id}>
                        <button type="button" className={`caixa-item ${noQuarto ? '' : 'is-guardado'}`} aria-pressed={escolhido === i.id} onClick={() => tocarItem(i.id)}>
                          <Premio id={i.id} />
                          <strong>{nome}</strong>{' '}
                          <small>{noQuarto ? 'No quarto' : 'Na caixa'}</small>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {aba === 'visual' && (['parede', 'piso'] as const).map((tipo) => (
                <section key={tipo} className="visuais-grupo" aria-label={tipo === 'piso' ? 'Piso' : 'Parede'}>
                  <h2>{tipo === 'piso' ? 'Piso' : 'Parede'}</h2>
                  <ul className="visuais">
                    {q.casa!.visuais.filter((x) => x.id.startsWith(tipo)).map((x) => (
                      <li key={x.id}>
                        <button type="button" className="visual" aria-pressed={x.emUso} disabled={!x.liberado} onClick={() => q.usarVisual(x.id)}>
                          <img src={urlVisual(x.id, true)} alt="" />
                          <strong>{VISUAIS.find((y) => y.id === x.id)!.nome}</strong>{' '}
                          {!x.liberado && <small>{x.comoLiberar?.descricao ?? 'Continue estudando.'}</small>}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              {aba === 'conquistas' && conquistas.data && <ListaConquistas conquistas={conquistas.data.conquistas} />}
            </div>
          </div>
        )}
      </LoadState>
      {conquistas.data && !destaque && <FestaConquistas conquistas={conquistas.data.conquistas} />}
    </>
  );
}
