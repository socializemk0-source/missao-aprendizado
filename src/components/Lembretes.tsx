// Lembretes de estudo: cartão completo no Perfil (/perfil#lembretes) e
// convite no fim da primeira sessão do dia. O pedido de permissão do
// navegador só aparece depois que a pessoa toca no botão. O e-mail é o plano B:
// só sai no dia em que a notificação não chega (server/lembretes.ts).

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { HORARIOS, HORARIO_PADRAO, horario as dadosDoHorario, type HorarioId } from '../../shared/lembretes';
import { useAuth } from '../auth/AuthProvider';
import {
  adiarConvite, buscarLembretes, conviteAdiado, desligarEmail, desligarLembretes, endpointDesteAparelho, ligarEmail, ligarLembretes, mudarHorario, permissaoNegada, suportaLembretes,
} from '../lib/lembretes';
import { usePwa } from '../lib/pwa';
import { Icon } from './Icon';

// Situação da notificação neste aparelho.
type Situacao =
  | 'carregando'
  | 'escondido' // servidor sem as chaves da notificação, ou não respondeu
  | 'instalar' // iPhone fora do app instalado
  | 'sem-suporte'
  | 'bloqueado' // a pessoa negou nas configurações do navegador
  | 'desligado'
  | 'ligado';

function useLembretes() {
  const { ios, installed } = usePwa();
  const [situacao, setSituacao] = useState<Situacao>('carregando');
  const [horario, setHorario] = useState<HorarioId>(HORARIO_PADRAO);
  const [chave, setChave] = useState<string | null>(null);
  const [email, setEmail] = useState({ disponivel: false, ligado: false });
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    Promise.all([buscarLembretes(), endpointDesteAparelho()]).then(([s, meu]) => {
      if (!vivo) return;
      if (s.horario) setHorario(s.horario);
      setChave(s.chave);
      setEmail({ disponivel: s.emailDisponivel, ligado: s.emailDisponivel && s.email });
      setSituacao(!s.disponivel ? 'escondido'
        : !suportaLembretes() ? (ios && !installed ? 'instalar' : 'sem-suporte')
          : permissaoNegada() ? 'bloqueado'
            : meu && s.endpoints.includes(meu) ? 'ligado' : 'desligado');
    }).catch(() => vivo && setSituacao('escondido'));
    return () => { vivo = false; };
  }, [ios, installed]);

  const fazer = useCallback(async (acao: () => Promise<void>) => {
    setOcupado(true);
    setErro(null);
    try {
      await acao();
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não deu certo agora. Tente de novo.');
    } finally {
      setOcupado(false);
    }
  }, []);

  return {
    situacao, horario, ocupado, erro, email,
    ligar: () => fazer(async () => {
      const r = await ligarLembretes(chave!, horario);
      if (r === 'negado') setSituacao('bloqueado');
      else if (r !== 'adiado') setSituacao('ligado');
    }),
    desligar: () => fazer(async () => { await desligarLembretes(); setSituacao('desligado'); }),
    porEmail: (ligar: boolean) => fazer(async () => {
      const r = await (ligar ? ligarEmail(horario) : desligarEmail());
      setEmail({ disponivel: true, ligado: r.email });
    }),
    escolher: (h: HorarioId) => {
      if (situacao !== 'ligado' && !email.ligado) return setHorario(h);
      const antes = horario;
      setHorario(h);
      void fazer(async () => {
        try { await mudarHorario(h); } catch (err) { setHorario(antes); throw err; }
      });
    },
  };
}

