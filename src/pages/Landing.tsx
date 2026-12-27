import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { BRAND, COMPANY, INSTAGRAM_URL } from '../app/nav';
import { FREE_FEATURES, PRO_FEATURES, PRO_OPTIONS } from '../app/plans';
import { Icon, type IconName } from '../components/Icon';
import { Tico } from '../components/Tico';
import { useAoAparecer } from '../lib/usar-visto';
import { DesafioDoDia } from './landing/DesafioDoDia';
import { LeadForm } from './landing/LeadForm';
import { CasaNaLanding } from './landing/CasaNaLanding';

const BANCAS = ['Cebraspe', 'FGV', 'FCC', 'Vunesp', 'Cesgranrio'];

const PAINS = [
  { pain: 'Não sei por onde começar', fix: 'A trilha mostra o próximo passo. Você abre o app e já sabe o que estudar hoje.' },
  { pain: 'Estudo, estudo e esqueço', fix: 'Fases curtas, questão logo depois da teoria e revisão dos seus erros na hora certa.' },
  { pain: 'Perco o ritmo em poucos dias', fix: 'Missões diárias, sequência de dias e ranking deixam o estudo com cara de jogo.' },
];

const STEPS = [
  { title: 'Crie sua conta grátis', text: 'Diga qual concurso você quer e em qual banca. Leva menos de um minuto.' },
  { title: 'Avance fase por fase', text: 'Cada fase tem poucas questões, com explicação logo depois de responder.' },
  { title: 'Revise e acompanhe', text: 'Seus erros voltam para revisão e você vê o quanto evoluiu em cada assunto.' },
];

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'compass', title: 'Trilha guiada', text: 'Capítulos e fases em ordem, do básico ao nível de prova.' },
  { icon: 'book', title: 'Questões no estilo das bancas', text: 'No padrão Cebraspe, FGV, FCC e outras, cada uma com a explicação da resposta.' },
  { icon: 'pen', title: 'Redação com IA', text: 'Nota por critério no padrão da sua banca e os trechos para melhorar.' },
  { icon: 'rotate', title: 'Revisão dos seus erros', text: 'O que você errou volta para revisão até virar acerto.' },
  { icon: 'target', title: 'Missões diárias', text: 'Metas pequenas todo dia e uma sequência de dias para manter o ritmo.' },
  { icon: 'trophy', title: 'Ranking e conquistas', text: 'Compare seu progresso e desbloqueie conquistas enquanto estuda.' },
];

const FAQ = [
  { q: 'É grátis mesmo?', a: 'Sim. O plano grátis não pede cartão e não expira. Ele inclui os 5 primeiros capítulos da trilha, a prática com questões de provas oficiais, a revisão dos erros e 1 simulado por dia. Na trilha são 5 vidas, que voltam sozinhas; praticar e revisar não gastam vidas.' },
  { q: 'De onde vêm as questões?', a: 'De dois lugares, e cada questão diz qual é o dela. Mais de 1.200 questões de provas oficiais, de 2021 a 2025, com banca, órgão e ano, conferidas com o gabarito publicado. E as questões da trilha, escritas pela nossa equipe no estilo das principais bancas. Todas têm explicação.' },
  { q: 'Serve para o meu concurso?', a: 'Começamos pelas disciplinas que mais caem em concursos: Português, Raciocínio Lógico, Informática, Direito Constitucional e Direito Administrativo. Novos conteúdos entram na trilha com frequência.' },
  { q: 'Como funciona a correção de redação?', a: 'Você escreve no app e a IA avalia pelos critérios da banca escolhida, com nota por critério e trechos para revisar. É uma nota estimada para treino, que não substitui a correção de um professor.' },
  { q: 'O PRO renova sozinho?', a: 'Não. O PRO é um pagamento único (PIX ou cartão) que vale por 30 dias ou por 1 ano. Quando acabar, você escolhe se quer continuar.' },
  { q: 'Funciona no celular?', a: 'Sim. O Aprova Tico funciona direto no navegador, no celular e no computador, e seu progresso fica salvo na sua conta.' },
];

