-- Carreira escolhida no onboarding (content/carreiras.ts). Planos salvos
-- antes ficam com NULL e seguem valendo: a tela trata como "Outra".
ALTER TABLE v2.study_plans ADD COLUMN IF NOT EXISTS carreira text;
