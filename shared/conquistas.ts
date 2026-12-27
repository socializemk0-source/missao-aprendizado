// Conquistas: cada uma mede um número do aluno (calculado no servidor,
// server/conquistas.ts) e libera itens, pisos e paredes da Casa do Tico.
// Nunca renomear um id nem tirar um prêmio: quem já liberou perderia o item.

export type ConquistaCategoria = 'comeco' | 'constancia' | 'exploracao' | 'treino';
export const CATEGORIAS: { id: ConquistaCategoria; nome: string }[] = [
  { id: 'comeco', nome: 'Começo' }, { id: 'constancia', nome: 'Constância' }, { id: 'exploracao', nome: 'Exploração' }, { id: 'treino', nome: 'Treino' },
];

export type Medida =
  | 'conta' | 'plano' | 'respostas' | 'fases' | 'capitulos' | 'trilha' | 'xp' | 'sequencia' | 'dias'
  | 'materias' | 'simulados' | 'melhorSimulado' | 'jogos' | 'dominadas' | 'corrigidas';
export type Medidas = Record<Medida, number>;

export interface Conquista {
  id: string;
  categoria: ConquistaCategoria;
  titulo: string;
  descricao: string;
  medida: Medida;
  meta: number;
  premios: string[]; // ids de shared/casa.ts (itens e visuais)
}
const c = (categoria: ConquistaCategoria, id: string, titulo: string, descricao: string, medida: Medida, meta: number, ...premios: string[]): Conquista =>
  ({ id, categoria, titulo, descricao, medida, meta, premios });

