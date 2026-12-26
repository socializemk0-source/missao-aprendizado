// Matérias que o app conhece. É a lista que vale para o plano de estudos,
// o simulado, a prática, o banco de questões (v2.questions.disciplina) e a
// revisão por professor. A trilha cobre só uma parte delas; as outras
// chegam ao aluno pelo banco, conforme as questões são classificadas e
// aprovadas.
//
// Id: minúsculas, sem acento, com hífen. Nunca renomear um id que já tem
// questão no banco (a coluna é texto livre, não há migração automática).

import type { Disciplina, DisciplinaId } from './types.js';

export type GrupoDisciplina = 'basicas' | 'direito' | 'gestao' | 'especificas';

export const GRUPOS: { id: GrupoDisciplina; nome: string }[] = [
  { id: 'basicas', nome: 'Matérias básicas' },
  { id: 'direito', nome: 'Direito' },
  { id: 'gestao', nome: 'Gestão, contas e economia' },
  { id: 'especificas', nome: 'Específicas por área' },
];

// As 5 primeiras são as da trilha: a ordem delas é a ordem da trilha e dos
// painéis (testes contam com isso).
export const DISCIPLINAS: Disciplina[] = [
  { id: 'portugues', nome: 'Português', grupo: 'basicas' },
  { id: 'rlm', nome: 'Raciocínio Lógico', grupo: 'basicas' },
  { id: 'informatica', nome: 'Informática', grupo: 'basicas' },
  { id: 'constitucional', nome: 'Direito Constitucional', grupo: 'direito' },
  { id: 'administrativo', nome: 'Direito Administrativo', grupo: 'direito' },

  { id: 'matematica', nome: 'Matemática', grupo: 'basicas' },
  { id: 'estatistica', nome: 'Estatística', grupo: 'basicas' },
  { id: 'atualidades', nome: 'Atualidades', grupo: 'basicas' },
  { id: 'ingles', nome: 'Inglês', grupo: 'basicas' },
  { id: 'etica', nome: 'Ética no serviço público', grupo: 'basicas' },
  { id: 'legislacao-especifica', nome: 'Legislação do órgão', grupo: 'basicas' },

  { id: 'penal', nome: 'Direito Penal', grupo: 'direito' },
  { id: 'processo-penal', nome: 'Processo Penal', grupo: 'direito' },
  { id: 'legislacao-penal-especial', nome: 'Legislação Penal Especial', grupo: 'direito' },
  { id: 'direitos-humanos', nome: 'Direitos Humanos', grupo: 'direito' },
  { id: 'civil', nome: 'Direito Civil', grupo: 'direito' },
  { id: 'processo-civil', nome: 'Processo Civil', grupo: 'direito' },
  { id: 'trabalho', nome: 'Direito do Trabalho', grupo: 'direito' },
  { id: 'processo-trabalho', nome: 'Processo do Trabalho', grupo: 'direito' },
  { id: 'previdenciario', nome: 'Direito Previdenciário', grupo: 'direito' },
  { id: 'tributario', nome: 'Direito Tributário', grupo: 'direito' },
  { id: 'financeiro', nome: 'Direito Financeiro', grupo: 'direito' },
  { id: 'eleitoral', nome: 'Direito Eleitoral', grupo: 'direito' },
  { id: 'ambiental', nome: 'Direito Ambiental', grupo: 'direito' },
  { id: 'empresarial', nome: 'Direito Empresarial', grupo: 'direito' },

  { id: 'administracao-geral', nome: 'Administração Geral', grupo: 'gestao' },
  { id: 'administracao-publica', nome: 'Administração Pública', grupo: 'gestao' },
  { id: 'gestao-pessoas', nome: 'Gestão de Pessoas', grupo: 'gestao' },
  { id: 'afo', nome: 'Orçamento Público (AFO)', grupo: 'gestao' },
  { id: 'contabilidade', nome: 'Contabilidade', grupo: 'gestao' },
  { id: 'economia', nome: 'Economia', grupo: 'gestao' },
  { id: 'auditoria', nome: 'Auditoria e Controle', grupo: 'gestao' },
  { id: 'arquivologia', nome: 'Arquivologia', grupo: 'gestao' },

  { id: 'seguranca-publica', nome: 'Segurança Pública', grupo: 'especificas' },
  { id: 'criminologia', nome: 'Criminologia', grupo: 'especificas' },
  { id: 'transito', nome: 'Legislação de Trânsito', grupo: 'especificas' },
  { id: 'saude-publica', nome: 'Saúde Pública (SUS)', grupo: 'especificas' },
  { id: 'educacao', nome: 'Legislação da Educação', grupo: 'especificas' },
  { id: 'conhecimentos-bancarios', nome: 'Conhecimentos Bancários', grupo: 'especificas' },
];

const porId = new Map(DISCIPLINAS.map((d) => [d.id, d]));

export function disciplina(id: string): Disciplina | undefined {
  return porId.get(id);
}

export function isDisciplina(id: unknown): id is DisciplinaId {
  return typeof id === 'string' && porId.has(id);
}

export function nomeDisciplina(id: DisciplinaId): string {
  return porId.get(id)?.nome ?? id;
}

export const DISCIPLINA_IDS: DisciplinaId[] = DISCIPLINAS.map((d) => d.id);
