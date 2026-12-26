// Lembretes de estudo por notificação (Web Push). Regras:
// - só para quem ligou, no horário que a pessoa escolheu;
// - no máximo 1 por dia, e nenhum se ela já estudou hoje;
// - quem some recebe cada vez menos, e depois de 30 dias paramos;
// - o texto só diz o que é verdade (sequência e revisões vêm do banco).
// Como ligar em produção e medir: docs/lembretes.md.

import { sendNotification, WebPushError } from 'web-push';
import { HORARIOS, horario as dadosDoHorario, type HorarioId } from '../shared/lembretes.js';
import { studyDay } from './game.js';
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
}

export interface LembretesStore {
  now(): Promise<Date>;
  doAluno(userId: string): Promise<{ horario: HorarioId; endpoints: string[] } | null>;
  // Devolve se o aparelho é novo para este aluno.
  salvar(userId: string, inscricao: Inscricao, horario: HorarioId): Promise<boolean>;
  mudarHorario(userId: string, horario: HorarioId): Promise<void>;
  remover(userId: string, endpoint: string): Promise<void>;
  // Quem escolheu este horário, não estudou nem foi lembrado hoje; em ordem
  // de userId, a partir do seguinte a `depoisDe`.
  candidatos(horario: HorarioId, hoje: string, depoisDe: string, limite: number): Promise<Candidato[]>;
  // Marca o dia ANTES de enviar. false = outra execução já marcou.
  reservar(userId: string, dia: string, tipo: TipoLembrete): Promise<boolean>;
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

export async function enviarLembretes(store: LembretesStore, push: EnviarPush, now: Date): Promise<{ horario: HorarioId | null; enviados: number; falhas: number }> {
  const h = horarioDaHora(now);
  const total = { horario: h, enviados: 0, falhas: 0 };
  if (!h) return total;
  const hoje = studyDay(now);
  const inicio = Date.now();
  for (let depoisDe = ''; ;) {
    const lote = await store.candidatos(h, hoje, depoisDe, LOTE);
    for (let i = 0; i < lote.length; i += JUNTOS) {
      if (Date.now() - inicio > TEMPO_MAX_MS) {
        log.erro('[lembretes] tempo esgotado: parte dos alunos ficou sem lembrete hoje');
        return total;
      }
      for (const r of await Promise.all(lote.slice(i, i + JUNTOS).map((c) => lembrar(store, push, c, hoje)))) {
        if (r === 'ok') total.enviados++;
        if (r === 'falha') total.falhas++;
      }
    }
    if (lote.length < LOTE) return total;
    depoisDe = lote.at(-1)!.userId;
  }
}

async function lembrar(store: LembretesStore, push: EnviarPush, c: Candidato, hoje: string): Promise<'ok' | 'falha' | 'pulou'> {
  const dias = diasEntre(c.ultimoDia ?? c.desde, hoje);
  if (!valeLembrar(dias)) return 'pulou';
  const lembrete = montarLembrete({ dias, sequencia: c.sequencia, revisar: c.revisar, hoje });
  try {
    if (!(await store.reservar(c.userId, hoje, lembrete.tipo))) return 'pulou';
    const resultados = await Promise.all(c.aparelhos.map((a) => enviarPara(store, push, c.userId, a, lembrete)));
    if (resultados.includes('ok')) return 'ok';
    await store.liberar(c.userId, hoje);
    return resultados.includes('falha') ? 'falha' : 'pulou';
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
  const enviados: { userId: string; dia: string; tipo: TipoLembrete }[] = [];
  const alunos = new Map<string, AlunoDeTeste>();
  const tirar = (fora: (l: (typeof linhas)[number]) => boolean) => {
    for (let i = linhas.length - 1; i >= 0; i--) if (fora(linhas[i]!)) linhas.splice(i, 1);
  };
  const doUser = (userId: string) => linhas.filter((l) => l.userId === userId);
  const store: LembretesStore = {
    async now() { return clock(); },
    async doAluno(userId) {
      const dele = doUser(userId);
      return dele.length ? { horario: dele[0]!.horario, endpoints: dele.map((l) => l.endpoint) } : null;
    },
    async salvar(userId, inscricao, h) {
      const antes = linhas.find((l) => l.endpoint === inscricao.endpoint);
      const nova = antes?.userId !== userId;
      const desde = !nova && antes ? antes.desde : studyDay(clock());
      if (nova) {
        tirar((l) => l.endpoint === inscricao.endpoint);
        linhas.push({ ...inscricao, userId, horario: h, desde });
      } else Object.assign(antes!, inscricao);
      for (const l of doUser(userId)) l.horario = h;
      const velhos = doUser(userId).slice(0, -MAX_APARELHOS);
      tirar((l) => velhos.includes(l));
      return nova;
    },
    async mudarHorario(userId, h) { for (const l of doUser(userId)) l.horario = h; },
    async remover(userId, endpoint) { tirar((l) => l.userId === userId && l.endpoint === endpoint); },
    async candidatos(h, hoje, depoisDe, limite) {
      const ids = [...new Set(linhas.filter((l) => l.horario === h && l.userId > depoisDe).map((l) => l.userId))].sort();
      return ids
        .filter((id) => alunos.get(id)?.ultimoDia !== hoje && !enviados.some((e) => e.userId === id && e.dia === hoje))
        .slice(0, limite)
        .map((id) => ({
          userId: id, sequencia: 0, ultimoDia: null, revisar: 0, ...alunos.get(id),
          desde: doUser(id).map((l) => l.desde).sort()[0]!,
          aparelhos: doUser(id).map(({ endpoint, p256dh, auth }) => ({ endpoint, p256dh, auth })),
        }));
    },
    async reservar(userId, dia, tipo) {
      if (enviados.some((e) => e.userId === userId && e.dia === dia)) return false;
      enviados.push({ userId, dia, tipo });
      return true;
    },
    async liberar(userId, dia) {
      const i = enviados.findIndex((e) => e.userId === userId && e.dia === dia);
      if (i >= 0) enviados.splice(i, 1);
    },
  };
  return Object.assign(store, { alunos, enviados });
}
