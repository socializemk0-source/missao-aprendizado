// Endereço e medida de cada desenho do quarto (gerados por arte/casa/empacotar.py).
import dados from './arte.json';

export type Animacao = 'andar' | 'parado' | 'aceno' | 'festa' | 'ler' | 'dormir' | 'cafe' | 'olhar';
export interface Folha { w: number; h: number; ox: number; oy: number; n: number; dirs: number }

const moveis = dados.moveis as unknown as Record<string, [number, number, number, number]>;
export const FOLHAS = dados.tico as Record<Animacao, Folha>;
export const desenho = (id: string, giro: number) => moveis[`${id}_${giro}`];
export const urlMovel = (id: string, giro = 0) => `/casa/moveis/${id}_${giro}.webp`;
export const urlTico = (a: Animacao) => `/casa/tico/${a}.webp`;
export const urlVisual = (visual: string, mini = false) => `/casa/quarto/${visual}${mini ? '-mini' : ''}.webp`;
