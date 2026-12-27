// O Tico andando pelo quarto. Escolhe sozinho o que fazer (passear, ler, tomar
// café, acenar, dormir de noite), desvia dos móveis e conversa. O desenho é
// atualizado direto no elemento a cada quadro; o React só sabe em que quadrado
// ele está, para a ordem de quem fica na frente.

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { Arrumacao } from '../../shared/casa';
import { motionOn, usePrefs } from '../lib/prefs';
import { FOLHAS, urlTico, type Animacao } from './arte';
import { ALTURA, LARGURA, alcance, giroDoPasso, maisPerto, ocupadas, tela, type Casinha } from './geometria';
import { DE_NOITE, PAPOS } from './papos';

const RITMO: Record<Animacao, number> = { andar: 11, parado: 5, aceno: 8, festa: 12, ler: 4, dormir: 2.5, cafe: 5, olhar: 4 };
const VELOCIDADE = 3.4; // meios quadrados por segundo
const FALA_MS = 5200;

export interface TicoVivoRef {
  falar: (texto: string) => void;
  ir: (x: number, y: number, fala?: string) => void; // em meios quadrados
  festejar: (fala?: string) => void;
}

const sorteia = <T,>(l: readonly T[]): T => l[Math.floor(Math.random() * l.length)]!;
const carregadas = new Set<Animacao>();

