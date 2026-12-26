// O quarto isométrico do Tico. Duas formas de usar:
//   vivo: o Tico anda, conversa, e tocar num móvel ou no chão o chama até lá;
//   decorar (prop `decorar`): os móveis viram botões, arrastam, e o chão mostra
//   a grade e se o lugar serve.
// Só desenha: quem guarda a arrumação é quem usa (src/pages/Casa.tsx).

import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as Toque } from 'react';
import { QUARTO, itemCasa, lerPos, type Arrumacao, type Pos } from '../../shared/casa';
import { desenho, urlMovel, urlVisual } from './arte';
import { ALTURA, LADO, LARGURA, bloco, chaoDe, chaoEm, contorno, paredeEm, pontos, profundidade, tela, type Bloco, type Casinha, type Ponto } from './geometria';
import '../styles/casa.css';
import { TicoVivo, type TicoVivoRef } from './TicoVivo';

const px = (n: number) => `${(n / LARGURA) * 100}%`;
const py = (n: number) => `${(n / ALTURA) * 100}%`;
const recorte = (p: Ponto[]) => `polygon(${p.map(([x, y]) => `${px(x)} ${py(y)}`).join(',')})`;

export interface Decorar {
  escolhido: string | null;
  invalido: boolean;
  onEscolher: (id: string | null) => void;
  onMover: (id: string, pos: Pos) => void; // ainda segurando
  onSoltar: () => void;
  onColocar: (id: string, pos: Pos) => void; // tocou no destino
  onTecla: (e: React.KeyboardEvent, id: string) => void;
}

export function ehNoite(d = new Date()) {
  const h = d.getHours();
  return h >= 19 || h < 6;
}

