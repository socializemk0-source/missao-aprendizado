// Casa do Tico: o quarto isométrico que o aluno monta. Cada conquista
// (shared/conquistas.ts) libera móveis, pisos e paredes; o aluno escolhe onde
// ficam. Quem decide o que está liberado e se o lugar vale é o servidor; a tela
// usa estas mesmas funções para mostrar onde cabe.
//
// O quarto tem 12x12 quadrados e paredes de 6. As posições andam de meio em
// meio quadrado e são guardadas em MEIOS (0 a 24), como texto:
//   c:x:y:r  chão (r = giro de 0 a 3) · d:u:z parede da direita · e:u:z da esquerda
// x cresce para baixo e para a esquerda na tela; y, para baixo e para a direita.
// A arte vem de arte/casa (Blender); as medidas aqui são as de lá.

export type LugarTipo = 'parede' | 'chao';

export interface ItemCasa {
  id: string;
  nome: string;
  fala: string; // o que o Tico diz quando tocam no item
  lugar: LugarTipo;
  larg: number; // em quadrados, com o giro 0
  prof: number; // parede: 0
  alt: number;
  padrao: string | null; // onde aparece sozinho quando é liberado; null = vai para a caixa
  plano?: boolean; // tapete: fica debaixo de tudo e não atrapalha
  pequeno?: boolean; // cabe em cima de um móvel com apoio
  apoio?: number; // altura do tampo onde os pequenos ficam
}

const chao = (id: string, nome: string, larg: number, prof: number, alt: number, padrao: string | null, fala: string, extra: Partial<ItemCasa> = {}): ItemCasa =>
  ({ id, nome, fala, lugar: 'chao', larg, prof, alt, padrao, ...extra });
const parede = (id: string, nome: string, larg: number, alt: number, padrao: string | null, fala: string): ItemCasa =>
  ({ id, nome, fala, lugar: 'parede', larg, prof: 0, alt, padrao });

