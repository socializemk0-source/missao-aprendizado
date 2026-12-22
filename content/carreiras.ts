// Carreiras: o jeito mais rápido de o aluno dizer o que estuda. Cada uma
// traz as matérias que costumam cair no edital dessa área; o aluno pode
// ajustar depois. "Outra" é só o ponto de partida para montar do zero.
//
// Matérias de uma carreira têm que existir em content/disciplinas.ts
// (tests/server/carreiras.test.ts confere).

import type { DisciplinaId } from './types.js';

export type CarreiraId =
  | 'policial' | 'tribunais' | 'administrativa' | 'fiscal' | 'controle' | 'bancaria' | 'legislativa' | 'juridica' | 'municipal' | 'outra';

export interface Carreira {
  id: CarreiraId;
  nome: string;
  descricao: string;
  exemplos: string[]; // concursos típicos, para a sugestão do campo "prova"
  disciplinas: DisciplinaId[]; // marcadas de início, na ordem de peso no edital
}

export const CARREIRAS: Carreira[] = [
  {
    id: 'policial', nome: 'Carreiras policiais',
    descricao: 'PF, PRF, polícias civis e militares, polícia penal e bombeiros.',
    exemplos: ['Polícia Federal — Agente', 'PRF — Policial Rodoviário Federal', 'Polícia Civil — Investigador', 'Polícia Militar — Soldado', 'Polícia Penal — Agente'],
    disciplinas: ['portugues', 'rlm', 'informatica', 'constitucional', 'administrativo', 'penal', 'processo-penal', 'legislacao-penal-especial', 'direitos-humanos', 'atualidades'],
  },
  {
    id: 'tribunais', nome: 'Tribunais e Ministério Público',
    descricao: 'TJ, TRT, TRE, TRF, STJ, TST e MP: técnico e analista.',
    exemplos: ['Tribunais — Técnico Judiciário', 'Tribunais — Analista Judiciário', 'TRT — Técnico Judiciário', 'MP — Técnico Administrativo'],
    disciplinas: ['portugues', 'rlm', 'informatica', 'constitucional', 'administrativo', 'civil', 'processo-civil', 'penal', 'processo-penal', 'legislacao-especifica'],
  },
  {
    id: 'administrativa', nome: 'Área administrativa',
    descricao: 'INSS, ministérios, agências, universidades e autarquias.',
    exemplos: ['INSS — Técnico do Seguro Social', 'Ministério — Agente Administrativo', 'Universidade — Assistente em Administração', 'Agência reguladora — Técnico'],
    disciplinas: ['portugues', 'rlm', 'informatica', 'constitucional', 'administrativo', 'etica', 'administracao-publica', 'arquivologia', 'atualidades'],
  },
  {
    id: 'fiscal', nome: 'Área fiscal',
    descricao: 'Receita Federal, Sefaz, ISS e auditoria fiscal.',
    exemplos: ['Receita Federal — Analista Tributário', 'Receita Federal — Auditor Fiscal', 'Sefaz — Auditor Fiscal', 'Prefeitura — Auditor de Tributos'],
    disciplinas: ['portugues', 'rlm', 'informatica', 'constitucional', 'administrativo', 'tributario', 'contabilidade', 'economia', 'financeiro', 'ingles'],
  },
  {
    id: 'controle', nome: 'Controle e fiscalização',
    descricao: 'TCU, tribunais de contas, CGU e controladorias.',
    exemplos: ['TCU — Auditor Federal de Controle Externo', 'TCE — Auditor de Controle Externo', 'CGU — Auditor Federal de Finanças e Controle'],
    disciplinas: ['portugues', 'rlm', 'informatica', 'constitucional', 'administrativo', 'auditoria', 'afo', 'contabilidade', 'financeiro', 'economia'],
  },
  {
    id: 'bancaria', nome: 'Bancos públicos',
    descricao: 'Banco do Brasil, Caixa, Banco Central e BNDES.',
    exemplos: ['Banco do Brasil — Escriturário', 'Caixa — Técnico Bancário', 'Banco Central — Técnico', 'BNDES — Profissional Básico'],
    disciplinas: ['portugues', 'rlm', 'informatica', 'matematica', 'conhecimentos-bancarios', 'atualidades', 'ingles', 'economia'],
  },
  {
    id: 'legislativa', nome: 'Câmaras, Senado e assembleias',
    descricao: 'Câmara dos Deputados, Senado, assembleias legislativas e câmaras municipais.',
    exemplos: ['Câmara dos Deputados — Técnico Legislativo', 'Senado — Técnico Legislativo', 'Assembleia Legislativa — Analista'],
    disciplinas: ['portugues', 'rlm', 'informatica', 'constitucional', 'administrativo', 'legislacao-especifica', 'administracao-publica', 'afo', 'atualidades'],
  },
  {
    id: 'juridica', nome: 'Carreiras jurídicas',
    descricao: 'Defensoria, procuradorias, magistratura e delegado.',
    exemplos: ['Defensoria Pública — Defensor', 'Procuradoria — Procurador', 'Polícia Civil — Delegado', 'Magistratura — Juiz'],
    disciplinas: ['constitucional', 'administrativo', 'civil', 'processo-civil', 'penal', 'processo-penal', 'tributario', 'trabalho', 'empresarial', 'direitos-humanos', 'portugues'],
  },
  {
    id: 'municipal', nome: 'Prefeituras e estados',
    descricao: 'Concursos de prefeituras e governos estaduais: administrativo, saúde e educação.',
    exemplos: ['Prefeitura — Assistente Administrativo', 'Prefeitura — Agente de Trânsito', 'Secretaria de Saúde — Técnico', 'Secretaria de Educação — Professor'],
    disciplinas: ['portugues', 'rlm', 'informatica', 'constitucional', 'administrativo', 'atualidades', 'legislacao-especifica', 'saude-publica', 'educacao', 'transito'],
  },
  {
    id: 'outra', nome: 'Outra ou ainda não sei',
    descricao: 'Comece pelas matérias que caem em quase todo concurso e ajuste depois.',
    exemplos: [],
    disciplinas: ['portugues', 'rlm', 'informatica', 'constitucional', 'administrativo'],
  },
];

const porId = new Map(CARREIRAS.map((c) => [c.id, c]));

export function carreira(id: string): Carreira | undefined {
  return porId.get(id as CarreiraId);
}

export function isCarreira(id: unknown): id is CarreiraId {
  return typeof id === 'string' && porId.has(id as CarreiraId);
}

export const CARREIRA_IDS: CarreiraId[] = CARREIRAS.map((c) => c.id);
