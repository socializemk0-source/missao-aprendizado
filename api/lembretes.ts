// /api/lembretes — lembretes de estudo por notificação e e-mail (server/lembretes.ts).
//   Aluno logado:
//     GET                              → { disponivel, emailDisponivel, chave, horario, endpoints, email }
//     POST   { inscricao, horario }    → liga neste aparelho e manda uma confirmação
//     POST   { email: true, horario }  → liga por e-mail (sempre o e-mail do login)
//     PATCH  { horario }               → muda o horário (vale para os aparelhos e o e-mail)
//     DELETE { endpoint } | { email: true } → desliga um aparelho | o e-mail
//   Link do e-mail, sem login (o código sorteado é a autorização):
//     POST ?sair=<código>              → cancela (também o botão do Gmail, RFC 8058)
//     GET  ?sair=<código>              → vai para a página com o botão de cancelar
//   Agendador da Vercel (vercel.json, "crons"): GET com
//     Authorization: Bearer <CRON_SECRET> → manda os lembretes do horário.
//     Fica na mesma função porque o plano grátis limita a 12.

import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { authenticate, bearerToken, type VerifyToken } from '../server/auth.js';
import { jsonBody, methodNotAllowed, type ApiRequest, type ApiResponse } from '../server/http.js';
import {
  confirmacao, configLembretes, endpointPermitido, enviarLembretes, enviarPara, webPush,
  type ConfigLembretes, type EnviarPush, type LembretesStore,
} from '../server/lembretes.js';
import { configEmail, resend, type ConfigEmail, type EnviarEmail } from '../server/lembretes-email.js';
import { postgresLembretes } from '../server/lembretes-pg.js';
import { LIMITES, limitarAluno, limitarIp, postgresLimiter, type RateLimiter } from '../server/limite.js';
import { errorText, log } from '../server/log.js';
import { comSeguranca } from '../server/seguranca.js';
import { verifySupabaseToken } from '../server/supabase.js';
import { HORARIOS, type EstadoLembretes, type HorarioId, type Ligados } from '../shared/lembretes.js';

export const config = { maxDuration: 60 };

const horarioSchema = z.enum(HORARIOS.map((h) => h.id) as [HorarioId, ...HorarioId[]]);
const endpointSchema = z.string().max(1000).refine(endpointPermitido);
const ligarSchema = z.object({
  inscricao: z.object({
    endpoint: endpointSchema,
    keys: z.object({ p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}=?$/), auth: z.string().regex(/^[A-Za-z0-9_-]{22}(==)?$/) }),
  }),
  horario: horarioSchema,
});

const emailSchema = z.object({ email: z.literal(true), horario: horarioSchema });
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const hash = (s: string) => createHash('sha256').update(s).digest();