export const ITENS_CASA: readonly ItemCasa[] = [
  chao('cama', 'Cama', 3, 5, 1.9, 'c:14:18:0', 'Dormir bem também é estudar. A memória agradece.'),
  parede('relogio', 'Relógio', 1.5, 1.5, 'e:21:6', 'Uma fase por dia já muda o jogo.'),
  chao('caixote', 'Caixa da mudança', 2, 2, 1.4, 'c:6:6:0', 'Cheguei agora! Bora arrumar este quarto?'),
  chao('escrivaninha', 'Escrivaninha', 4, 2, 1.7, 'c:0:12:0', 'Meu lugar favorito da casa.', { apoio: 1.7 }),
  chao('cadeira', 'Cadeira de estudo', 1.5, 1.5, 2.3, 'c:4:14:2', 'Senta aqui, só uma questão.'),
  chao('capacho', 'Capacho do foco', 3, 2, 0.1, 'c:15:1:1', 'Distração fica do lado de fora.', { plano: true }),
  chao('luminaria', 'Luminária', 1, 1, 3.2, 'c:9:22:0', 'Clareou as ideias!'),
  parede('livros', 'Prateleira de livros', 3, 1.5, 'e:0:6', 'Já li quase todos. Quase.'),
  chao('cafe', 'Café', 1, 1, 0.4, 'c:2:18:0', 'Um gole e uma questão.', { pequeno: true }),
  chao('cacto', 'Cacto', 1, 1, 1.4, 'c:0:14:0', 'Resistente igual concurseiro.', { pequeno: true }),
  parede('calendario', 'Calendário', 1.5, 1.6, 'e:12:5', 'Cada dia marcado é um dia mais perto.'),
  chao('planta', 'Planta', 2, 2, 2.6, 'c:0:0:0', 'Cresce um pouquinho por dia. Igual você.'),
  chao('mesa', 'Mesa de centro', 2, 2, 0.85, 'c:13:10:0', 'Cabe um café e um Vade Mecum.', { apoio: 0.85 }),
  chao('lixeira', 'Lixeira', 1, 1, 1, 'c:5:21:0', 'Rascunho errado também ensina.'),
  parede('quadro', 'Quadro da montanha', 2, 1.7, 'd:0:7', 'Um dia a bandeira lá em cima é nossa.'),
  chao('filtro', 'Filtro de barro', 1, 1, 2.9, 'c:4:0:1', 'Água fresquinha de casa de vó.'),
  chao('aquario', 'Aquário', 3, 1.5, 2.65, 'c:6:0:1', 'Eles me ajudam a respirar fundo.'),
  chao('ventilador', 'Ventilador', 1, 1, 2.7, 'c:3:22:1', 'Ventinho bom para revisar.'),
  chao('rede', 'Rede de descanso', 5, 2, 2.7, null, 'Descanso faz parte do edital.'),
  chao('geladeira', 'Geladeira', 2, 2, 4.4, null, 'Tem melancia. Capivara ama melancia.'),
  parede('ar', 'Ar-condicionado', 3, 0.9, 'd:12:10', 'Agora estuda até no verão.'),
  chao('globo', 'Globo', 1, 1, 1.45, 'c:0:12:0', 'Questão de tudo quanto é canto.', { pequeno: true }),
  chao('estante', 'Estante', 3, 1.5, 4.7, 'c:0:4:0', 'Cada matéria ganhou a sua prateleira.'),
  chao('ampulheta', 'Ampulheta', 1, 1, 0.95, 'c:0:18:0', 'Treina com tempo que na prova sobra.', { pequeno: true }),
  parede('lousa', 'Lousa da meta', 4, 2.2, null, 'Meta do ano: posse!'),
  parede('medalha', 'Medalha', 1.5, 1.5, 'd:21:8', 'Essa eu mostro para todo mundo.'),
  chao('pufe', 'Pufe', 1.5, 1.5, 0.75, 'c:8:17:0', 'Fofinho igual a mim.'),
  chao('fliperama', 'Fliperama do Tico', 2, 1.5, 4, 'c:0:20:0', 'Só mais uma ficha!'),
  chao('computador', 'Notebook', 1, 1, 0.75, 'c:2:15:0', 'Aba de estudo aberta. Só ela.', { pequeno: true }),
  chao('viatura', 'Viatura de brinquedo', 2, 1, 0.85, 'c:11:16:1', 'Uiu, uiu! Atenção, vaga chegando!', { pequeno: true }),
  chao('balanca', 'Balança da Justiça', 1, 1, 1.05, 'c:13:11:0', 'Direito a gente pesa com calma.', { pequeno: true }),
  chao('poltrona', 'Poltrona', 2.5, 2, 2.2, 'c:10:4:1', 'Poltrona de quem está afiado.'),
  parede('mural', 'Mural de recados', 3, 1.9, 'e:6:6', 'Errei, anotei, aprendi.'),
  chao('tapete', 'Tapete redondo', 4, 4, 0.1, 'c:11:8:0', 'Bom para esticar as patinhas.', { plano: true }),
  chao('criado', 'Criado-mudo', 1.5, 1.5, 1.3, 'c:11:21:0', 'Guarda meus resumos.', { apoio: 1.32 }),
  chao('pilha', 'Pilha de livros', 1, 1, 0.8, 'c:11:21:0', 'Leitura de cabeceira.', { pequeno: true }),
  chao('caramelo', 'Caramelo', 2, 2, 0.9, 'c:15:14:1', 'Shhh. O Caramelo está revisando de olho fechado.'),
  chao('vitrola', 'Vitrola', 2, 1.5, 2.5, null, 'Um som calmo para ler lei seca.'),
  chao('sofa', 'Sofá', 5, 2, 2, 'c:20:7:2', 'Cabe a turma toda.'),
  chao('tv', 'Televisão', 3, 1.5, 3.3, null, 'Só depois da meta do dia, hein.'),
  parede('arandela', 'Arandela', 1, 1.1, 'e:13:9', 'Luz de leitura.'),
  parede('bandeirinhas', 'Bandeirinhas', 5, 1.1, 'e:2:9', 'Todo dia de estudo é festa.'),
  chao('mala', 'Mala de viagem', 2, 1, 1.5, null, 'Pronta para a lotação em qualquer cidade.'),
  chao('trofeu', 'Troféu', 1, 1, 1.2, 'c:15:10:0', 'Terminou a trilha inteira. Orgulho!', { pequeno: true }),
  parede('diploma', 'Diploma de aprovado', 2, 1.45, null, 'Este aqui é o ensaio do verdadeiro.'),
];

export const ITEM_IDS = ITENS_CASA.map((i) => i.id);
const porId = new Map(ITENS_CASA.map((i) => [i.id, i]));
export const itemCasa = (id: string): ItemCasa | undefined => porId.get(id);

