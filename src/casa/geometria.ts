// Do quarto (quadrados) para a tela (pixels do desenho de 1660x1380) e de volta.
// Mesma câmera isométrica de arte/casa/quarto.py.

import { QUARTO, apoioDe, area, itemCasa, lerPos, type Arrumacao, type ItemCasa, type Pos } from '../../shared/casa';

export const LARGURA = 1660, ALTURA = 1380;
const CX = 830, CY = 540, TX = 64, TY = 32, TZ = 78.4;
export const LADO = QUARTO / 2;
export const PAREDE = 6;

export type Ponto = [number, number];
export const tela = (x: number, y: number, z = 0): Ponto => [CX + (y - x) * TX, CY + (x + y) * TY - z * TZ];
export const chaoEm = ([sx, sy]: Ponto): Ponto => {
  const a = (sx - CX) / TX, b = (sy - CY) / TY;
  return [(b - a) / 2, (a + b) / 2];
};
export const paredeEm = ([sx, sy]: Ponto): { onde: 'd' | 'e'; u: number; z: number } => {
  const u = Math.abs(sx - CX) / TX;
  return { onde: sx >= CX ? 'd' : 'e', u, z: (CY + u * TY - sy) / TZ };
};

export interface Bloco { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }

/** O volume que o item ocupa, em quadrados. */
export function bloco(item: ItemCasa, pos: Pos, arrumacao: Arrumacao): Bloco {
  const a = area(item, pos);
  if (pos.onde === 'c') {
    const base = apoioDe(item.id, pos, arrumacao);
    const z0 = base ? itemCasa(base)!.apoio! : 0;
    return { x0: a.x0 / 2, x1: a.x1 / 2, y0: a.y0 / 2, y1: a.y1 / 2, z0, z1: z0 + item.alt };
  }
  const u0 = pos.u / 2, u1 = u0 + item.larg, z0 = pos.z / 2, z1 = z0 + item.alt;
  return pos.onde === 'd' ? { x0: 0, x1: 0.1, y0: u0, y1: u1, z0, z1 } : { x0: u0, x1: u1, y0: 0, y1: 0.1, z0, z1 };
}

/** Contorno do volume na tela (hexágono): é a área de toque do item. */
export function contorno(b: Bloco): Ponto[] {
  return [
    tela(b.x0, b.y0, b.z1), tela(b.x0, b.y1, b.z1), tela(b.x0, b.y1, b.z0),
    tela(b.x1, b.y1, b.z0), tela(b.x1, b.y0, b.z0), tela(b.x1, b.y0, b.z1),
  ];
}
export const chaoDe = (b: Bloco): Ponto[] => [tela(b.x0, b.y0, b.z0), tela(b.x0, b.y1, b.z0), tela(b.x1, b.y1, b.z0), tela(b.x1, b.y0, b.z0)];
export const pontos = (p: Ponto[]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

const E = 0.02;
const atras = (a: Bloco, b: Bloco) => a.x1 <= b.x0 + E || a.y1 <= b.y0 + E || a.z1 <= b.z0 + E;

/** Quem é desenhado primeiro: de trás para a frente. Devolve a posição de cada id na pilha. */
export function profundidade(blocos: [string, Bloco][]): Map<string, number> {
  const ordem = new Map<string, number>();
  const visitando = new Set<string>();
  const visita = ([id, b]: [string, Bloco]) => {
    if (ordem.has(id) || visitando.has(id)) return;
    visitando.add(id);
    for (const outro of blocos) if (outro[0] !== id && atras(outro[1], b) && !atras(b, outro[1])) visita(outro);
    ordem.set(id, ordem.size);
  };
  // Começa de quem está mais ao fundo, para a ordem mudar pouco quando algo se mexe.
  for (const x of [...blocos].sort((p, q) => p[1].x0 + p[1].y0 + p[1].z0 - q[1].x0 - q[1].y0 - q[1].z0)) visita(x);
  return ordem;
}

// ---------------------------------------------------------------- Caminho do Tico
// O Tico ocupa 1 quadrado (2 meios) e anda de meio em meio.
const N = QUARTO - 1;
export type Casinha = { x: number; y: number };

export function ocupadas(arrumacao: Arrumacao): Set<number> {
  const nao = new Set<number>();
  for (const [id, texto] of Object.entries(arrumacao)) {
    const item = itemCasa(id), pos = lerPos(texto);
    if (!item || item.plano || pos?.onde !== 'c') continue;
    const a = area(item, pos);
    for (let x = Math.max(0, a.x0 - 1); x < Math.min(N, a.x1); x++) for (let y = Math.max(0, a.y0 - 1); y < Math.min(N, a.y1); y++) nao.add(x * N + y);
  }
  return nao;
}

const PASSOS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const; // na ordem dos giros do desenho

/** Todo lugar que dá para chegar a pé, com o caminho até lá. */
export function alcance(de: Casinha, nao: Set<number>): { lugares: Casinha[]; caminho: (ate: Casinha) => Casinha[] } {
  const veioDe = new Map<number, number>([[de.x * N + de.y, -1]]);
  const fila = [de.x * N + de.y];
  for (let i = 0; i < fila.length; i++) {
    const c = fila[i]!, x = Math.floor(c / N), y = c % N, p = veioDe.get(c)!;
    const reto = p < 0 ? 0 : PASSOS.findIndex(([dx, dy]) => (x - dx) * N + (y - dy) === p);
    for (let k = 0; k < 4; k++) {
      const [dx, dy] = PASSOS[(reto + k) % 4]!;
      const nx = x + dx, ny = y + dy, n = nx * N + ny;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N || nao.has(n) || veioDe.has(n)) continue;
      veioDe.set(n, c);
      fila.push(n);
    }
  }
  const casinha = (c: number): Casinha => ({ x: Math.floor(c / N), y: c % N });
  return {
    lugares: fila.map(casinha),
    caminho: (ate) => {
      const volta: Casinha[] = [];
      for (let c = ate.x * N + ate.y; c >= 0 && veioDe.has(c); c = veioDe.get(c)!) volta.push(casinha(c));
      return volta.reverse().slice(1);
    },
  };
}

export const giroDoPasso = (de: Casinha, ate: Casinha) => (ate.x > de.x ? 0 : ate.y > de.y ? 1 : ate.x < de.x ? 2 : 3);

/** O lugar livre mais perto de um ponto do quarto (em meios). */
export function maisPerto(lugares: Casinha[], x: number, y: number): Casinha | null {
  let melhor: Casinha | null = null, d = Infinity;
  for (const l of lugares) {
    const k = (l.x + 1 - x) ** 2 + (l.y + 1 - y) ** 2;
    if (k < d) { d = k; melhor = l; }
  }
  return melhor;
}
