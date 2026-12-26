# Lembretes de estudo

O Tico chama o aluno por notificação, no horário que ele escolheu. Só para
quem ligou, no máximo uma vez por dia e nunca se a pessoa já estudou.

## Para ligar em produção (dono)

Até o passo 2, o app não oferece lembrete nenhum. Nada quebra se você parar no meio.

1. **Banco:** no SQL Editor do Supabase, rode `supabase/migrations/0059_v2_lembretes.sql`.
2. **Chaves:** no seu computador, dentro da pasta do projeto, rode
   `node scripts/gerar-chaves-lembretes.mjs`. Ele mostra três linhas. Na Vercel, em
   *Settings → Environment Variables*, crie as três, **só em Production**:
   `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `CRON_SECRET`.
   Não mande essas linhas por chat nem por e-mail. Rode uma vez só: se trocar
   as chaves VAPID depois, todo mundo precisa ligar o lembrete de novo.
3. **Publicar** uma versão nova. As variáveis só valem no próximo deploy.
4. **Conferir:** na Vercel, *Settings → Cron Jobs* deve listar três agendamentos de
   `/api/lembretes`. O botão *Run* dispara na hora, mas só envia se o horário
   for de 8h às 10h59, de 12h às 14h59 ou de 19h às 21h59.
5. **Testar no celular:** abra o app, termine uma fase e toque em "Quero o
   lembrete". A primeira notificação chega na hora. No iPhone, instale o app antes.

## Regras

| Regra | Onde |
|---|---|
| Horários: 8h, 12h e 19h de Brasília. No plano grátis, a Vercel roda em qualquer minuto daquela hora | `shared/lembretes.ts`, `vercel.json` |
| Dias sem estudar em que ainda chama: 1, 2, 3, 5, 7, 14 e 30. O de 30 avisa que é o último | `valeLembrar` em `server/lembretes.ts` |
| Textos (tom do Tico, sem promessa de aprovação) | `montarLembrete` em `server/lembretes.ts` |
| Um por aluno por dia, mesmo se o agendador rodar duas vezes | `v2.lembretes_enviados` |
| Até 5 aparelhos por aluno. O que cancela a permissão é esquecido | `server/lembretes-pg.ts` |

A Vercel não repete um agendamento que falhou: naquele dia, aquele horário fica sem lembrete.

## Está funcionando?

Quantos lembretes saíram por dia e quantas pessoas estudaram depois de
receber, no mesmo dia (só leitura):

```sql
select l.dia, l.tipo, count(*) as lembrados,
  count(*) filter (where exists (
    select 1 from v2.answers a
    where a.user_id = l.user_id and a.day = l.dia and a.created_at > l.enviado_em
  )) as estudaram_depois
from v2.lembretes_enviados l
group by 1, 2 order by 1 desc, 2;
```

Conta quem respondeu questão (trilha, prática, revisão ou simulado); quem só jogou não entra. Isso mostra
quem voltou depois do aviso, não que voltou por causa dele.