export const CONQUISTAS: readonly Conquista[] = [
  c('comeco', 'casa-nova', 'De casa nova', 'O Tico chegou com a mudança. O quarto é de vocês dois.', 'conta', 1, 'cama', 'relogio', 'caixote', 'piso-madeira', 'parede-creme'),
  c('comeco', 'primeira-resposta', 'A primeira de muitas', 'Responda sua primeira questão.', 'respostas', 1, 'escrivaninha'),
  c('comeco', 'plano-pronto', 'Com data marcada', 'Monte seu plano de estudos.', 'plano', 1, 'calendario'),
  c('comeco', 'primeira-fase', 'Primeiro passo', 'Conclua sua primeira fase.', 'fases', 1, 'cadeira'),
  c('comeco', 'respostas-10', 'Pegou o jeito', 'Responda 10 questões.', 'respostas', 10, 'capacho', 'cacto', 'piso-claro'),
  c('comeco', 'xp-100', 'Cem de XP', 'Junte 100 XP.', 'xp', 100, 'cafe'),
  c('comeco', 'capitulo', 'Capítulo fechado', 'Conclua todas as fases de um capítulo.', 'capitulos', 1, 'livros', 'piso-lajota'),
  c('comeco', 'cinco-fases', 'Embalado', 'Conclua 5 fases.', 'fases', 5, 'luminaria'),

  c('constancia', 'sequencia-3', 'Constância', 'Estude 3 dias seguidos.', 'sequencia', 3, 'planta'),
  c('constancia', 'dias-5', 'Já é da casa', 'Estude em 5 dias, no seu ritmo.', 'dias', 5, 'mesa', 'lixeira'),
  c('constancia', 'sequencia-7', 'Uma semana firme', 'Estude 7 dias seguidos.', 'sequencia', 7, 'quadro', 'parede-azul'),
  c('constancia', 'dias-10', 'Virou rotina', 'Estude em 10 dias.', 'dias', 10, 'filtro'),
  c('constancia', 'sequencia-14', 'Duas semanas sem falhar', 'Estude 14 dias seguidos.', 'sequencia', 14, 'aquario'),
  c('constancia', 'dias-20', 'Fôlego de prova', 'Estude em 20 dias.', 'dias', 20, 'ventilador', 'parede-rosa'),
  c('constancia', 'dias-30', 'Um mês de estudo', 'Estude em 30 dias.', 'dias', 30, 'geladeira'),
  c('constancia', 'sequencia-30', 'Mês perfeito', 'Estude 30 dias seguidos.', 'sequencia', 30, 'rede', 'parede-tropical'),
  c('constancia', 'dias-60', 'Concurseiro raiz', 'Estude em 60 dias.', 'dias', 60, 'ar', 'piso-grama'),
  c('constancia', 'sequencia-60', 'Inabalável', 'Estude 60 dias seguidos.', 'sequencia', 60, 'parede-noite'),

  c('exploracao', 'materias-3', 'Sem fronteiras', 'Acerte questões de 3 matérias.', 'materias', 3, 'globo', 'parede-verde'),
  c('exploracao', 'primeiro-jogo', 'Hora do recreio', 'Complete uma rodada em um dos jogos.', 'jogos', 1, 'pufe'),
  c('exploracao', 'primeiro-simulado', 'Clima de prova', 'Entregue seu primeiro simulado.', 'simulados', 1, 'ampulheta'),
  c('exploracao', 'materias-5', 'Edital na estante', 'Acerte questões de 5 matérias.', 'materias', 5, 'estante'),
  c('exploracao', 'simulado-70', 'Nota de corte', 'Faça 70% ou mais em um simulado.', 'melhorSimulado', 70, 'medalha', 'piso-xadrez'),
  c('exploracao', 'jogos-todos', 'Zerou o recreio', 'Complete uma rodada de cada um dos 4 jogos.', 'jogos', 4, 'fliperama', 'parede-listras'),
  c('exploracao', 'simulados-5', 'Estrategista', 'Entregue 5 simulados.', 'simulados', 5, 'lousa'),
  c('exploracao', 'simulado-90', 'Gabaritou quase tudo', 'Faça 90% ou mais em um simulado.', 'melhorSimulado', 90, 'parede-tijolo'),

  c('treino', 'xp-500', 'Quinhentos de XP', 'Junte 500 XP.', 'xp', 500, 'computador'),
  c('treino', 'dominadas-25', 'Afiado', 'Domine 25 questões.', 'dominadas', 25, 'poltrona'),
  c('treino', 'revisor', 'Aprendi com o erro', 'Acerte 5 questões que você tinha errado.', 'corrigidas', 5, 'mural'),
  c('treino', 'dominadas-50', 'Meia centena', 'Domine 50 questões.', 'dominadas', 50, 'tapete', 'criado', 'pilha'),
  c('treino', 'respostas-100', 'Rumo à posse', 'Responda 100 questões.', 'respostas', 100, 'viatura', 'balanca'),
  c('treino', 'xp-1000', 'Mil de XP', 'Junte 1.000 XP.', 'xp', 1000, 'vitrola'),
  c('treino', 'revisor-20', 'Melhor amigo do erro', 'Acerte 20 questões que você tinha errado.', 'corrigidas', 20, 'caramelo'),
  c('treino', 'fases-15', 'Pé na estrada', 'Conclua 15 fases.', 'fases', 15, 'mala'),
  c('treino', 'dominadas-100', 'Cem no bolso', 'Domine 100 questões.', 'dominadas', 100, 'sofa', 'piso-carpete'),
  c('treino', 'xp-2500', 'Aceso', 'Junte 2.500 XP.', 'xp', 2500, 'arandela'),
  c('treino', 'respostas-500', 'Quinhentas questões', 'Responda 500 questões.', 'respostas', 500, 'tv', 'piso-mosaico'),
  c('treino', 'respostas-1000', 'Mil questões', 'Responda 1.000 questões.', 'respostas', 1000, 'bandeirinhas', 'piso-pedra'),
  c('treino', 'trilha-completa', 'Trilha completa', 'Conclua todas as fases da trilha.', 'trilha', 1, 'trofeu', 'diploma'),
];

export const conquistaDoPremio = (premio: string): Conquista | undefined => CONQUISTAS.find((x) => x.premios.includes(premio));

/** A conquista mais perto de sair (a de maior progresso; no empate, a primeira da lista). */
export function proximaConquista<T extends { atual: number; meta: number; conquistada: boolean }>(lista: readonly T[]): T | null {
  let melhor: T | null = null;
  for (const x of lista) if (!x.conquistada && (!melhor || x.atual / x.meta > melhor.atual / melhor.meta)) melhor = x;
  return melhor;
}