export function Landing() {
  const { status } = useAuth();
  // Aviso deixado por outra tela (ex.: "Sua conta foi excluída").
  const { state, hash: ancora } = useLocation();
  const aviso = (state as { aviso?: string } | null)?.aviso;
  const signedIn = status === 'signedIn';
  const [cycle, setCycle] = useState<(typeof PRO_OPTIONS)[number]['id']>('monthly');
  const pro = PRO_OPTIONS.find((o) => o.id === cycle)!;
  const planosVisto = useAoAparecer('at_plans_section_viewed');

  // Link que já chega com #desafio (o do compartilhar): a página só existe depois
  // que o React monta, e aí o navegador já desistiu de procurar a âncora.
  useEffect(() => {
    const id = window.location.hash.slice(1) || ancora.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView({ behavior: 'instant', block: 'start' });
    // Só na chegada: os cliques dentro da página o navegador já resolve.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const primaryCta = signedIn
    ? <Link to="/jogar" className="btn btn-primary btn-lg">Continuar minha trilha</Link>
    : <Link to="/cadastro" className="btn btn-primary btn-lg">Começar grátis</Link>;

  return (
    <div className="landing">
      <header className="landing-header">
        <Link to="/" className="brand">
          <span className="brand-mark"><Icon name="compass" /></span>
          <span>{BRAND.first} {BRAND.second}<span className="brand-accent">.</span></span>
        </Link>
        <nav className="landing-nav" aria-label="Seções da página">
          <a href="#como-funciona">Como funciona</a>
          <a href="#recursos">Recursos</a>
          <a href="#planos">Planos</a>
          <a href="#duvidas">Dúvidas</a>
        </nav>
        <div className="landing-actions">
          {signedIn ? (
            <Link to="/hoje" className="btn btn-primary">Continuar estudando</Link>
          ) : (
            <>
              <Link to="/entrar" className="btn btn-secondary">Entrar</Link>
              <Link to="/cadastro" className="btn btn-primary">Criar conta</Link>
            </>
          )}
        </div>
      </header>

      <main>
        {aviso && <p className="alert alert-success landing-aviso" role="status">{aviso}</p>}
        {/* 1. Promessa + prova imediata */}
        <div className="lp-hero-band">
          <section className="lp-section lp-hero">
            <div className="lp-hero-text">
              <p className="eyebrow">Estudo para concursos em forma de aventura</p>
              <h1 className="landing-title">Sua aprovação, uma fase de cada vez.</h1>
              <p className="lp-lead">Mais de 1.200 questões de provas oficiais, explicação em cada resposta e uma trilha que mostra o próximo passo. Com o Tico do seu lado todos os dias.</p>
              <div className="landing-cta">
                {primaryCta}
                <a href="#desafio" className="btn btn-secondary btn-lg">Jogar o desafio de hoje</a>
              </div>
              <p className="lp-trust"><Icon name="star" size={16} /> Grátis para começar · sem cartão de crédito</p>
            </div>
            {/* No celular, um recorte quadrado e leve; no computador, a imagem inteira. */}
            <picture className="lp-hero-picture">
              <source media="(max-width: 640px)" srcSet="/landing/hero-mobile.webp" width={800} height={800} />
              <img src="/landing/hero.webp" alt="" className="lp-hero-img" width={1672} height={941} fetchPriority="high" />
            </picture>
          </section>
        </div>

        <section className="lp-bancas" aria-label="Bancas">
          <span>Questões no estilo de</span>
          <ul>{BANCAS.map((b) => <li key={b}>{b}</li>)}</ul>
        </section>

        {/* 2. Desafio do dia, sem cadastro */}
        <section className="lp-section lp-try" id="desafio" aria-labelledby="try-title">
          <div className="lp-try-text">
            <p className="eyebrow">Sem cadastro · novo todo dia</p>
            <h2 id="try-title" className="lp-h2">O desafio de hoje: 4 questões, 5 minutos.</h2>
            <p className="muted">Uma de Português, uma de Raciocínio Lógico, uma de Informática e uma de Direito. Responda, confira e entenda o porquê na hora. Amanhã tem outro.</p>
          </div>
          <DesafioDoDia />
        </section>

        {/* 3. Dores → solução */}
        <section className="lp-section" aria-labelledby="pains-title">
          <h2 id="pains-title" className="lp-h2 center">Estudar para concurso não precisa ser solitário e confuso</h2>
          <div className="lp-pains">
            {PAINS.map((p) => (
              <article key={p.pain} className="card lp-pain">
                <p className="lp-pain-quote">“{p.pain}”</p>
                <p>{p.fix}</p>
              </article>
            ))}
          </div>
        </section>

        {/* 4. Como funciona (sequência real) */}
        <section className="lp-section lp-steps-wrap" id="como-funciona" aria-labelledby="steps-title">
          <h2 id="steps-title" className="lp-h2 center">Como funciona</h2>
          <ol className="lp-steps">
            {STEPS.map((s, i) => (
              <li key={s.title} className="lp-step">
                <span className="lp-step-n" aria-hidden="true">{i + 1}</span>
                <h3>{s.title}</h3>
                <p className="muted">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* A casa do Tico: o quarto de verdade, carregado só quando aparece na tela. */}
        <CasaNaLanding />

        {/* 5. Recursos */}
        <section className="lp-section" id="recursos" aria-labelledby="features-title">
          <h2 id="features-title" className="lp-h2 center">Tudo o que você precisa num lugar só</h2>
          <div className="feature-grid">
            {FEATURES.map((f) => (
              <article key={f.title} className="card feature">
                <span className="feature-icon"><Icon name={f.icon} /></span>
                <h3>{f.title}</h3>
                <p className="muted">{f.text}</p>
              </article>
            ))}
          </div>
        </section>

        {/* 6. Planos */}
        <section ref={planosVisto} className="lp-section" id="planos" aria-labelledby="plans-title">
          <h2 id="plans-title" className="lp-h2 center">Comece grátis. Vire PRO quando quiser.</h2>
          <div className="lp-plans">
            <article className="card lp-plan">
              <h3>Grátis</h3>
              <p className="lp-price"><span className="lp-price-cur">R$</span>0</p>
              <p className="muted lp-plan-note">Para sempre, sem cartão.</p>
              <ul className="lp-checks">{FREE_FEATURES.map((f) => <li key={f}>{f}</li>)}</ul>
              <Link to={signedIn ? '/jogar' : '/cadastro'} className="btn btn-secondary btn-block">{signedIn ? 'Ir para a trilha' : 'Começar grátis'}</Link>
            </article>
            <article className="card lp-plan lp-plan-pro">
              <span className="lp-plan-badge">Recomendado</span>
              <h3>PRO</h3>
              <div className="lp-cycle" role="group" aria-label="Período do PRO">
                {PRO_OPTIONS.map((o) => (
                  <button key={o.id} type="button" aria-pressed={cycle === o.id} onClick={() => setCycle(o.id)}>{o.label}</button>
                ))}
              </div>
              <p className="lp-price"><span className="lp-price-cur">R$</span>{pro.price}<span className="lp-price-per"> {pro.period}</span></p>
              <p className="muted lp-plan-note">{pro.note}</p>
              <ul className="lp-checks">{PRO_FEATURES.map((f) => <li key={f}>{f}</li>)}</ul>
              <Link to={signedIn ? '/planos' : '/cadastro'} className="btn btn-primary btn-block">Quero o PRO</Link>
            </article>
          </div>
        </section>

        {/* 7. Captura */}
        <section className="lp-section lp-capture" aria-labelledby="capture-title">
          <div>
            <p className="eyebrow">Ainda não quer criar conta?</p>
            <h2 id="capture-title" className="lp-h2">Receba dicas de estudo e as novidades do Tico</h2>
            <p className="muted">Conteúdo curto e prático no seu e-mail. Nada de spam.</p>
          </div>
          <LeadForm />
        </section>

        {/* 8. Dúvidas */}
        <section className="lp-section" id="duvidas" aria-labelledby="faq-title">
          <h2 id="faq-title" className="lp-h2 center">Dúvidas frequentes</h2>
          <div className="lp-faq">
            {FAQ.map((item) => (
              <details key={item.q} className="lp-faq-item">
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* 9. Chamada final */}
        <section className="lp-section hero lp-final">
          <div className="hero-text">
            <h2 className="lp-h2">Sua próxima fase começa hoje.</h2>
            <p>Crie sua conta grátis e responda a primeira questão em menos de um minuto.</p>
            <div className="landing-cta">{primaryCta}</div>
          </div>
          <Tico pose="comemorando" loading="lazy" />
        </section>
      </main>

      <footer className="landing-footer">
        <span>© {new Date().getFullYear()} {BRAND.first} {BRAND.second} · CNPJ {COMPANY.cnpj}</span>
        <nav aria-label="Rodapé">
          <a href="#duvidas">Dúvidas</a>
          <Link to="/privacidade">Privacidade</Link>
          <Link to="/termos">Termos</Link>
          <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">Instagram</a>
          {!signedIn && <Link to="/entrar">Entrar</Link>}
        </nav>
      </footer>
    </div>
  );
}
