import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function LoginSuccess() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { loginWithToken } = useAuth();

  useEffect(() => {
    // O servidor manda o token depois do "#" (#token=...). O ?token= fica como reserva,
    // pra continuar funcionando se o cliente for publicado antes do servidor.
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const token = hash.get('token') || params.get('token');

    // Apaga o token da barra de endereço e do histórico do navegador
    window.history.replaceState(null, '', '/login/sucesso');

    async function run() {
      if (!token) {
        navigate('/login', { replace: true });
        return;
      }
      await loginWithToken(token);
      navigate('/', { replace: true });
    }

    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex-1 flex items-center justify-center text-gray-500">
      Entrando...
    </div>
  );
}
