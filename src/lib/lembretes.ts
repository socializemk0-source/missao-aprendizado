// Lembretes de estudo neste aparelho: permissão do navegador, inscrição para
// receber notificações e /api/lembretes. Quem envia é o servidor; quem mostra
// é o service worker (public/sw.js).

import type { EstadoLembretes, HorarioId, Ligados } from '../../shared/lembretes';
import { api } from './api';

const ROTA = '/api/lembretes';
const ESPERA_MS = 20_000;

export function suportaLembretes(): boolean {
  return Boolean(globalThis.navigator?.serviceWorker) && typeof globalThis.Notification !== 'undefined' && 'PushManager' in globalThis;
}

export const permissaoNegada = () => suportaLembretes() && Notification.permission === 'denied';

// O registro do service worker (só existe no site publicado).
async function registro(): Promise<ServiceWorkerRegistration | null> {
  if (!suportaLembretes()) return null;
  return (await navigator.serviceWorker.getRegistration().catch(() => undefined)) ?? null;
}

export async function endpointDesteAparelho(): Promise<string | null> {
  const reg = await registro();
  return (await reg?.pushManager.getSubscription().catch(() => null))?.endpoint ?? null;
}

export const buscarLembretes = () => api<EstadoLembretes>(ROTA);

function chaveEmBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const texto = atob(base64url.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(texto, (c) => c.charCodeAt(0));
}

const mesmaChave = (sub: PushSubscription, chave: Uint8Array) => {
  const atual = sub.options?.applicationServerKey;
  return !atual || (atual.byteLength === chave.length && new Uint8Array(atual).every((b, i) => b === chave[i]));
};

// Chamar direto do toque no botão: o navegador só mostra o pedido de
// permissão em resposta a um toque.
export async function ligarLembretes(chave: string, horario: HorarioId): Promise<Ligados | 'negado' | 'adiado'> {
  const permissao = await Notification.requestPermission();
  if (permissao === 'denied') return 'negado';
  if (permissao !== 'granted') return 'adiado';
  const reg = await registro();
  if (!reg) throw new Error('Este navegador não está pronto para receber lembretes. Atualize a página e tente de novo.');
  // Versão antiga do service worker não sabe mostrar notificação: a nova assume já (sem recarregar a página).
  reg.waiting?.postMessage({ type: 'SKIP_WAITING' });
  const bytes = chaveEmBytes(chave);
  let sub: PushSubscription;
  try {
    const antiga = await reg.pushManager.getSubscription();
    if (antiga && !mesmaChave(antiga, bytes)) await antiga.unsubscribe();
    // Sem resposta do serviço de notificação (rede que bloqueia), o navegador pode esperar para sempre.
    sub = await Promise.race([
      reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes }),
      new Promise<never>((_, recusar) => setTimeout(() => recusar(new Error('sem resposta')), ESPERA_MS)),
    ]);
  } catch {
    throw new Error('O navegador não conseguiu ligar as notificações agora. Tente de novo em instantes.');
  }
  const { endpoint, keys } = sub.toJSON();
  return api(ROTA, { method: 'POST', body: JSON.stringify({ inscricao: { endpoint, keys }, horario }) });
}

export const mudarHorario = (horario: HorarioId) =>
  api<Ligados>(ROTA, { method: 'PATCH', body: JSON.stringify({ horario }) });

// Por e-mail: o endereço é sempre o do login (quem decide é o servidor).
export const ligarEmail = (horario: HorarioId) =>
  api<Ligados>(ROTA, { method: 'POST', body: JSON.stringify({ email: true, horario }) });
export const desligarEmail = () => api<Ligados>(ROTA, { method: 'DELETE', body: JSON.stringify({ email: true }) });
export const sairPeloLink = (codigo: string) => api(`${ROTA}?sair=${encodeURIComponent(codigo)}`, { method: 'POST' });

export async function desligarLembretes(): Promise<void> {
  const sub = await (await registro())?.pushManager.getSubscription();
  if (!sub) return;
  await api(ROTA, { method: 'DELETE', body: JSON.stringify({ endpoint: sub.endpoint }) });
  await sub.unsubscribe().catch(() => false);
}

// Ao sair da conta: este aparelho para de receber os avisos dela. Nunca
// impede nem atrasa a saída por mais de 3 segundos.
export async function esquecerAparelhoAoSair(): Promise<void> {
  try {
    const sub = await (await registro())?.pushManager.getSubscription();
    if (!sub) return;
    await Promise.race([
      Promise.allSettled([
        api(ROTA, { method: 'DELETE', body: JSON.stringify({ endpoint: sub.endpoint }) }),
        sub.unsubscribe(), // mesmo sem internet, este navegador para de receber
      ]),
      new Promise((r) => setTimeout(r, 3000)),
    ]);
  } catch {
    // segue saindo
  }
}

// Convite no fim da sessão: "Agora não" vale por 14 dias.
const ADIADO_KEY = 'aprova-tico:lembrete-adiado';
const ADIADO_MS = 14 * 24 * 60 * 60 * 1000;

export function conviteAdiado(): boolean {
  try {
    const em = Number(localStorage.getItem(ADIADO_KEY));
    return em > 0 && Date.now() - em < ADIADO_MS;
  } catch {
    return false;
  }
}

export function adiarConvite(): void {
  try {
    localStorage.setItem(ADIADO_KEY, String(Date.now()));
  } catch {
    // sem armazenamento: some só desta tela
  }
}
