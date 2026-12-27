// Arrumação do quarto na tela: muda na hora e salva no servidor logo depois,
// um envio por vez. Se o servidor recusar, volta para o que está salvo lá.

import { useCallback, useEffect, useRef, useState } from 'react';
import { VISUAL_INICIAL, arrumar, itemCasa, porQueNaoCabe, textoPos, vaga, type Arrumacao, type Casa, type Pos, type VisualTipo } from '../../shared/casa';
import { ApiError } from '../lib/api';
import { game } from '../lib/game';
import { play } from '../lib/sound';

export const arrumacaoDe = (casa: Casa): Arrumacao => Object.fromEntries(casa.itens.flatMap((i) => (i.lugarAtual ? [[i.id, i.lugarAtual]] : [])));
export const visualDe = (casa: Casa | null, tipo: VisualTipo) => casa?.visuais.find((v) => v.emUso && v.id.startsWith(tipo))?.id ?? VISUAL_INICIAL[tipo];

export function usarCasa(inicial: Casa | null) {
  const [casa, setCasa] = useState<Casa | null>(inicial);
  const [arrumacao, setArrumacao] = useState<Arrumacao>({});
  const [solto, setSolto] = useState<{ id: string; pos: Pos } | null>(null); // no ar: sendo arrastado ou num lugar que não serve
  const [erro, setErro] = useState<string | null>(null);
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  const pendentes = useRef(0);
  const salvo = useRef<Casa | null>(inicial);

  const adotar = useCallback((c: Casa) => {
    salvo.current = c;
    if (pendentes.current > 0) return;
    setCasa(c);
    setArrumacao(arrumacaoDe(c));
  }, []);
  useEffect(() => { if (inicial) adotar(inicial); }, [inicial, adotar]);

  const enviar = (acao: () => Promise<Casa>) => {
    pendentes.current++;
    fila.current = fila.current.then(acao).then(
      (c) => { pendentes.current--; adotar(c); },
      (e: unknown) => {
        pendentes.current--;
        setErro(e instanceof ApiError ? e.message : 'Não foi possível salvar agora. Tente de novo.');
        if (salvo.current) adotar(salvo.current);
      },
    );
  };

  const colocar = (id: string, pos: Pos | null) => {
    const motivo = pos && porQueNaoCabe(id, pos, arrumacao);
    if (motivo) { setSolto({ id, pos }); setErro(motivo); play('erro'); return false; }
    setSolto(null);
    setErro(null);
    play(pos ? 'poe' : 'guarda');
    if ((arrumacao[id] ?? null) === (pos ? textoPos(pos) : null)) return true;
    setArrumacao(arrumar(arrumacao, id, pos));
    enviar(() => game.colocarNaCasa(id, pos && textoPos(pos)));
    return true;
  };

  return {
    casa,
    // Com um item no ar, ele aparece onde está o dedo; quem está em cima vai junto.
    arrumacao: solto ? { ...arrumar(arrumacao, solto.id, solto.pos), [solto.id]: textoPos(solto.pos) } : arrumacao,
    solto,
    invalido: Boolean(solto && porQueNaoCabe(solto.id, solto.pos, arrumacao)),
    cabe: (id: string, pos: Pos) => porQueNaoCabe(id, pos, arrumacao) === null,
    erro,
    limparErro: () => setErro(null),
    mover: (id: string, pos: Pos) => { setErro(null); setSolto({ id, pos }); },
    soltar: () => { if (solto) colocar(solto.id, solto.pos); },
    desistir: () => { setSolto(null); setErro(null); },
    colocar,
    tirarDaCaixa: (id: string) => {
      const pos = vaga(id, arrumacao);
      if (!pos) { setErro(`Não sobrou espaço para: ${itemCasa(id)?.nome}. Guarde algum item antes.`); return false; }
      return colocar(id, pos);
    },
    usarVisual: (id: string) => {
      play('poe');
      setErro(null);
      setCasa((c) => c && { ...c, visuais: c.visuais.map((v) => (v.id.split('-')[0] === id.split('-')[0] ? { ...v, emUso: v.id === id } : v)) });
      enviar(() => game.trocarVisual(id));
    },
  };
}
