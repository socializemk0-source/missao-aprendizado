// Lembretes de estudo por notificação (Web Push) e, quando ela não chega, por
// e-mail (server/lembretes-email.ts). Regras:
// - só para quem ligou, no horário que a pessoa escolheu;
// - no máximo 1 por dia, e nenhum se ela já estudou hoje;
// - quem some recebe cada vez menos, e depois de 30 dias paramos;
// - o texto só diz o que é verdade (sequência e revisões vêm do banco).
// Como ligar em produção e medir: docs/lembretes.md.

import { randomUUID } from 'node:crypto';
import { sendNotification, WebPushError } from 'web-push';
import { HORARIOS, horario as dadosDoHorario, type HorarioId } from '../shared/lembretes.js';
import { studyDay } from './game.js';
import type { EnviarEmail } from './lembretes-email.js';
import { errorText, log } from './log.js';
import { diasEntre } from './revisao.js';

export interface Inscricao { endpoint: string; p256dh: string; auth: string }

export type TipoLembrete = 'sequencia' | 'revisao' | 'trilha' | 'despedida' | 'confirmacao';
export interface Lembrete { tipo: TipoLembrete; titulo: string; corpo: string; url: string | null }

// 'sumiu': o navegador cancelou a inscrição (404/410); o aparelho é esquecido.
export type EnviarPush = (aparelho: Inscricao, lembrete: Lembrete) => Promise<'ok' | 'sumiu' | 'falha'>;

export interface Candidato {
  userId: string;
  sequencia: number;
  ultimoDia: string | null; // último dia de estudo (nunca é hoje)
  desde: string; // dia em que ligou os lembretes
  revisar: number; // revisões vencidas
  aparelhos: Inscricao[];
  email: { endereco: string; sair: string } | null; // só se pediu por e-mail
}

export type Canal = 'push' | 'email';
export interface Ligado { horario: HorarioId; endpoints: string[]; email: boolean }

export interface LembretesStore {
  now(): Promise<Date>;
  doAluno(userId: string): Promise<Ligado | null>;
  // Devolve se o aparelho é novo para este aluno.
  salvar(userId: string, inscricao: Inscricao, horario: HorarioId): Promise<boolean>;
  // O horário é um só por aluno: ligar ou mudar vale para aparelhos e e-mail.
  mudarHorario(userId: string, horario: HorarioId): Promise<void>;
  ligarEmail(userId: string, endereco: string, horario: HorarioId): Promise<void>;
  desligarEmail(userId: string): Promise<void>;
  sairPeloLink(sair: string): Promise<void>;
  emailsDoDia(): Promise<number>; // lembretes por e-mail já mandados no dia UTC (o da cota do Resend)
  remover(userId: string, endpoint: string): Promise<void>;
  // Quem escolheu este horário, não estudou nem foi lembrado hoje; em ordem
  // de userId, a partir do seguinte a `depoisDe`.
  candidatos(horario: HorarioId, hoje: string, depoisDe: string, limite: number): Promise<Candidato[]>;
  // Marca o dia ANTES de enviar. false = outra execução já marcou.
  reservar(userId: string, dia: string, tipo: TipoLembrete, canal: Canal): Promise<boolean>;
  liberar(userId: string, dia: string): Promise<void>;
}

export const MAX_APARELHOS = 5;

// ---------------------------------------------------------------- Quando
// Dias sem estudar em que ainda vale chamar.
export const valeLembrar = (dias: number) => dias <= 3 || [5, 7, 14, 30].includes(dias);

const horaFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23' });

// Qual horário esta execução atende. Folga de 2 horas se o agendador atrasar.
export function horarioDaHora(now: Date): HorarioId | null {
  const h = Number(horaFormat.format(now));
  return HORARIOS.find((x) => h >= x.hora && h <= x.hora + 2)?.id ?? null;
}

// ---------------------------------------------------------------- O quê
const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios);