const Movel = memo(function Movel({ id, giro, b, parede, atraso }: { id: string; giro: number; b: Bloco; parede: boolean; atraso: number }) {
  const d = desenho(id, giro);
  if (!d) return null;
  const [w, , ox, oy] = d;
  const [x, y] = parede ? tela(b.x0, b.y0, b.z0) : tela((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, b.z0);
  return (
    <img
      src={urlMovel(id, giro)} alt="" draggable={false} decoding="async" className="q-movel"
      style={{ left: px(x - ox), top: py(y - oy), width: px(w), '--atraso': `${atraso}ms` } as CSSProperties}
    />
  );
});

const JANELA = [tela(0, 6.3, 4.6), tela(0, 9.3, 4.6), tela(0, 9.3, 1.9), tela(0, 6.3, 1.9)];
const SOL_NO_CHAO = [tela(2.4, 5.6), tela(2.4, 8.4), tela(6.6, 7), tela(6.6, 4.2)];
const CHAO = [tela(0, 0), tela(0, LADO), tela(LADO, LADO), tela(LADO, 0)];
const FORMA: Ponto[] = [[830, 30], [1628, 430], [1628, 950], [830, 1350], [32, 950], [32, 430]];
const CORTE = recorte(FORMA); // a sombra dos móveis da beirada não sai do quarto
const LUZES: Record<string, number> = { luminaria: 2.9, arandela: 0.6, computador: 0.5, tv: 2, fliperama: 2.6, aquario: 1.9 };

export function Quarto({ arrumacao, piso, parede, decorar, falaInicial, noite = ehNoite(), className = '', destaque, ticoRef }: {
  arrumacao: Arrumacao; piso: string; parede: string; decorar?: Decorar; falaInicial?: string; noite?: boolean; className?: string;
  destaque?: string | null; ticoRef?: React.RefObject<TicoVivoRef | null>;
}) {
  const palco = useRef<HTMLDivElement>(null);
  const meuTico = useRef<TicoVivoRef>(null);
  const tico = ticoRef ?? meuTico;
  const [lugar, setLugar] = useState<Casinha>({ x: 13, y: 13 });
  const [montando, setMontando] = useState(true); // os móveis caem um a um só na abertura
  const segurando = useRef<{ id: string; dx: number; dy: number; andou: boolean } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setMontando(false), 2200);
    return () => clearTimeout(t);
  }, []);

  const itens = useMemo(() => Object.entries(arrumacao).flatMap(([id, texto]) => {
    const item = itemCasa(id), pos = lerPos(texto);
    return item && pos ? [{ id, item, pos, b: bloco(item, pos, arrumacao) }] : [];
  }), [arrumacao]);

  const ordem = useMemo(() => {
    const blocos: [string, Bloco][] = itens.filter((i) => i.pos.onde === 'c' && !i.item.plano).map((i) => [i.id, i.b]);
    if (!decorar) blocos.push(['tico', { x0: lugar.x / 2 + 0.05, x1: lugar.x / 2 + 0.95, y0: lugar.y / 2 + 0.05, y1: lugar.y / 2 + 0.95, z0: 0, z1: 2.4 }]);
    return profundidade(blocos);
  }, [itens, lugar, decorar]);

  const noDesenho = (e: Toque): Ponto => {
    const r = palco.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * LARGURA, ((e.clientY - r.top) / r.height) * ALTURA];
  };

  /** A posição (em meios) para o item ficar com o ponto tocado no lugar combinado. */
  const posicaoEm = (id: string, p: Ponto, dx: number, dy: number, atual: Pos): Pos => {
    const item = itemCasa(id)!;
    if (atual.onde === 'c') {
      const [x, y] = chaoEm(p);
      const [l, f] = atual.r % 2 === 0 ? [item.prof * 2, item.larg * 2] : [item.larg * 2, item.prof * 2];
      const cabe = (v: number, tam: number) => Math.max(0, Math.min(QUARTO - tam, Math.round(v)));
      return { onde: 'c', x: cabe(x * 2 - dx, l), y: cabe(y * 2 - dy, f), r: atual.r };
    }
    const q = paredeEm(p);
    const limite = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v)));
    return { onde: q.onde, u: limite(q.u * 2 - dx, QUARTO - item.larg * 2), z: limite(q.z * 2 - dy, 12 - Math.floor(item.alt * 2)) };
  };

  const pegar = (id: string, pos: Pos) => (e: Toque) => {
    if (!decorar) return;
    const p = noDesenho(e);
    let dx: number, dy: number;
    if (pos.onde === 'c') { const [x, y] = chaoEm(p); dx = x * 2 - pos.x; dy = y * 2 - pos.y; }
    else { const q = paredeEm(p); dx = q.u * 2 - pos.u; dy = q.z * 2 - pos.z; }
    segurando.current = { id, dx, dy, andou: false };
    palco.current?.setPointerCapture?.(e.pointerId);
    decorar.onEscolher(id);
  };
  const arrastar = (e: Toque) => {
    const s = segurando.current, atual = s && lerPos(arrumacao[s.id] ?? '');
    if (!s || !atual || !decorar) return;
    const nova = posicaoEm(s.id, noDesenho(e), s.dx, s.dy, atual);
    if (JSON.stringify(nova) !== JSON.stringify(atual)) { s.andou = true; decorar.onMover(s.id, nova); }
  };
  const soltar = () => {
    if (segurando.current?.andou) decorar?.onSoltar();
    segurando.current = null;
  };

  // Tocar no chão ou na parede: decorando, leva o item escolhido; senão, chama o Tico.
  const tocarFundo = (e: Toque) => {
    const p = noDesenho(e);
    if (decorar) {
      const id = decorar.escolhido, atual = id ? lerPos(arrumacao[id] ?? '') : null;
      if (!id || !atual) return;
      const item = itemCasa(id)!;
      const meio = atual.onde === 'c' ? (atual.r % 2 === 0 ? [item.prof, item.larg] : [item.larg, item.prof]) : [item.larg, item.alt];
      const [x, y] = chaoEm(p), noChao = x > 0 && y > 0 && x < LADO && y < LADO;
      if ((atual.onde === 'c') !== noChao) return;
      decorar.onColocar(id, posicaoEm(id, p, meio[0]!, meio[1]!, atual));
      return;
    }
    const [x, y] = chaoEm(p);
    if (x > 0 && y > 0 && x < LADO && y < LADO) tico.current?.ir(x * 2, y * 2);
  };

  const escolhido = decorar?.escolhido ? itens.find((i) => i.id === decorar.escolhido) : undefined;

  return (
    <div
      className={`quarto ${noite ? 'is-noite' : 'is-dia'} ${decorar ? 'is-decorando' : ''} ${montando ? 'is-montando' : ''} ${className}`}
      role="group" aria-label="Quarto do Tico" ref={palco} onPointerMove={arrastar} onPointerUp={soltar} onPointerCancel={soltar}
    >
      <div className="q-ceu" style={{ clipPath: recorte(JANELA) }} aria-hidden="true">
        <i className="q-astro" /><i className="q-nuvem" /><i className="q-nuvem q-nuvem-2" />
      </div>
      <img src={urlVisual(piso)} alt="" className="q-fundo" draggable={false} />
      <img src={urlVisual(parede)} alt="" className="q-fundo" draggable={false} />
      <div className="q-toque" style={{ clipPath: CORTE }} onPointerDown={tocarFundo} />
      <svg className="q-camada" viewBox={`0 0 ${LARGURA} ${ALTURA}`} aria-hidden="true">
        {!noite && <polygon className="q-sol" points={pontos(SOL_NO_CHAO)} />}
        {decorar && <Grade />}
      </svg>

      {itens.map((i, n) => {
        const naParede = i.pos.onde !== 'c';
        const giro = i.pos.onde === 'c' ? i.pos.r : i.pos.onde === 'd' ? 0 : 1;
        const z = naParede ? 2 : i.item.plano ? 3 : 10 + (ordem.get(i.id) ?? 0);
        const area = { clipPath: recorte(contorno(i.b)) };
        return (
          <div key={i.id} className={`q-item ${decorar?.escolhido === i.id ? 'is-escolhido' : ''} ${destaque === i.id ? 'is-destaque' : ''}`} style={{ zIndex: z, clipPath: CORTE }}>
            <Movel id={i.id} giro={giro} b={i.b} parede={naParede} atraso={montando ? n * 45 : 0} />
            {decorar ? (
              <button
                type="button" className="q-area" style={area} aria-label={i.item.nome} aria-pressed={decorar.escolhido === i.id}
                onKeyDown={(e) => decorar.onTecla(e, i.id)} onKeyUp={(e) => { if (e.key.startsWith('Arrow')) decorar.onSoltar(); }}
                onPointerDown={pegar(i.id, i.pos)} onClick={(e) => { if (e.detail === 0) decorar.onEscolher(i.id); }}
              />
            ) : (
              <span
                className="q-area" style={area} aria-hidden="true"
                onClick={() => { const c = i.b; if (naParede) tico.current?.falar(i.item.fala); else tico.current?.ir(c.x0 + c.x1, c.y0 + c.y1, i.item.fala); }}
              />
            )}
          </div>
        );
      })}

      {escolhido && (
        <svg className="q-camada q-marca" viewBox={`0 0 ${LARGURA} ${ALTURA}`} aria-hidden="true">
          <polygon className={decorar?.invalido ? 'is-ruim' : 'is-bom'} points={pontos(escolhido.pos.onde === 'c' ? chaoDe(escolhido.b) : quadroNaParede(escolhido.b, escolhido.pos.onde))} />
        </svg>
      )}

      {noite && (
        <>
          <div className="q-noite" style={{ clipPath: CORTE }} aria-hidden="true" />
          <div className="q-luzes" style={{ clipPath: CORTE }} aria-hidden="true">
            {itens.filter((i) => LUZES[i.id]).map((i) => {
              const [x, y] = tela((i.b.x0 + i.b.x1) / 2, (i.b.y0 + i.b.y1) / 2, i.b.z0 + LUZES[i.id]!);
              return <i key={i.id} className={`q-luz q-luz-${i.id}`} style={{ left: px(x), top: py(y) }} />;
            })}
          </div>
        </>
      )}
      {!decorar && (
        <TicoVivo ref={tico} arrumacao={arrumacao} noite={noite} falaInicial={falaInicial} ordem={10 + (ordem.get('tico') ?? 0)} onLugar={setLugar} />
      )}
    </div>
  );
}

const quadroNaParede = (b: Bloco, onde: 'd' | 'e'): Ponto[] => (onde === 'd'
  ? [tela(0, b.y0, b.z0), tela(0, b.y1, b.z0), tela(0, b.y1, b.z1), tela(0, b.y0, b.z1)]
  : [tela(b.x0, 0, b.z0), tela(b.x1, 0, b.z0), tela(b.x1, 0, b.z1), tela(b.x0, 0, b.z1)]);

const Grade = memo(function Grade() {
  const linhas = [];
  for (let k = 0; k <= LADO; k++) {
    const [a, b, c, d] = [tela(k, 0), tela(k, LADO), tela(0, k), tela(LADO, k)];
    linhas.push(<path key={k} d={`M${a}L${b}M${c}L${d}`} />);
  }
  return <g className="q-grade"><polygon points={pontos(CHAO)} />{linhas}</g>;
});
