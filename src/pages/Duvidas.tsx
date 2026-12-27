// Dúvidas frequentes e a lista de e-mail (para quem ainda não quer criar conta).

import { LeadForm } from './landing/LeadForm';
import { LegalShell } from './LegalShell';

const FAQ = [
  { q: 'É grátis mesmo?', a: 'Sim. O plano grátis não pede cartão e não expira. Ele inclui os 5 primeiros capítulos da trilha, a prática com questões de provas oficiais, a revisão dos erros e 1 simulado por dia. Na trilha são 5 vidas, que voltam sozinhas; praticar e revisar não gastam vidas.' },
  { q: 'De onde vêm as questões?', a: 'De dois lugares, e cada questão diz qual é o dela. Mais de 1.200 questões de provas oficiais, de 2021 a 2025, com banca, órgão e ano, conferidas com o gabarito publicado. E as questões da trilha, escritas pela nossa equipe no estilo das principais bancas. Todas têm explicação.' },
  { q: 'Serve para o meu concurso?', a: 'Começamos pelas disciplinas que mais caem em concursos: Português, Raciocínio Lógico, Informática, Direito Constitucional e Direito Administrativo. Novos conteúdos entram na trilha com frequência.' },
  { q: 'Como funciona a correção de redação?', a: 'Você escreve no app e a IA avalia pelos critérios da banca escolhida, com nota por critério e trechos para revisar. É uma nota estimada para treino, que não substitui a correção de um professor.' },
  { q: 'O PRO renova sozinho?', a: 'Não. O PRO é um pagamento único (PIX ou cartão) que vale por 30 dias ou por 1 ano. Quando acabar, você escolhe se quer continuar.' },
  { q: 'Funciona no celular?', a: 'Sim. O Aprova Tico funciona direto no navegador, no celular e no computador, e seu progresso fica salvo na sua conta.' },
];

export function Duvidas() {
  return (
    <LegalShell title="Dúvidas frequentes">
      <div className="lp-faq">
        {FAQ.map((item) => (
          <details key={item.q} className="lp-faq-item">
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </div>
      <h2>Receba dicas de estudo e as novidades do Tico</h2>
      <p className="muted">Conteúdo curto e prático no seu e-mail. Nada de spam.</p>
      <LeadForm />
    </LegalShell>
  );
}