export function LembretesCard() {
  const l = useLembretes();
  const { me } = useAuth();
  const { hash } = useLocation();
  const ref = useRef<HTMLElement>(null);
  const visivel = l.situacao !== 'carregando' && (l.situacao !== 'escondido' || l.email.disponivel);

  useEffect(() => {
    if (visivel && hash === '#lembretes') ref.current?.scrollIntoView?.({ behavior: 'instant', block: 'start' });
  }, [visivel, hash]);

  if (!visivel) return null;
  const { quando } = dadosDoHorario(l.horario);
  const podeNotificar = l.situacao === 'ligado' || l.situacao === 'desligado';
  const onde = l.situacao === 'ligado' ? 'Ligado neste aparelho.' : l.email.ligado ? 'Ligado por e-mail.' : null;
  return (
    <section ref={ref} id="lembretes" className="card settings-card lembretes-card" aria-labelledby="lembretes-title">
      <h2 id="lembretes-title" className="section-title">Lembrete de estudo</h2>
      {(podeNotificar || l.email.disponivel) && (
        <>
          <p className="muted settings-note" role="status">
            {onde
              ? `${onde} O Tico te chama ${quando}, só nos dias em que você ainda não estudou.`
              : 'O Tico te chama uma vez por dia, só nos dias em que você ainda não estudou.'}
          </p>
          <fieldset className="chip-group" disabled={l.ocupado}>
            <legend>Horário</legend>
            {HORARIOS.map((h) => (
              <label key={h.id} className={`chip ${l.horario === h.id ? 'is-on' : ''}`}>
                <input type="radio" name="horario-lembrete" className="visually-hidden" checked={l.horario === h.id} onChange={() => l.escolher(h.id)} />
                {h.nome}
              </label>
            ))}
          </fieldset>
          <p className="field-hint settings-hint">Chega {quando}, no horário de Brasília.</p>
        </>
      )}
      {l.situacao === 'instalar' ? (
        <p className="muted lembretes-nota">No iPhone, a notificação só chega com o app na Tela de Início. Siga os passos em <a href="#instalar">Instalar o app</a>, abra por lá e volte aqui.</p>
      ) : l.situacao === 'sem-suporte' ? (
        <p className="muted lembretes-nota">Este navegador não recebe notificações. Abra o site no <strong>Chrome</strong> ou no <strong>Edge</strong>. No iPhone, instale o app pelo Safari.</p>
      ) : l.situacao === 'bloqueado' ? (
        <p className="muted lembretes-nota">As notificações do Aprova Tico estão bloqueadas neste aparelho. Libere nas configurações do navegador (ou do app) e volte aqui.</p>
      ) : l.situacao === 'ligado' ? (
        <button type="button" className="btn btn-secondary" disabled={l.ocupado} onClick={() => void l.desligar()}>Desligar neste aparelho</button>
      ) : l.situacao === 'desligado' && (
        <button type="button" className="btn btn-primary" disabled={l.ocupado} onClick={() => void l.ligar()}>
          <Icon name="bell" size={20} /> Ligar a notificação
        </button>
      )}
      {l.email.disponivel && (
        <label className="switch-row lembretes-email">
          <input type="checkbox" checked={l.email.ligado} disabled={l.ocupado} onChange={(e) => void l.porEmail(e.target.checked)} />
          <span>
            Lembrete por e-mail
            <span className="field-hint">
              {me?.user.email && <>Vai para {me.user.email}. </>}
              {l.situacao === 'escondido' ? 'Todo e-mail traz um link para desligar.' : 'Se a notificação chegar, o e-mail não sai.'}
            </span>
          </span>
        </label>
      )}
      {l.erro && <p className="alert alert-error" role="alert">{l.erro}</p>}
    </section>
  );
}

export function ConviteLembrete() {
  const l = useLembretes();
  const { me } = useAuth();
  const [fechado, setFechado] = useState(conviteAdiado);
  const [pediu, setPediu] = useState(false); // tocou em "Quero o lembrete" agora
  const { quando } = dadosDoHorario(l.horario);

  if (pediu && l.email.ligado) {
    return <p className="convite-lembrete is-ligado" role="status"><Icon name="bell" size={22} /> Combinado! Te mando um e-mail {quando}, só se você ainda não tiver estudado.</p>;
  }
  if (pediu && l.situacao === 'ligado') {
    return <p className="convite-lembrete is-ligado" role="status"><Icon name="bell" size={22} /> Combinado! Te chamo {quando}, só se você ainda não tiver estudado.</p>;
  }
  if (fechado || l.email.ligado || l.situacao === 'carregando' || l.situacao === 'ligado') return null;

  const negouAgora = pediu && l.situacao === 'bloqueado';
  // Sem notificação possível aqui, o convite é pelo e-mail.
  const modo = l.situacao === 'desligado' ? 'push' : l.email.disponivel ? 'email' : l.situacao === 'instalar' ? 'instalar' : null;
  if (negouAgora && modo !== 'email') {
    return <p className="convite-lembrete" role="status">Sem problema, não vou te chamar. Se mudar de ideia, dá pra ligar no Perfil.</p>;
  }
  if (!modo) return null;
  const texto = {
    push: `Um aviso ${quando}, só se você ainda não tiver estudado.`,
    email: `Um e-mail ${quando}${me?.user.email ? ` para ${me.user.email}` : ''}, só se você ainda não tiver estudado.`,
    instalar: 'No iPhone, é preciso instalar o app antes. Leva um minuto.',
  }[modo];
  return (
    <section className="convite-lembrete" aria-label="Lembrete de estudo">
      <Icon name="bell" size={26} />
      <div>
        <strong>{negouAgora ? 'Sem notificação, então. Prefere por e-mail?' : 'Quer que eu te chame amanhã?'}</strong>
        <span>{texto}</span>
        {l.erro && <span className="convite-erro" role="alert">{l.erro}</span>}
        <div className="convite-acoes">
          {modo === 'instalar'
            ? <Link to="/perfil#lembretes" className="btn btn-secondary btn-sm">Ver como</Link>
            : (
              <button type="button" className="btn btn-secondary btn-sm" disabled={l.ocupado} onClick={() => { setPediu(true); void (modo === 'email' ? l.porEmail(true) : l.ligar()); }}>
                {l.ocupado ? 'Ligando…' : modo === 'email' ? 'Por e-mail' : 'Quero o lembrete'}
              </button>
            )}
          <button type="button" className="convite-nao" onClick={() => { adiarConvite(); setFechado(true); }}>Agora não</button>
        </div>
      </div>
    </section>
  );
}
