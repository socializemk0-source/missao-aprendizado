// /api/lembretes — lembretes de estudo por notificação (server/lembretes.ts).
//   Aluno logado:
//     GET                              → { disponivel, chave, horario, endpoints }
//     POST   { inscricao, horario }    → liga neste aparelho e manda uma confirmação
//     PATCH  { horario }               → muda o horário (vale para todos os aparelhos)
//     DELETE { endpoint }              → desliga um aparelho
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
import { postgresLembretes } from '../server/lembretes-pg.js';
import { LIMITES, limitarAluno, limitarIp, postgresLimiter, type RateLimiter } from '../server/limite.js';
import { errorText, log } from '../server/log.js';
import { comSeguranca } from '../server/seguranca.js';
import { verifySupabaseToken } from '../server/supabase.js';
import { HORARIOS, type EstadoLembretes, type HorarioId } from '../shared/lembretes.js';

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

const hash = (s: string) => createHash('sha256').update(s).digest();

export function createLembretesHandler(deps: {
  verifyToken: VerifyToken;
  store: LembretesStore;
  config: ConfigLembretes | null;
  push?: (config: ConfigLembretes) => EnviarPush;
  segredoAgendador: string | undefined;
  limiter?: RateLimiter | null;
}) {
  const { store } = deps;
  const push = deps.config ? (deps.push ?? webPush)(deps.config) : null;
  const segredo = deps.segredoAgendador?.trim();

  return async function lembretesHandler(req: ApiRequest, res: ApiResponse): Promise<void> {
    const metodo = req.method ?? '';
    if (!['GET', 'POST', 'PATCH', 'DELETE'].includes(metodo)) return methodNotAllowed(res, ['GET', 'POST', 'PATCH', 'DELETE']);
    if (!(await limitarIp(deps.limiter, req, res))) return;

    const token = bearerToken(req);
    if (metodo === 'GET' && segredo && token && timingSafeEqual(hash(token), hash(segredo))) {
      if (!push) {
        res.status(503).json({ error: 'Lembretes sem as chaves de envio.', code: 'LEMBRETES_DESLIGADOS' });
        return;
      }
      const total = await enviarLembretes(store, push, await store.now());
      log.info('[lembretes]', JSON.stringify(total));
      res.status(200).json(total);
      return;
    }

    const user = await authenticate(req, res, deps.verifyToken);
    if (!user) return;
    if (!(await limitarAluno(deps.limiter, res, 'lembretes', user.id, LIMITES.lembretesPorMinuto))) return;

    const estado = async () => (await store.doAluno(user.id)) ?? { horario: null, endpoints: [] };
    const invalido = () => res.status(400).json({ error: 'Envio inválido.', code: 'invalid_params' });
    try {
      if (metodo === 'GET') {
        const corpo: EstadoLembretes = deps.config
          ? { disponivel: true, chave: deps.config.publica, ...(await estado()) }
          : { disponivel: false, chave: null, horario: null, endpoints: [] };
        res.status(200).json(corpo);
        return;
      }

      if (metodo === 'DELETE') {
        const p = z.object({ endpoint: z.string().min(1).max(1000) }).safeParse(jsonBody(req));
        if (!p.success) return invalido();
        await store.remover(user.id, p.data.endpoint);
        res.status(200).json(await estado());
        return;
      }

      if (metodo === 'PATCH') {
        const p = z.object({ horario: horarioSchema }).safeParse(jsonBody(req));
        if (!p.success) return invalido();
        if (!(await store.doAluno(user.id))) {
          res.status(404).json({ error: 'Ligue os lembretes neste aparelho primeiro.', code: 'SEM_LEMBRETE' });
          return;
        }
        await store.mudarHorario(user.id, p.data.horario);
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
  verifyToken: verifySupabaseToken, store: postgresLembretes, config: configLembretes(), limiter: postgresLimiter,
  segredoAgendador: process.env.CRON_SECRET,
}), { metodos: ['GET', 'POST', 'PATCH', 'DELETE'], headers: ['Authorization', 'Content-Type'] });
