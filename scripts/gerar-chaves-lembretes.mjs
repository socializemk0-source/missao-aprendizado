// Gera as três variáveis dos lembretes (docs/lembretes.md). Rode UMA vez e
// cole na Vercel: trocar as chaves VAPID depois desliga os lembretes de todo
// mundo. Não salva em arquivo nem manda para lugar nenhum.
// Uso: node scripts/gerar-chaves-lembretes.mjs
import { randomBytes } from 'node:crypto';
import { generateVAPIDKeys } from 'web-push';

const { publicKey, privateKey } = generateVAPIDKeys();
console.log(`VAPID_PUBLIC_KEY=${publicKey}\nVAPID_PRIVATE_KEY=${privateKey}\nCRON_SECRET=${randomBytes(32).toString('hex')}`);
