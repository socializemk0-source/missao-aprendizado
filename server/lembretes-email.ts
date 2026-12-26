// Lembrete de estudo por e-mail (Resend). Plano B da notificação: só para
// quem pediu, e só no dia em que nenhuma notificação chegou. O texto é o
// mesmo do push (server/lembretes.ts). Como ligar: docs/lembretes.md.

import { createHash } from 'node:crypto';
import type { Lembrete } from './lembretes.js';
import { errorText, log } from './log.js';

export interface ConfigEmail { chave: string; site: string; tetoDia: number }

export interface Carta {
  para: string;
  sair: string; // código do link de cancelar
  chave: string; // aluno + dia: a mesma carta nunca sai duas vezes
  lembrete: Lembrete;
}

export type EnviarEmail = (carta: Carta) => Promise<'ok' | 'falha' | 'sem-cota'>;

// O plano grátis do Resend manda 100 e-mails por dia, somando as confirmações
// de cadastro e as trocas de senha. O teto deixa a maior parte para elas.
export const TETO_PADRAO = 40;

export function configEmail(env: NodeJS.ProcessEnv = process.env): ConfigEmail | null {
  const chave = env.RESEND_API_KEY?.trim();
  if (!chave) return null;
  if (!/^re_[A-Za-z0-9_]{8,}$/.test(chave)) {
    log.erro('[lembretes] RESEND_API_KEY fora do formato: lembrete por e-mail desligado');
    return null;
  }
  const teto = env.LEMBRETES_EMAIL_MAX_DIA?.trim() ?? '';
  return {
    chave,
    site: (env.APP_BASE_URL?.trim() || 'https://www.aprovatico.com.br').replace(/\/$/, ''),
    tetoDia: /^\d{1,6}$/.test(teto) ? Number(teto) : TETO_PADRAO,
  };
}

const escapar = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function montarEmail({ lembrete: l, sair }: Pick<Carta, 'lembrete' | 'sair'>, site: string): { subject: string; html: string; text: string } {
  const abrir = site + (l.url ?? '/hoje');
  const cancelar = `${site}/sair-do-lembrete#${sair}`;
  const botao = l.url === '/revisar' ? 'Revisar agora' : 'Abrir o Aprova Tico';
  const motivo = 'Você recebe este e-mail porque ligou o lembrete de estudo no Aprova Tico.';
  const fonte = "font-family:'Trebuchet MS',Arial,sans-serif";
  return {
    subject: l.titulo,
    text: `${l.titulo}\n\n${l.corpo}\n\n${botao}: ${abrir}\n\n--\n${motivo}\nNão quer mais? Desligue aqui: ${cancelar}\n`,
    html: `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapar(l.titulo)}</title></head>
<body style="margin:0;background:#f4f8fb">
<div style="display:none;max-height:0;overflow:hidden">${escapar(l.corpo)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f8fb"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #dfe8ef;border-radius:18px"><tr><td align="center" style="padding:28px 24px;${fonte};color:#1d3448">
<img src="${site}/icons/icon-192.png" width="72" height="72" alt="Tico, a capivara do Aprova Tico" style="display:block;border-radius:16px">
<h1 style="margin:18px 0 8px;font-size:22px;line-height:1.3">${escapar(l.titulo)}</h1>
<p style="margin:0 0 22px;font-size:16px;line-height:1.5">${escapar(l.corpo)}</p>
<a href="${abrir}" style="display:inline-block;padding:14px 26px;border-radius:14px;background:#2f7d1f;color:#ffffff;font-size:16px;font-weight:bold;text-decoration:none">${botao}</a>
</td></tr></table>
<p style="max-width:440px;margin:18px auto 0;${fonte};font-size:13px;line-height:1.5;color:#54697a">${motivo}<br><a href="${cancelar}" style="color:#54697a">Desligar este lembrete</a> &nbsp;·&nbsp; <a href="${site}/perfil#lembretes" style="color:#54697a">Mudar o horário</a></p>
</td></tr></table></body></html>`,
  };
}

export function resend(config: ConfigEmail, send: typeof fetch = fetch): EnviarEmail {
  return async (carta) => {
    try {
      const res = await send('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.chave}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': createHash('sha256').update(`lembrete:${carta.chave}`).digest('hex'),
        },
        body: JSON.stringify({
          from: 'Tico, do Aprova Tico <lembrete@aprovatico.com.br>',
          to: [carta.para],
          reply_to: 'contato@aprovatico.com.br',
          ...montarEmail(carta, config.site),
          // Botão "Cancelar inscrição" do Gmail e do Yahoo (RFC 8058).
          headers: {
            'List-Unsubscribe': `<${config.site}/api/lembretes?sair=${carta.sair}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          },
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) return 'ok';
      // Só o código do erro vai para o log: a mensagem pode trazer o endereço.
      const { name } = (await res.json().catch(() => ({}))) as { name?: unknown };
      if (res.status === 429 && (name === 'daily_quota_exceeded' || name === 'monthly_quota_exceeded')) return 'sem-cota';
      log.aviso('[lembretes] e-mail recusado pelo Resend: HTTP', res.status, typeof name === 'string' && /^[a-z_]{1,60}$/.test(name) ? name : '');
      return 'falha';
    } catch (err) {
      log.aviso('[lembretes] e-mail não saiu:', errorText(err));
      return 'falha';
    }
  };
}
