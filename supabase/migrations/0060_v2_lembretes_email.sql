-- Lembrete de estudo por e-mail. Rode depois da 0059. Idempotente.
--   lembretes_email: quem pediu o lembrete por e-mail. "sair" é o código do
--   link de cancelar, que funciona sem login.
--   lembretes_enviados.canal: por onde o lembrete saiu (também conta o teto
--   de e-mails do dia).

CREATE TABLE IF NOT EXISTS v2.lembretes_email (
  user_id   text PRIMARY KEY,
  email     text NOT NULL,
  horario   text NOT NULL CHECK (horario IN ('manha', 'almoco', 'noite')),
  sair      uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lembretes_email_horario ON v2.lembretes_email (horario, user_id);

ALTER TABLE v2.lembretes_enviados ADD COLUMN IF NOT EXISTS canal text NOT NULL DEFAULT 'push';
CREATE INDEX IF NOT EXISTS lembretes_enviados_email ON v2.lembretes_enviados (enviado_em) WHERE canal = 'email';

-- Como as outras tabelas do v2 (migrações 0016 e 0017): só o servidor lê e
-- grava. A chave pública e o JWT do aluno não alcançam nada.
ALTER TABLE v2.lembretes_email ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    RAISE NOTICE 'papéis anon/authenticated não existem: nada a fazer';
    RETURN;
  END IF;
  REVOKE ALL ON v2.lembretes_email FROM anon, authenticated;
  DROP POLICY IF EXISTS "select: so o servidor" ON v2.lembretes_email;
  DROP POLICY IF EXISTS "insert: so o servidor" ON v2.lembretes_email;
  DROP POLICY IF EXISTS "update: so o servidor" ON v2.lembretes_email;
  DROP POLICY IF EXISTS "delete: so o servidor" ON v2.lembretes_email;
  CREATE POLICY "select: so o servidor" ON v2.lembretes_email AS RESTRICTIVE FOR SELECT TO anon, authenticated USING (false);
  CREATE POLICY "insert: so o servidor" ON v2.lembretes_email AS RESTRICTIVE FOR INSERT TO anon, authenticated WITH CHECK (false);
  CREATE POLICY "update: so o servidor" ON v2.lembretes_email AS RESTRICTIVE FOR UPDATE TO anon, authenticated USING (false) WITH CHECK (false);
  CREATE POLICY "delete: so o servidor" ON v2.lembretes_email AS RESTRICTIVE FOR DELETE TO anon, authenticated USING (false);
END $$;
