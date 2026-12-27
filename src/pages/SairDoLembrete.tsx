import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { sairPeloLink } from '../lib/lembretes';
import { AuthLayout } from './AuthLayout';

// Link "Desligar este lembrete" do e-mail. Funciona sem login. Desliga só com
// o toque no botão: programas de e-mail abrem os links sozinhos para conferir.
export function SairDoLembrete() {
  const { hash, pathname } = useLocation();
  const navigate = useNavigate();
  const [codigo] = useState(() => hash.slice(1));
  const [estado, setEstado] = useState<'pronto' | 'enviando' | 'feito' | 'falhou'>('pronto');

  // O código sai do endereço: não fica no histórico nem vai para ninguém.
  useEffect(() => {
    if (hash) void navigate(pathname, { replace: true });
  }, [hash, pathname, navigate]);

  if (!/^[0-9a-f-]{36}$/i.test(codigo)) {
    return (
      <AuthLayout title="Desligar o lembrete" pose="apontando">
        <p className="muted">Este link está incompleto. Abra de novo pelo e-mail ou desligue pelo seu Perfil.</p>
        <Link to="/perfil#lembretes" className="btn btn-primary btn-block">Desligar pelo Perfil</Link>
      </AuthLayout>
    );
  }

  if (estado === 'feito') {
    return (
      <AuthLayout title="Lembrete desligado" pose="joinha">
        <p className="muted">Você não recebe mais o lembrete de estudo por e-mail. Se mudar de ideia, dá para ligar de novo no Perfil.</p>
        <Link to="/hoje" className="btn btn-secondary btn-block">Abrir o Aprova Tico</Link>
      </AuthLayout>
    );
  }

  async function desligar() {
    setEstado('enviando');
    try {
      await sairPeloLink(codigo);
      setEstado('feito');
    } catch {
      setEstado('falhou');
    }
  }

  return (
    <AuthLayout title="Desligar o lembrete por e-mail?" pose="apontando">
      <p className="muted">O Tico para de te mandar o lembrete de estudo por e-mail. Sua conta e seu progresso continuam iguais.</p>
      {estado === 'falhou' && <p className="alert alert-error" role="alert">Não deu certo agora. Tente de novo em instantes.</p>}
      <button type="button" className="btn btn-primary btn-block" disabled={estado === 'enviando'} onClick={() => void desligar()}>
        {estado === 'enviando' ? 'Desligando…' : 'Desligar o lembrete'}
      </button>
    </AuthLayout>
  );
}
