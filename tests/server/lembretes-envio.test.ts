// O envio de verdade (web-push): o que vai na mensagem e o que cada resposta
// do serviço de notificação significa. Só a chamada de rede é simulada.
import { createECDH, randomBytes } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';

const sendNotification = vi.hoisted(() => vi.fn());
vi.mock('web-push', async (original) => ({ ...(await original<typeof import('web-push')>()), sendNotification }));

const { WebPushError, generateRequestDetails, generateVAPIDKeys } = await import('web-push');
const { confirmacao, configLembretes, webPush } = await import('../../server/lembretes.js');

const chaves = generateVAPIDKeys();
const config = configLembretes({ VAPID_PUBLIC_KEY: chaves.publicKey, VAPID_PRIVATE_KEY: chaves.privateKey } as NodeJS.ProcessEnv)!;
const aparelho = { endpoint: 'https://fcm.googleapis.com/fcm/send/x', p256dh: createECDH('prime256v1').generateKeys().toString('base64url'), auth: randomBytes(16).toString('base64url') };
const resposta = (status: number) => new WebPushError('x', status, {}, '', aparelho.endpoint);

afterEach(() => { vi.restoreAllMocks(); sendNotification.mockReset(); });

it('monta um pedido válido e criptografado, que expira em 4 horas', async () => {
  sendNotification.mockResolvedValue({});
  expect(await webPush(config)(aparelho, confirmacao('noite'))).toBe('ok');
  const pedido = generateRequestDetails(...(sendNotification.mock.calls[0] as Parameters<typeof generateRequestDetails>));
  expect(pedido.headers).toMatchObject({ TTL: 14400, 'Content-Encoding': 'aes128gcm', Topic: 'lembrete' });
  expect(String(pedido.headers.Authorization)).toMatch(/^vapid t=/);
  expect(Buffer.from(pedido.body as Buffer).toString('latin1')).not.toContain('Lembrete');
});

it('404 e 410: aparelho sumiu; outro erro do serviço: falha, sem expor o endereço no log', async () => {
  const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const enviar = async (status: number) => { sendNotification.mockRejectedValueOnce(resposta(status)); return webPush(config)(aparelho, confirmacao('noite')); };
  expect([await enviar(404), await enviar(410), await enviar(403), await enviar(500)]).toEqual(['sumiu', 'sumiu', 'falha', 'falha']);
  expect(JSON.stringify(aviso.mock.calls)).not.toContain('fcm.googleapis.com');
});
