import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../../lib/api';
import {
  buscarDesafio, concluirDia, conferirResposta, lerProgresso, salvarProgresso,
  type Desafio, type ProgressoDesafio, type RespostaGuardada,
} from '../../lib/desafio';
import { track } from '../../lib/marketing';
import { play } from '../../lib/sound';

const PULO_MS = 870; // um pouco mais que a animação `salta` (inicial.css)

export interface Subida {
  situacao: 'carregando' | 'falhou' | 'pronto';
  desafio: Desafio | null;
  progresso: ProgressoDesafio | null;
  /** Respostas já dadas, na ordem das questões: é o degrau em que o Tico está. */
  respostas: RespostaGuardada[];
  /** Questão na tela; igual ao total quando já está no resultado. */
  atual: number;
  /** Alternativa que está sendo conferida agora. */
  enviando: number | null;
  erro: string | null;
  pulando: boolean;
  responder: (alternativa: number) => Promise<void>;
  proxima: () => void;
}

// Desafio do Tico (4 questões do dia, sem cadastro) contado como uma subida:
// cada resposta, certa ou errada, leva o Tico um livro acima. Quem corrige é
// sempre o servidor; aqui fica só o andamento, guardado no aparelho.
export function useSubida(): Subida {
  const [desafio, setDesafio] = useState<Desafio | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [progresso, setProgresso] = useState<ProgressoDesafio | null>(null);
  const [atual, setAtual] = useState(0);
  const [enviando, setEnviando] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pulando, setPulando] = useState(false);
  const relogio = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    let ativo = true;
    buscarDesafio()
      .then((d) => {
        if (!ativo) return;
        const p = lerProgresso(d.dia);
        setDesafio(d);
        setProgresso(p);
        // Volta na primeira que falta; se já respondeu todas, mostra o resultado.
        const falta = d.questoes.findIndex((q) => !p.respostas[q.id]);
        setAtual(falta === -1 ? d.questoes.length : falta);
      })
      .catch(() => ativo && setFalhou(true));
    return () => { ativo = false; clearTimeout(relogio.current); };
  }, []);

  const responder = useCallback(async (alternativa: number) => {
    const questao = desafio?.questoes[atual];
    if (!desafio || !progresso || !questao || progresso.respostas[questao.id] || enviando !== null) return;
    setEnviando(alternativa);
    setErro(null);
    try {
      const c = await conferirResposta(questao.id, alternativa);
      let p: ProgressoDesafio = { ...progresso, respostas: { ...progresso.respostas, [questao.id]: { ...c, escolha: alternativa } } };
      const terminou = desafio.questoes.every((q) => p.respostas[q.id]);
      if (terminou) p = concluirDia(p);
      setProgresso(p);
      salvarProgresso(p);
      setPulando(true);
      clearTimeout(relogio.current);
      relogio.current = setTimeout(() => setPulando(false), PULO_MS);
      play(c.acertou ? 'acerto' : 'erro');
      track('at_daily_challenge_answered', {
        challenge: desafio.numero, question: atual + 1, discipline: questao.disciplina, correct: c.acertou,
      }, { proprio: true });
      if (terminou) {
        const score = desafio.questoes.filter((q) => p.respostas[q.id]!.acertou).length;
        track('at_daily_challenge_completed', { challenge: desafio.numero, score, streak: p.sequencia }, { proprio: true });
      }
    } catch (err) {
      setErro(err instanceof ApiError ? err.message : 'Não foi possível conferir agora. Tente de novo.');
    } finally {
      setEnviando(null);
    }
  }, [desafio, progresso, atual, enviando]);

  const proxima = useCallback(() => {
    if (!desafio || atual >= desafio.questoes.length) return;
    setErro(null);
    setAtual(atual + 1);
    if (atual + 1 === desafio.questoes.length) play('fim');
  }, [desafio, atual]);

  return {
    situacao: falhou ? 'falhou' : desafio && progresso ? 'pronto' : 'carregando',
    desafio, progresso, atual, enviando, erro, pulando, responder, proxima,
    respostas: desafio && progresso ? desafio.questoes.flatMap((q) => progresso.respostas[q.id] ?? []) : [],
  };
}
