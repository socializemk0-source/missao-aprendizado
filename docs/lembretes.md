# Lembretes de estudo

O Tico chama o aluno por notificação ou por e-mail, no horário que ele
escolheu. Só para quem ligou, no máximo uma vez por dia (somando os dois) e
nunca se a pessoa já estudou.

## Para ligar em produção (dono)

Até o passo 2, o app não oferece lembrete nenhum. Nada quebra se você parar no
meio. A parte do e-mail é opcional e vem depois.

1. **Banco:** no SQL Editor do Supabase, rode `supabase/migrations/0059_v2_lembretes.sql` e depois
   `supabase/migrations/0060_v2_lembretes_email.sql`. Rode as duas antes de publicar.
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

## Para ligar o e-mail (dono)

1. **Chave:** no Resend, *API Keys → Create API Key*, nome `lembretes`, permissão
   **Sending access** e domínio `aprovatico.com.br`.
2. Na Vercel, crie `RESEND_API_KEY` com essa chave, **só em Production**. O
   `CRON_SECRET` do passo 2 acima também precisa existir. Não mande a chave por chat.
3. **Publicar** uma versão nova.
4. **Testar:** no Perfil, marque "Lembrete por e-mail". Não há e-mail de boas-vindas:
   o primeiro chega no próximo horário escolhido em um dia sem estudo. Confira se caiu na
   caixa de entrada e toque em "Desligar este lembrete".

O plano grátis do Resend manda 100 e-mails por dia e 3.000 por mês, somando as
confirmações de cadastro e as trocas de senha. Por isso os lembretes param em 40 por
dia. Quando a Vercel mostrar no log "teto de e-mails do dia", é hora de pensar no plano
pago; aí crie `LEMBRETES_EMAIL_MAX_DIA` com o número novo.

**Só recebe quem marcou a opção.** Quem já tinha conta não autorizou o lembrete: não
inclua ninguém na tabela à mão.

## Regras

| Regra | Onde |
|---|---|
| Horários: 8h, 12h e 19h de Brasília. No plano grátis, a Vercel roda em qualquer minuto daquela hora | `shared/lembretes.ts`, `vercel.json` |
| Dias sem estudar em que ainda chama: 1, 2, 3, 5, 7, 14 e 30. O de 30 avisa que é o último | `valeLembrar` em `server/lembretes.ts` |
| Textos (tom do Tico, sem promessa de aprovação) | `montarLembrete` em `server/lembretes.ts` |
| Um por aluno por dia, mesmo se o agendador rodar duas vezes | `v2.lembretes_enviados` |
| E-mail só para quem ligou e não recebeu nenhuma notificação naquele dia. Vai para o e-mail do login | `enviarLembretes` em `server/lembretes.ts` |
| Todo e-mail traz o link de desligar, que funciona sem login, e o botão de cancelar do Gmail | `server/lembretes-email.ts`, `/sair-do-lembrete` |
| Se passar do teto do dia, recebe primeiro quem estudou há menos tempo | `enviarLembretes` |
| Até 5 aparelhos por aluno. O que cancela a permissão é esquecido | `server/lembretes-pg.ts` |

A Vercel não repete um agendamento que falhou: naquele dia, aquele horário fica sem lembrete.

## Está funcionando?

Quantos lembretes saíram por dia e quantas pessoas estudaram depois de
receber, no mesmo dia (só leitura):

```sql
select l.dia, l.canal, l.tipo, count(*) as lembrados,
  count(*) filter (where exists (
    select 1 from v2.answers a
    where a.user_id = l.user_id and a.day = l.dia and a.created_at > l.enviado_em
  )) as estudaram_depois
from v2.lembretes_enviados l
group by 1, 2, 3 order by 1 desc, 2, 3;
```

Conta quem respondeu questão (trilha, prática, revisão ou simulado); quem só jogou não entra. Isso mostra
quem voltou depois do aviso, não que voltou por causa dele.
