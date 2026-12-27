// Seção da página inicial com o quarto completo. O código e as imagens só são
// baixados quando a seção está chegando na tela.
import { Suspense, lazy, useEffect, useRef, useState } from 'react';

const QuartoCompleto = lazy(() => import('../../casa/QuartoCompleto').then((m) => ({ default: m.QuartoCompleto })));

export function CasaNaLanding() {
  const secao = useRef<HTMLElement>(null);
  const [perto, setPerto] = useState(false);
  useEffect(() => {
    if (!secao.current || typeof IntersectionObserver !== 'function') return;
    const olho = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { setPerto(true); olho.disconnect(); } }, { rootMargin: '300px' });
    olho.observe(secao.current);
    return () => olho.disconnect();
  }, []);
  return (
    <section className="lp-section lp-casa" id="casa" aria-labelledby="casa-title" ref={secao}>
      <div className="lp-casa-texto">
        <p className="eyebrow">A casa do Tico</p>
        <h2 id="casa-title" className="lp-h2">Você estuda e o quarto do Tico vai ficando pronto.</h2>
        <p className="muted">São 39 conquistas e 45 itens. Fechou uma semana seguida? Chega o quadro da montanha. Acertou o que tinha errado? Chega o mural. Você escolhe onde cada coisa fica, troca o piso e pinta a parede.</p>
        <p className="muted">Pode tocar no Tico, nos móveis e no chão.</p>
      </div>
      <div className="lp-casa-palco">{perto && <Suspense fallback={null}><QuartoCompleto /></Suspense>}</div>
    </section>
  );
}