// ---------------------------------------------------------------- Pisos e paredes
export type VisualTipo = 'piso' | 'parede';
export interface Visual { id: string; tipo: VisualTipo; nome: string }
const v = (tipo: VisualTipo, id: string, nome: string): Visual => ({ id: `${tipo}-${id}`, tipo, nome });
export const VISUAIS: readonly Visual[] = [
  v('piso', 'madeira', 'Madeira'), v('piso', 'claro', 'Madeira clara'), v('piso', 'lajota', 'Lajota'), v('piso', 'mosaico', 'Pastilha'),
  v('piso', 'xadrez', 'Xadrez'), v('piso', 'carpete', 'Carpete'), v('piso', 'grama', 'Grama'), v('piso', 'pedra', 'Pedra'),
  v('parede', 'creme', 'Creme'), v('parede', 'azul', 'Azul'), v('parede', 'verde', 'Verde'), v('parede', 'rosa', 'Rosa'),
  v('parede', 'listras', 'Listras'), v('parede', 'tijolo', 'Tijolinho'), v('parede', 'noite', 'Céu estrelado'), v('parede', 'tropical', 'Tropical'),
];
export const VISUAL_IDS = VISUAIS.map((x) => x.id);
export const VISUAL_INICIAL: Record<VisualTipo, string> = { piso: 'piso-madeira', parede: 'parede-creme' };

// ---------------------------------------------------------------- Posições
export const QUARTO = 24; // 12 quadrados, em meios
export const PAREDE_ALT = 12; // 6 quadrados, em meios
// O que já ocupa a parede (u0, u1, z0, z1, em meios): janela com cortina e porta.
export const RESERVADO = { d: [11, 20, 2, 10], e: [15, 21, 0, 11] } as const;

export type Pos =
  | { onde: 'c'; x: number; y: number; r: 0 | 1 | 2 | 3 }
  | { onde: 'd' | 'e'; u: number; z: number };

const FORMATO = /^(?:c:(\d{1,2}):(\d{1,2}):([0-3])|([de]):(\d{1,2}):(\d{1,2}))$/;
export const LUGAR_REGEX = FORMATO;
export function lerPos(texto: string): Pos | null {
  const m = FORMATO.exec(texto);
  if (!m) return null;
  return m[4] ? { onde: m[4] as 'd' | 'e', u: Number(m[5]), z: Number(m[6]) } : { onde: 'c', x: Number(m[1]), y: Number(m[2]), r: Number(m[3]) as 0 };
}
export const textoPos = (p: Pos): string => (p.onde === 'c' ? `c:${p.x}:${p.y}:${p.r}` : `${p.onde}:${p.u}:${p.z}`);

export interface Area { x0: number; x1: number; y0: number; y1: number }
/** O pedaço ocupado, em meios. Na parede, x é o comprimento e y a altura. */
export function area(item: ItemCasa, pos: Pos): Area {
  const l = item.larg * 2, p = item.prof * 2;
  if (pos.onde !== 'c') return { x0: pos.u, x1: pos.u + l, y0: pos.z, y1: pos.z + Math.floor(item.alt * 2) };
  const [dx, dy] = pos.r % 2 === 0 ? [p, l] : [l, p];
  return { x0: pos.x, x1: pos.x + dx, y0: pos.y, y1: pos.y + dy };
}
const cruza = (a: Area, b: Area) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const dentro = (a: Area, b: Area) => a.x0 >= b.x0 && a.x1 <= b.x1 && a.y0 >= b.y0 && a.y1 <= b.y1;

export type Arrumacao = Record<string, string>; // itemId → posição

/** O móvel que está segurando um item pequeno (null = está no chão). */
export function apoioDe(id: string, pos: Pos, arrumacao: Arrumacao): string | null {
  const item = itemCasa(id);
  if (!item?.pequeno || pos.onde !== 'c') return null;
  const a = area(item, pos);
  for (const [outroId, texto] of Object.entries(arrumacao)) {
    const outro = itemCasa(outroId), p = lerPos(texto);
    if (outroId !== id && outro?.apoio && p && dentro(a, area(outro, p))) return outroId;
  }
  return null;
}

