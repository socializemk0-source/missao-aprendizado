-- De onde o aluno veio quando criou a conta (link da bio, post, anúncio).
-- Rode depois da 0060. Idempotente.
--   Uma linha por conta; a primeira origem vale. Conta sem linha: veio direto
--   ou não sabemos.
--   clique: só a rede do anúncio, nunca o id do clique.

CREATE TABLE IF NOT EXISTS v2.origem_cadastro (
  user_id            text PRIMARY KEY,
  utm_source         text CHECK (char_length(utm_source) <= 120),
  utm_medium         text CHECK (char_length(utm_medium) <= 120),
  utm_campaign       text CHECK (char_length(utm_campaign) <= 120),
  utm_content        text CHECK (char_length(utm_content) <= 120),
  utm_term           text CHECK (char_length(utm_term) <= 120),
  clique             text CHECK (clique IN ('meta', 'google', 'tiktok')),
  primeira_visita_em timestamptz,
  criado_em          timestamptz NOT NULL DEFAULT now()
);

-- Como as outras tabelas do v2 (migrações 0016 e 0017): só o servidor lê e
-- grava. A chave pública e o JWT do aluno não alcançam nada.
ALTER TABLE v2.origem_cadastro ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    RAISE NOTICE 'papéis anon/authenticated não existem: nada a fazer';
    RETURN;
  END IF;
  REVOKE ALL ON v2.origem_cadastro FROM anon, authenticated;
  DROP POLICY IF EXISTS "select: so o servidor" ON v2.origem_cadastro;
  DROP POLICY IF EXISTS "insert: so o servidor" ON v2.origem_cadastro;
  DROP POLICY IF EXISTS "update: so o servidor" ON v2.origem_cadastro;
  DROP POLICY IF EXISTS "delete: so o servidor" ON v2.origem_cadastro;
  CREATE POLICY "select: so o servidor" ON v2.origem_cadastro AS RESTRICTIVE FOR SELECT TO anon, authenticated USING (false);
  CREATE POLICY "insert: so o servidor" ON v2.origem_cadastro AS RESTRICTIVE FOR INSERT TO anon, authenticated WITH CHECK (false);
  CREATE POLICY "update: so o servidor" ON v2.origem_cadastro AS RESTRICTIVE FOR UPDATE TO anon, authenticated USING (false) WITH CHECK (false);
  CREATE POLICY "delete: so o servidor" ON v2.origem_cadastro AS RESTRICTIVE FOR DELETE TO anon, authenticated USING (false);
END $$;