export const TicoVivo = forwardRef<TicoVivoRef, {
  arrumacao: Arrumacao; noite: boolean; quieto?: boolean; ordem: number; falaInicial?: string; onLugar: (c: Casinha) => void;
}>(function TicoVivo({ arrumacao, noite, quieto = false, ordem, falaInicial, onLugar }, ref) {
  const { prefs } = usePrefs();
  const caixa = useRef<HTMLDivElement>(null);
  const corpo = useRef<HTMLSpanElement>(null);
  const [fala, setFala] = useState<string | null>(null);
  const livre = useRef(new Set<number>());
  const cfg = useRef({ noite, quieto, onLugar });
  cfg.current = { noite, quieto, onLugar };
  const eu = useRef({
    x: 9, y: 9, posto: false, caminho: [] as Casinha[], anim: 'parado' as Animacao, giro: 1, desde: 0, ate: 0, depois: null as (() => void) | null,
  });
  const relogioFala = useRef<ReturnType<typeof setTimeout>>(undefined);

  const falar = (texto: string) => {
    clearTimeout(relogioFala.current);
    setFala(texto);
    relogioFala.current = setTimeout(() => setFala(null), FALA_MS);
  };
  const fazer = (anim: Animacao, segundos: number) => {
    const s = eu.current;
    Object.assign(s, { anim, giro: anim === 'andar' ? s.giro : s.giro % 2, desde: performance.now(), ate: performance.now() + segundos * 1000, caminho: [] });
  };
  const andar = (ate: Casinha | null, depois: (() => void) | null = null) => {
    const s = eu.current;
    const de = { x: Math.round(s.x), y: Math.round(s.y) };
    const caminho = ate ? alcance(de, livre.current).caminho(ate) : [];
    if (!caminho.length || !motionOn()) return depois?.();
    Object.assign(s, { caminho, depois, anim: 'andar', ate: Infinity });
  };
  const perto = (x: number, y: number) => {
    const s = eu.current;
    return maisPerto(alcance({ x: Math.round(s.x), y: Math.round(s.y) }, livre.current).lugares, x, y);
  };

  useImperativeHandle(ref, () => ({
    falar: (t) => { falar(t); if (eu.current.anim !== 'andar') fazer('aceno', 2); },
    ir: (x, y, t) => andar(perto(x, y), () => { fazer(t ? 'aceno' : 'parado', 2.2); if (t) falar(t); }),
    festejar: (t) => { fazer('festa', 2.6); if (t) falar(t); },
  }));

  // Mudou algum móvel: refaz o mapa e, se o Tico ficou preso, pula para um lugar livre.
  useEffect(() => {
    livre.current = ocupadas(arrumacao);
    const s = eu.current;
    const aqui = Math.round(s.x) * 23 + Math.round(s.y);
    if (!s.posto || livre.current.has(aqui)) {
      const vazios: Casinha[] = [];
      for (let x = 0; x < 23; x++) for (let y = 0; y < 23; y++) if (!livre.current.has(x * 23 + y)) vazios.push({ x, y });
      // Começa na maior área livre, para não nascer num canto fechado.
      const p = maisPerto(vazios.filter((v) => alcance(v, livre.current).lugares.length > vazios.length / 3), s.posto ? s.x : 13, s.posto ? s.y : 13) ?? vazios[0];
      if (p) Object.assign(s, p, { posto: true });
    }
    s.caminho = [];
    if (s.anim === 'andar') Object.assign(s, { anim: 'parado', ate: 0 });
    pintar(0);
    cfg.current.onLugar({ x: Math.round(s.x), y: Math.round(s.y) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrumacao]);

  function pintar(quadro: number) {
    const s = eu.current, anim = carregadas.has(s.anim) || s.anim === 'parado' ? s.anim : 'parado';
    const f = FOLHAS[anim], giro = s.giro % f.dirs;
    const [px, py] = tela((s.x + 1) / 2, (s.y + 1) / 2);
    if (caixa.current) {
      caixa.current.style.left = `${(px / LARGURA) * 100}%`;
      caixa.current.style.top = `${(py / ALTURA) * 100}%`;
      caixa.current.style.setProperty('--lado', `${(-px / LARGURA) * 100}%`);
    }
    if (corpo.current) {
      const e = corpo.current.style;
      const url = `url("${urlTico(anim)}")`;
      if (e.backgroundImage !== url) e.backgroundImage = url;
      // A caixa tem 100px do desenho: tudo aqui é % dela.
      e.width = `${f.w}%`; e.height = `${f.h}%`; e.left = `${-f.ox}%`; e.top = `${-f.oy}%`;
      e.backgroundSize = `${f.n * 100}% ${f.dirs * 100}%`;
      e.backgroundPosition = `${((quadro % f.n) / (f.n - 1)) * 100}% ${(giro / (f.dirs - 1)) * 100}%`;
    }
  }

  function decidir() {
    const s = eu.current, { noite: n, quieto: q } = cfg.current;
    const depois = s.depois;
    s.depois = null;
    if (depois) return depois();
    if (q) return fazer('parado', 3);
    const r = Math.random();
    if (n && r < 0.55) { if (Math.random() < 0.3) falar(sorteia(DE_NOITE)); return fazer('dormir', 14); }
    if (s.anim !== 'andar' && r < 0.62) return andar(sorteia(alcance({ x: Math.round(s.x), y: Math.round(s.y) }, livre.current).lugares), () => fazer('parado', 1.5));
    if (r < 0.72) { falar(sorteia(PAPOS)); return fazer('aceno', 2.4); }
    if (r < 0.8) return fazer('cafe', 6);
    if (r < 0.88) return fazer('ler', 8);
    if (r < 0.95) return fazer('olhar', 4);
    fazer('parado', 3);
  }

  useEffect(() => {
    for (const a of Object.keys(FOLHAS) as Animacao[]) {
      if (carregadas.has(a)) continue;
      const img = new Image();
      img.onload = () => carregadas.add(a);
      img.src = urlTico(a);
    }
    if (falaInicial) falar(falaInicial);
    return () => clearTimeout(relogioFala.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!motionOn()) { Object.assign(eu.current, { anim: 'parado', caminho: [] }); pintar(0); return; }
    let id = 0, antes = performance.now(), lugar = '';
    fazer(falaInicial ? 'aceno' : 'parado', 2.4);
    const passo = (agora: number) => {
      const s = eu.current, dt = Math.min(0.1, (agora - antes) / 1000);
      antes = agora;
      if (s.caminho.length) {
        let falta = VELOCIDADE * dt;
        while (falta > 0 && s.caminho.length) {
          const alvo = s.caminho[0]!, dx = alvo.x - s.x, dy = alvo.y - s.y, d = Math.abs(dx) + Math.abs(dy);
          if (d > 0.001) s.giro = giroDoPasso(s, alvo);
          if (d <= falta) { s.x = alvo.x; s.y = alvo.y; s.caminho.shift(); falta -= d; }
          else { s.x += Math.sign(dx) * Math.min(falta, Math.abs(dx)); s.y += Math.sign(dy) * Math.min(falta, Math.abs(dy)); falta = 0; }
        }
        const chave = `${Math.round(s.x)}:${Math.round(s.y)}`;
        if (chave !== lugar) { lugar = chave; cfg.current.onLugar({ x: Math.round(s.x), y: Math.round(s.y) }); }
        if (!s.caminho.length) decidir();
      } else if (agora >= s.ate) decidir();
      pintar(Math.floor(((agora - s.desde) / 1000) * RITMO[s.anim]));
      id = requestAnimationFrame(passo);
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs.motion]);

  return (
    <div className="q-tico" ref={caixa} style={{ zIndex: ordem }}>
      <span className="q-tico-sombra" aria-hidden="true" />
      <span className="q-tico-corpo" ref={corpo} aria-hidden="true" />
      <button
        type="button" className="q-tico-toque" aria-label="Conversar com o Tico"
        onClick={() => { const s = eu.current; s.caminho = []; s.depois = null; fazer(Math.random() < 0.4 ? 'festa' : 'aceno', 2.4); falar(sorteia(noite ? [...DE_NOITE, ...PAPOS] : PAPOS)); }}
      />
      {fala && <p className="q-fala" key={fala}><span>{fala}</span></p>}
    </div>
  );
});