/** null = cabe; senão, o motivo (para o aluno ler). */
export function porQueNaoCabe(id: string, pos: Pos, arrumacao: Arrumacao): string | null {
  const item = itemCasa(id);
  if (!item) return 'Item inválido.';
  if ((pos.onde === 'c') !== (item.lugar === 'chao')) return item.lugar === 'parede' ? 'Este item vai na parede.' : 'Este item vai no chão.';
  const a = area(item, pos);
  if (a.x1 > QUARTO || a.y1 > (pos.onde === 'c' ? QUARTO : PAREDE_ALT)) return 'Não cabe aqui: passa do limite do quarto.';
  if (pos.onde !== 'c') {
    const [x0, x1, y0, y1] = RESERVADO[pos.onde];
    if (cruza(a, { x0, x1, y0, y1 })) return pos.onde === 'd' ? 'Não dá para cobrir a janela.' : 'Não dá para cobrir a porta.';
  }
  for (const [outroId, texto] of Object.entries(arrumacao)) {
    const outro = itemCasa(outroId), p = lerPos(texto);
    if (outroId === id || !outro || !p || p.onde !== pos.onde) continue;
    const b = area(outro, p);
    if (!cruza(a, b) || Boolean(item.plano) !== Boolean(outro.plano)) continue;
    if (item.pequeno && outro.apoio && dentro(a, b)) continue;
    if (outro.pequeno && item.apoio && (dentro(b, a) || apoioDe(outroId, p, arrumacao) === id)) continue; // o que está em cima vai junto
    return `Já tem algo aqui: ${outro.nome}.`;
  }
  return null;
}

/** Põe, muda de lugar ou guarda (pos null). O que estava em cima acompanha o móvel; se não couber, volta para a caixa. */
export function arrumar(arrumacao: Arrumacao, id: string, pos: Pos | null): Arrumacao {
  const nova: Arrumacao = { ...arrumacao };
  const antes = arrumacao[id] ? lerPos(arrumacao[id]) : null;
  const emCima = Object.keys(arrumacao).filter((o) => apoioDe(o, lerPos(arrumacao[o]!)!, arrumacao) === id);
  delete nova[id];
  for (const o of emCima) delete nova[o];
  if (pos) nova[id] = textoPos(pos);
  if (pos?.onde === 'c' && antes?.onde === 'c') {
    for (const o of emCima) {
      const p = lerPos(arrumacao[o]!)!;
      if (p.onde !== 'c') continue;
      const destino: Pos = { onde: 'c', x: p.x + pos.x - antes.x, y: p.y + pos.y - antes.y, r: p.r };
      if (destino.x >= 0 && destino.y >= 0 && porQueNaoCabe(o, destino, nova) === null && apoioDe(o, destino, nova) === id) nova[o] = textoPos(destino);
    }
  }
  return nova;
}

// ---------------------------------------------------------------- O que o servidor manda
export interface ComoLiberar { titulo: string; descricao: string; atual: number; meta: number }

export interface ItemNaCasa {
  id: string;
  liberado: boolean;
  lugarAtual: string | null; // null = guardado na caixa
  comoLiberar: ComoLiberar | null; // a conquista que libera; null = já vem com a casa
}
export interface VisualNaCasa { id: string; liberado: boolean; emUso: boolean; comoLiberar: ComoLiberar | null }

export interface Casa {
  itens: ItemNaCasa[];
  visuais: VisualNaCasa[];
}

/** Lugar livre para um item que sai da caixa: o padrão, em cima de um móvel (se couber) ou o primeiro vazio. */
export function vaga(id: string, arrumacao: Arrumacao): Pos | null {
  const item = itemCasa(id);
  if (!item) return null;
  const cabe = (p: Pos) => porQueNaoCabe(id, p, arrumacao) === null;
  const padrao = item.padrao ? lerPos(item.padrao) : null;
  if (padrao && cabe(padrao)) return padrao;
  const livres: Pos[] = [];
  if (item.lugar === 'parede') {
    for (const onde of ['d', 'e'] as const) for (let z = 6; z >= 0; z--) for (let u = 0; u < QUARTO; u++) {
      const p: Pos = { onde, u, z };
      if (cabe(p)) return p;
    }
    return null;
  }
  for (const r of [0, 1, 2, 3] as const) for (let x = 0; x < QUARTO; x++) for (let y = 0; y < QUARTO; y++) {
    const p: Pos = { onde: 'c', x, y, r };
    if (!cabe(p)) continue;
    if (item.pequeno && apoioDe(id, p, arrumacao)) return p;
    livres.push(p);
  }
  return livres[0] ?? null;
}

/** Tudo no lugar padrão: o quarto completo, para a página inicial. */
export const QUARTO_COMPLETO: Arrumacao = Object.fromEntries(ITENS_CASA.flatMap((i) => (i.padrao ? [[i.id, i.padrao]] : [])));