export function createLembretesHandler(deps: {
  verifyToken: VerifyToken;
  store: LembretesStore;
  config: ConfigLembretes | null;
  push?: (config: ConfigLembretes) => EnviarPush;
  configEmail?: ConfigEmail | null;
  email?: (config: ConfigEmail) => EnviarEmail;
  segredoAgendador: string | undefined;
  limiter?: RateLimiter | null;
}) {
  const { store } = deps;
  const push = deps.config ? (deps.push ?? webPush)(deps.config) : null;
  const email = deps.configEmail ? (deps.email ?? resend)(deps.configEmail) : null;
  const segredo = deps.segredoAgendador?.trim();

  return async function lembretesHandler(req: ApiRequest, res: ApiResponse): Promise<void> {
    const metodo = req.method ?? '';
    if (!['GET', 'POST', 'PATCH', 'DELETE'].includes(metodo)) return methodNotAllowed(res, ['GET', 'POST', 'PATCH', 'DELETE']);
    if (!(await limitarIp(deps.limiter, req, res))) return;

    const sair = um(req.query.sair);
    if (sair !== undefined && (metodo === 'GET' || metodo === 'POST')) {
      if (!z.uuid().safeParse(sair).success) {
        res.status(400).json({ error: 'Este link está incompleto. Abra de novo pelo e-mail.', code: 'invalid_params' });
        return;
      }
      // Abrir o link não cancela: há antivírus que abre todos os links do e-mail.
      if (metodo === 'GET') {
        res.setHeader('Location', `/sair-do-lembrete#${sair}`);
        res.status(302).json({});
        return;
      }
      await store.sairPeloLink(sair);
      res.status(200).json({ ok: true }); // igual para código que não existe
      return;
    }

    const token = bearerToken(req);
    if (metodo === 'GET' && segredo && token && timingSafeEqual(hash(token), hash(segredo))) {
      if (!push && !email) {
        res.status(503).json({ error: 'Lembretes sem as chaves de envio.', code: 'LEMBRETES_DESLIGADOS' });
        return;
      }
      const total = await enviarLembretes(store, { push, email, tetoEmailDia: deps.configEmail?.tetoDia ?? 0 }, await store.now());
      log.info('[lembretes]', JSON.stringify(total));
      res.status(200).json(total);
      return;
    }

    const user = await authenticate(req, res, deps.verifyToken);
    if (!user) return;
    if (!(await limitarAluno(deps.limiter, res, 'lembretes', user.id, LIMITES.lembretesPorMinuto))) return;

    const estado = async (): Promise<Ligados> => (await store.doAluno(user.id)) ?? { horario: null, endpoints: [], email: false };
    const invalido = () => res.status(400).json({ error: 'Envio inválido.', code: 'invalid_params' });
    try {
      if (metodo === 'GET') {
        const emailDisponivel = Boolean(email && user.email);
        const corpo: EstadoLembretes = {
          disponivel: Boolean(push), emailDisponivel, chave: deps.config?.publica ?? null,
          // Sem nada configurado, nem consulta o banco (a migração pode não ter rodado).
          ...(push || emailDisponivel ? await estado() : { horario: null, endpoints: [], email: false }),
        };
        res.status(200).json(corpo);
        return;
      }

      if (metodo === 'DELETE') {
        const p = z.union([z.object({ email: z.literal(true) }), z.object({ endpoint: z.string().min(1).max(1000) })]).safeParse(jsonBody(req));
        if (!p.success) return invalido();
        if ('email' in p.data) await store.desligarEmail(user.id);
        else await store.remover(user.id, p.data.endpoint);
        res.status(200).json(await estado());
        return;
      }

      if (metodo === 'PATCH') {
        const p = z.object({ horario: horarioSchema }).safeParse(jsonBody(req));
        if (!p.success) return invalido();
        if (!(await store.doAluno(user.id))) {
          res.status(404).json({ error: 'Ligue o lembrete primeiro.', code: 'SEM_LEMBRETE' });
          return;
        }
        await store.mudarHorario(user.id, p.data.horario);
        res.status(200).json(await estado());
        return;
      }

      const porEmail = emailSchema.safeParse(jsonBody(req));
      if (porEmail.success) {
        if (!email) {
          res.status(503).json({ error: 'O lembrete por e-mail não está disponível agora.', code: 'LEMBRETES_DESLIGADOS' });
          return;
        }
        if (!user.email) {
          res.status(400).json({ error: 'Sua conta não tem e-mail cadastrado.', code: 'SEM_EMAIL' });
          return;
        }
        await store.ligarEmail(user.id, user.email, porEmail.data.horario);
        res.status(200).json(await estado());
        return;
      }

      const p = ligarSchema.safeParse(jsonBody(req));
      if (!p.success) return invalido();
      if (!push) {
        res.status(503).json({ error: 'Os lembretes não estão disponíveis agora.', code: 'LEMBRETES_DESLIGADOS' });
        return;
      }
      const { endpoint, keys } = p.data.inscricao;
      const aparelho = { endpoint, ...keys };
      // Aparelho novo: a primeira notificação chega na hora e mostra que funciona.
      if (await store.salvar(user.id, aparelho, p.data.horario)) {
        await enviarPara(store, push, user.id, aparelho, confirmacao(p.data.horario));
      }
      res.status(200).json(await estado());
    } catch (err) {
      log.erro('[lembretes] erro:', errorText(err));
      res.status(500).json({ error: 'Não foi possível mexer nos lembretes agora. Tente de novo.' });
    }
  };
}

export default comSeguranca(createLembretesHandler({
  verifyToken: verifySupabaseToken, store: postgresLembretes, config: configLembretes(), configEmail: configEmail(), limiter: postgresLimiter,
  segredoAgendador: process.env.CRON_SECRET,
}), { metodos: ['GET', 'POST', 'PATCH', 'DELETE'], headers: ['Authorization', 'Content-Type'] });
