// Lembretes de estudo: cartão completo no Perfil (/perfil#lembretes) e
// convite no fim da primeira sessão do dia. O pedido de permissão do
// navegador só aparece depois que a pessoa toca no botão.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { HORARIOS, HORARIO_PADRAO, horario as dadosDoHorario, type HorarioId } from '../../shared/lembretes';
import {
  adiarConvite, buscarLembretes, conviteAdiado, desligarLembretes, endpointDesteAparelho, ligarLembretes, mudarHorario, permissaoNegada, suportaLembretes,
} from '../lib/lembretes';
import { usePwa } from '../lib/pwa';
import { Icon } from './Icon';

type Situacao =
  | 'carregando'
  | 'escondido' // servidor sem os lembretes ligados, ou não respondeu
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
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    Promise.all([buscarLembretes(), endpointDesteAparelho()]).then(([s, meu]) => {
      if (!vivo) return;
      if (s.horario) setHorario(s.horario);
      setChave(s.chave);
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
    situacao, horario, ocupado, erro,
    ligar: () => fazer(async () => {
      const r = await ligarLembretes(chave!, horario);
      if (r === 'negado') setSituacao('bloqueado');
      else if (r !== 'adiado') setSituacao('ligado');
    }),
    desligar: () => fazer(async () => { await desligarLembretes(); setSituacao('desligado'); }),
    escolher: (h: HorarioId) => {
      if (situacao !== 'ligado') return setHorario(h);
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
  const { hash } = useLocation();
  const ref = useRef<HTMLElement>(null);
  const visivel = l.situacao !== 'carregando' && l.situacao !== 'escondido';

  useEffect(() => {
    if (visivel && hash === '#lembretes') ref.current?.scrollIntoView?.({ block: 'start' });
  }, [visivel, hash]);

  if (!visivel) return null;
  const { quando } = dadosDoHorario(l.horario);
  return (
    <section ref={ref} id="lembretes" className="card settings-card lembretes-card" aria-labelledby="lembretes-title">
      <h2 id="lembretes-title" className="section-title">Lembrete de estudo</h2>
      {l.situacao === 'instalar' ? (
        <p className="muted settings-note">No iPhone, o lembrete só chega com o app na Tela de Início. Siga os passos em <a href="#instalar">Instalar o app</a>, abra por lá e volte aqui.</p>
      ) : l.situacao === 'sem-suporte' ? (
        <p className="muted settings-note">Este navegador não recebe lembretes. Abra o site no <strong>Chrome</strong> ou no <strong>Edge</strong>. No iPhone, instale o app pelo Safari.</p>
      ) : l.situacao === 'bloqueado' ? (
        <p className="muted settings-note">As notificações do Aprova Tico estão bloqueadas neste aparelho. Libere nas configurações do navegador (ou do app) e volte aqui.</p>
      ) : (
        <>
          <p className="muted settings-note" role="status">
            {l.situacao === 'ligado'
              ? `Ligado neste aparelho. O Tico te chama ${quando}, só nos dias em que você ainda não estudou.`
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
          {l.situacao === 'ligado' ? (
            <button type="button" className="btn btn-secondary" disabled={l.ocupado} onClick={() => void l.desligar()}>Desligar neste aparelho</button>
          ) : (
            <button type="button" className="btn btn-primary" disabled={l.ocupado} onClick={() => void l.ligar()}>
              <Icon name="bell" size={20} /> {l.ocupado ? 'Ligando…' : 'Ligar o lembrete'}
            </button>
          )}
        </>
      )}
      {l.erro && <p className="alert alert-error" role="alert">{l.erro}</p>}
    </section>
  );
}

export function ConviteLembrete() {
  const l = useLembretes();
  const [fechado, setFechado] = useState(conviteAdiado);
  const [ligouAgora, setLigouAgora] = useState(false);
  const { quando } = dadosDoHorario(l.horario);

  if (ligouAgora && l.situacao === 'ligado') {
    return <p className="convite-lembrete is-ligado" role="status"><Icon name="bell" size={22} /> Combinado! Te chamo {quando}, só se você ainda não tiver estudado.</p>;
  }
  if (ligouAgora && l.situacao === 'bloqueado') {
    return <p className="convite-lembrete" role="status">Sem problema, não vou te chamar. Se mudar de ideia, dá pra ligar no Perfil.</p>;
  }
  if (fechado || (l.situacao !== 'desligado' && l.situacao !== 'instalar')) return null;
  return (
    <section className="convite-lembrete" aria-label="Lembrete de estudo">
      <Icon name="bell" size={26} />
      <div>
        <strong>Quer que eu te chame amanhã?</strong>
        <span>{l.situacao === 'instalar' ? 'No iPhone, é preciso instalar o app antes. Leva um minuto.' : `Um aviso ${quando}, só se você ainda não tiver estudado.`}</span>
        {l.erro && <span className="convite-erro" role="alert">{l.erro}</span>}
        <div className="convite-acoes">
          {l.situacao === 'instalar'
            ? <Link to="/perfil#lembretes" className="btn btn-secondary btn-sm">Ver como</Link>
            : <button type="button" className="btn btn-secondary btn-sm" disabled={l.ocupado} onClick={() => { setLigouAgora(true); void l.ligar(); }}>{l.ocupado ? 'Ligando…' : 'Quero o lembrete'}</button>}
          <button type="button" className="convite-nao" onClick={() => { adiarConvite(); setFechado(true); }}>Agora não</button>
        </div>
      </div>
    </section>
  );
}
