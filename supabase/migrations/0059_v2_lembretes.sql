-- Lembretes de estudo por notificação no celular. Idempotente.
--   push_inscricoes: um aparelho por linha (o endereço que o navegador dá para
--   receber notificações), com o horário escolhido pelo aluno.
--   lembretes_enviados: no máximo um por aluno por dia. É a trava contra aviso
--   repetido e a medida de quantos voltam a estudar (docs/lembretes.md).

CREATE SCHEMA IF NOT EXISTS v2;

CREATE TABLE IF NOT EXISTS v2.push_inscricoes (
  endpoint  text PRIMARY KEY,
  user_id   text NOT NULL,
  p256dh    text NOT NULL,
  auth      text NOT NULL,
  horario   text NOT NULL CHECK (horario IN ('manha', 'almoco', 'noite')),
  criada_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_inscricoes_user ON v2.push_inscricoes (user_id);
CREATE INDEX IF NOT EXISTS push_inscricoes_horario ON v2.push_inscricoes (horario, user_id);

CREATE TABLE IF NOT EXISTS v2.lembretes_enviados (
  user_id    text NOT NULL,
  dia        date NOT NULL,
  tipo       text NOT NULL,
  enviado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, dia)
);

-- Como as outras tabelas do v2 (migrações 0016 e 0017): só o servidor lê e
-- grava. A chave pública e o JWT do aluno não alcançam nada.
ALTER TABLE v2.push_inscricoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE v2.lembretes_enviados ENABLE ROW LEVEL SECURITY;
DO $$
DECLARE
  t text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    RAISE NOTICE 'papéis anon/authenticated não existem: nada a fazer';
    RETURN;
  END IF;
  FOREACH t IN ARRAY ARRAY['push_inscricoes', 'lembretes_enviados'] LOOP
    EXECUTE format('REVOKE ALL ON v2.%I FROM anon, authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS "select: so o servidor" ON v2.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS "insert: so o servidor" ON v2.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS "update: so o servidor" ON v2.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS "delete: so o servidor" ON v2.%I', t);
    EXECUTE format('CREATE POLICY "select: so o servidor" ON v2.%I AS RESTRICTIVE FOR SELECT TO anon, authenticated USING (false)', t);
    EXECUTE format('CREATE POLICY "insert: so o servidor" ON v2.%I AS RESTRICTIVE FOR INSERT TO anon, authenticated WITH CHECK (false)', t);
    EXECUTE format('CREATE POLICY "update: so o servidor" ON v2.%I AS RESTRICTIVE FOR UPDATE TO anon, authenticated USING (false) WITH CHECK (false)', t);
    EXECUTE format('CREATE POLICY "delete: so o servidor" ON v2.%I AS RESTRICTIVE FOR DELETE TO anon, authenticated USING (false)', t);
  END LOOP;
END $$;
