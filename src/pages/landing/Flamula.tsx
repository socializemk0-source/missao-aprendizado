// O pano da bandeira: quatro quadros que se revezam quando venta (inicial.css).
export function Flamula({ ventando, preguicosa = false }: { ventando: boolean; preguicosa?: boolean }) {
  return (
    <div className={`ini-flamula ${ventando ? 'is-ventando' : ''}`} aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <img key={i} src={`/landing/flamula${i}.webp`} alt="" {...(preguicosa ? { loading: 'lazy' as const } : { fetchPriority: i ? 'low' as const : 'auto' as const })} />
      ))}
    </div>
  );
}