// dias: dias desde o último estudo. A sequência só está em jogo com dias = 1.
export function montarLembrete(p: { dias: number; sequencia: number; revisar: number; hoje: string }): Lembrete {
  const { dias, sequencia: n, revisar } = p;
  // Alterna os textos de um dia para o outro.
  const escolher = (textos: [string, string][]) => textos[diasEntre('2026-01-01', p.hoje) % textos.length]!;
  const montar = (tipo: TipoLembrete, [titulo, corpo]: [string, string], url = '/hoje'): Lembrete => ({ tipo, titulo, corpo, url });

  if (dias >= 30) {
    return montar('despedida', ['Guardei seu lugar na trilha', 'Este é o último lembrete por enquanto. Quando quiser voltar, tá tudo onde você deixou.']);
  }
  if (dias === 1 && n >= 2) {
    return montar('sequencia', escolher([
      [`Sua sequência de ${n} dias tá te esperando`, 'Uma questão hoje já mantém. Ela é carente, não deixa ela sozinha.'],
      [`${n} dias seguidos. Bora pro ${n + 1}?`, 'Uma questãozinha já conta. Leva menos que passar um café.'],
      [`O dia ${n + 1} tá logo ali`, 'Responde uma questão e a sequência continua. O resto é lucro.'],
    ]));
  }
  if (revisar > 0 && dias < 14) {
    return montar('revisao', [
      plural(revisar, '1 questão voltou pra revisão', `${revisar} questões voltaram pra revisão`),
      plural(revisar, 'Ela te pegou uma vez. Rever na hora certa é o que faz ficar na cabeça.', 'Elas te pegaram uma vez. Rever na hora certa é o que faz ficar na cabeça.'),
    ], '/revisar');
  }
  if (dias === 1 && n === 1) return montar('sequencia', ['Ontem foi o dia 1. Hoje vira 2.', 'Uma questão já conta pra sua sequência.']);
  if (dias >= 14) return montar('trilha', ['A trilha continua onde você parou', 'Sem cobrança. Bora de uma questão só, pra aquecer?']);
  return montar('trilha', escolher([
    ['Bora de uma questão só?', 'Às vezes o difícil é abrir. A primeira já conta como dia de estudo.'],
    ['Tem um tempinho agora?', 'A próxima fase tá aberta. Uma fase de cada vez.'],
    ['Seu cafezinho com questão', 'Uma questão, uma explicação, e o dia já valeu.'],
  ]));
}

export const confirmacao = (h: HorarioId): Lembrete => ({
  tipo: 'confirmacao', titulo: 'Lembrete ligado!', url: null,
  corpo: `Te chamo ${dadosDoHorario(h).quando}, só nos dias em que você ainda não estudou.`,
});

// ---------------------------------------------------------------- Envio
const LOTE = 200; // alunos por consulta
const JUNTOS = 10; // envios ao mesmo tempo
const TEMPO_MAX_MS = 45_000; // a função da Vercel tem 60 s (api/lembretes.ts)

const EMAILS_JUNTOS = 5; // o Resend aceita 10 pedidos por segundo
const PAUSA_EMAIL_MS = 600;

export interface Canais { push: EnviarPush | null; email: EnviarEmail | null; tetoEmailDia: number }
// semCota: quem ficou sem e-mail por causa do teto do dia.
export interface TotalLembretes { horario: HorarioId | null; push: number; email: number; falhas: number; semCota: number }

export async function enviarLembretes(store: LembretesStore, canais: Canais, now: Date): Promise<TotalLembretes> {
  const h = horarioDaHora(now);
  const total: TotalLembretes = { horario: h, push: 0, email: 0, falhas: 0, semCota: 0 };
  if (!h) return total;
  const hoje = studyDay(now);
  const inicio = Date.now();
  const acabouOTempo = () => {
    if (Date.now() - inicio <= TEMPO_MAX_MS) return false;
    log.erro('[lembretes] tempo esgotado: parte dos alunos ficou sem lembrete hoje');
    return true;
  };

  // 1. Notificações. Quem não recebeu nenhuma e pediu e-mail vai para a fila.
  const fila: Pendente[] = [];
  for (let depoisDe = ''; ;) {
    const lote = await store.candidatos(h, hoje, depoisDe, LOTE);
    const daVez = lote.flatMap((c): Pendente[] => {
      const dias = diasEntre(c.ultimoDia ?? c.desde, hoje);
      return valeLembrar(dias) ? [{ c, dias, lembrete: montarLembrete({ dias, sequencia: c.sequencia, revisar: c.revisar, hoje }) }] : [];
    });
    for (let i = 0; i < daVez.length; i += JUNTOS) {
      if (acabouOTempo()) return total;
      await Promise.all(daVez.slice(i, i + JUNTOS).map(async (p) => {
        const r = canais.push && p.c.aparelhos.length ? await porPush(store, canais.push, p, hoje) : 'nao-chegou';
        if (r === 'ok') total.push++;
        else if (r !== 'pulou') {
          if (canais.email && p.c.email) fila.push(p);
          else if (r === 'falha') total.falhas++;
        }
      }));
    }
    if (lote.length < LOTE) break;
    depoisDe = lote.at(-1)!.userId;
  }

  // 2. E-mails, até o teto do dia. Se não couber todo mundo, primeiro quem
  // estudou há menos tempo (mais chance de voltar).
  if (!canais.email || !fila.length) return total;
  let cota = Math.max(0, canais.tetoEmailDia - (await store.emailsDoDia()));
  fila.sort((a, b) => a.dias - b.dias || a.c.userId.localeCompare(b.c.userId));
  for (let i = 0; i < fila.length;) {
    const vez = fila.slice(i, i + Math.min(EMAILS_JUNTOS, cota));
    if (!vez.length) {
      total.semCota += fila.length - i;
      log.erro('[lembretes] teto de e-mails do dia: ficaram sem lembrete', total.semCota);
      break;
    }
    if (acabouOTempo()) break;
    const pausa = i + vez.length < fila.length ? new Promise((ok) => setTimeout(ok, PAUSA_EMAIL_MS)) : null;
    for (const r of await Promise.all(vez.map((p) => porEmail(store, canais.email!, p, hoje)))) {
      if (r === 'ok') { total.email++; cota--; }
      if (r === 'falha') total.falhas++;
      if (r === 'sem-cota') { total.semCota++; cota = 0; }
    }
    i += vez.length;
    await pausa;
  }
  return total;
}

