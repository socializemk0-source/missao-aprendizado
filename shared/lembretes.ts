// Horários dos lembretes de estudo. O agendador da Vercel (vercel.json,
// "crons") roda uma vez por dia em cada um, em qualquer minuto daquela hora:
// por isso a tela promete um intervalo, não um minuto.

export const HORARIOS = [
  { id: 'manha', nome: 'De manhã', quando: 'entre 8h e 9h', hora: 8 },
  { id: 'almoco', nome: 'No almoço', quando: 'entre 12h e 13h', hora: 12 },
  { id: 'noite', nome: 'À noite', quando: 'entre 19h e 20h', hora: 19 },
] as const;

export type HorarioId = (typeof HORARIOS)[number]['id'];
export const HORARIO_PADRAO: HorarioId = 'noite';

export const horario = (id: HorarioId) => HORARIOS.find((h) => h.id === id)!;

// O que /api/lembretes devolve ao aluno logado.
export interface EstadoLembretes {
  disponivel: boolean; // notificação: false = servidor sem as chaves, a tela não oferece
  emailDisponivel: boolean; // e-mail: idem
  chave: string | null; // chave pública do envio (vai para o navegador)
  horario: HorarioId | null; // null = nada ligado; vale para notificação e e-mail
  endpoints: string[]; // aparelhos ligados deste aluno
  email: boolean; // lembrete por e-mail ligado
}

export type Ligados = Pick<EstadoLembretes, 'horario' | 'endpoints' | 'email'>;