interface Pendente { c: Candidato; dias: number; lembrete: Lembrete }

async function porPush(store: LembretesStore, push: EnviarPush, { c, lembrete }: Pendente, hoje: string): Promise<'ok' | 'falha' | 'nao-chegou' | 'pulou'> {
  try {
    if (!(await store.reservar(c.userId, hoje, lembrete.tipo, 'push'))) return 'pulou';
    const resultados = await Promise.all(c.aparelhos.map((a) => enviarPara(store, push, c.userId, a, lembrete)));
    if (resultados.includes('ok')) return 'ok';
    await store.liberar(c.userId, hoje);
    return resultados.includes('falha') ? 'falha' : 'nao-chegou';
  } catch (err) {
    log.aviso('[lembretes] falha com um aluno:', errorText(err));
    return 'falha';
  }
}

async function porEmail(store: LembretesStore, email: EnviarEmail, { c, lembrete }: Pendente, hoje: string): Promise<'ok' | 'falha' | 'sem-cota' | 'pulou'> {
  try {
    if (!(await store.reservar(c.userId, hoje, lembrete.tipo, 'email'))) return 'pulou';
    const r = await email({ para: c.email!.endereco, sair: c.email!.sair, chave: `${c.userId}:${hoje}`, lembrete });
    if (r !== 'ok') await store.liberar(c.userId, hoje);
    return r;
  } catch (err) {
    log.aviso('[lembretes] falha com um aluno:', errorText(err));
    return 'falha';
  }
}

// Um aparelho. Nunca lança: a falha de um não para os outros.
export async function enviarPara(store: LembretesStore, push: EnviarPush, userId: string, a: Inscricao, l: Lembrete): Promise<'ok' | 'sumiu' | 'falha'> {
  try {
    const r = await push(a, l);
    if (r === 'sumiu') await store.remover(userId, a.endpoint);
    return r;
  } catch (err) {
    log.aviso('[lembretes] envio falhou:', errorText(err));
    return 'falha';
  }
}

// ---------------------------------------------------------------- Web Push
export interface ConfigLembretes { publica: string; privada: string; assunto: string }

// Chaves do envio (VAPID): `node scripts/gerar-chaves-lembretes.mjs`. Sem
// elas (ou malformadas), os lembretes ficam desligados e a tela não oferece.
export function configLembretes(env: NodeJS.ProcessEnv = process.env): ConfigLembretes | null {
  const publica = env.VAPID_PUBLIC_KEY?.trim() ?? '';
  const privada = env.VAPID_PRIVATE_KEY?.trim() ?? '';
  if (!publica && !privada) return null;
  if (!/^[A-Za-z0-9_-]{87}$/.test(publica) || !/^[A-Za-z0-9_-]{43}$/.test(privada)) {
    log.erro('[lembretes] VAPID_PUBLIC_KEY ou VAPID_PRIVATE_KEY fora do formato: lembretes desligados');
    return null;
  }
  return { publica, privada, assunto: 'mailto:contato@aprovatico.com.br' };
}

// Serviços de notificação dos navegadores (Chrome/Edge/Android, Firefox,
// Safari, Windows). O endereço vem da tela e o servidor faz um pedido a ele:
// fora desta lista, seria um jeito de mandar o servidor chamar outro lugar.
const SERVICOS = ['fcm.googleapis.com', '.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com'];

export function endpointPermitido(endpoint: string): boolean {
  let u: URL;
  try { u = new URL(endpoint); } catch { return false; }
  if (u.protocol !== 'https:' || u.port || u.username || u.password) return false;
  return SERVICOS.some((s) => (s.startsWith('.') ? u.hostname.endsWith(s) : u.hostname === s));
}

export function webPush(config: ConfigLembretes): EnviarPush {
  return async (a, { titulo, corpo, url }) => {
    try {
      await sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, JSON.stringify({ titulo, corpo, url }), {
        vapidDetails: { subject: config.assunto, publicKey: config.publica, privateKey: config.privada },
        TTL: 4 * 60 * 60, // celular desligado: depois de 4 h o lembrete perde o sentido
        topic: 'lembrete', // um novo substitui o que ainda não chegou
        timeout: 10_000,
      });
      return 'ok';
    } catch (err) {
      if (!(err instanceof WebPushError)) throw err;
      if (err.statusCode === 404 || err.statusCode === 410) return 'sumiu';
      log.aviso('[lembretes] recusado pelo serviço de notificação: HTTP', err.statusCode);
      return 'falha';
    }
  };
}

// ---------------------------------------------------------------- Em memória (testes e demonstração)
export interface AlunoDeTeste { sequencia: number; ultimoDia: string | null; revisar: number }

export function memoryLembretes(clock: () => Date = () => new Date()) {
  const linhas: (Inscricao & { userId: string; horario: HorarioId; desde: string })[] = [];
  const emails = new Map<string, { endereco: string; sair: string; horario: HorarioId; desde: string }>();
  const enviados: { userId: string; dia: string; tipo: TipoLembrete; canal: Canal }[] = [];
  const alunos = new Map<string, AlunoDeTeste>();
  const tirar = (fora: (l: (typeof linhas)[number]) => boolean) => {
    for (let i = linhas.length - 1; i >= 0; i--) if (fora(linhas[i]!)) linhas.splice(i, 1);
  };
  const doUser = (userId: string) => linhas.filter((l) => l.userId === userId);
  const porHorario = (userId: string, h: HorarioId) => {
    for (const l of doUser(userId)) l.horario = h;
    const e = emails.get(userId);
    if (e) e.horario = h;
  };
  const store: LembretesStore = {
    async now() { return clock(); },
    async doAluno(userId) {
      const dele = doUser(userId);
      const h = dele[0]?.horario ?? emails.get(userId)?.horario;
      return h ? { horario: h, endpoints: dele.map((l) => l.endpoint), email: emails.has(userId) } : null;
    },
    async salvar(userId, inscricao, h) {
      const antes = linhas.find((l) => l.endpoint === inscricao.endpoint);
      const nova = antes?.userId !== userId;
      if (nova) {
        tirar((l) => l.endpoint === inscricao.endpoint);
        linhas.push({ ...inscricao, userId, horario: h, desde: studyDay(clock()) });
      } else Object.assign(antes!, inscricao);
      porHorario(userId, h);
      const velhos = doUser(userId).slice(0, -MAX_APARELHOS);
      tirar((l) => velhos.includes(l));
      return nova;
    },
    async mudarHorario(userId, h) { porHorario(userId, h); },
    async ligarEmail(userId, endereco, h) {
      const antes = emails.get(userId);
      emails.set(userId, { sair: randomUUID(), desde: studyDay(clock()), ...antes, endereco, horario: h });
      porHorario(userId, h);
    },
    async desligarEmail(userId) { emails.delete(userId); },
    async sairPeloLink(sair) { for (const [id, e] of emails) if (e.sair === sair) emails.delete(id); },
    async emailsDoDia() { return enviados.filter((e) => e.canal === 'email').length; },
    async remover(userId, endpoint) { tirar((l) => l.userId === userId && l.endpoint === endpoint); },
    async candidatos(h, hoje, depoisDe, limite) {
      const ids = [...new Set([...linhas.filter((l) => l.horario === h).map((l) => l.userId), ...[...emails].filter(([, e]) => e.horario === h).map(([id]) => id)])];
      return ids.filter((id) => id > depoisDe).sort()
        .filter((id) => alunos.get(id)?.ultimoDia !== hoje && !enviados.some((e) => e.userId === id && e.dia === hoje))
        .slice(0, limite)
        .map((id) => {
          const e = emails.get(id);
          return {
            userId: id, sequencia: 0, ultimoDia: null, revisar: 0, ...alunos.get(id),
            desde: [...doUser(id).map((l) => l.desde), ...(e ? [e.desde] : [])].sort()[0]!,
            aparelhos: doUser(id).map(({ endpoint, p256dh, auth }) => ({ endpoint, p256dh, auth })),
            email: e ? { endereco: e.endereco, sair: e.sair } : null,
          };
        });
    },
    async reservar(userId, dia, tipo, canal) {
      if (enviados.some((e) => e.userId === userId && e.dia === dia)) return false;
      enviados.push({ userId, dia, tipo, canal });
      return true;
    },
    async liberar(userId, dia) {
      const i = enviados.findIndex((e) => e.userId === userId && e.dia === dia);
      if (i >= 0) enviados.splice(i, 1);
    },
  };
  return Object.assign(store, { alunos, enviados });
}
