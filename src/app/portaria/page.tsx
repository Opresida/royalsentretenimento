import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { Leitor } from '@/components/portaria/Leitor';
import { COOKIE_PORTARIA, lerSessaoPortaria, portariaConfigurada } from '@/lib/tickets/portaria';
import { entrarPortaria, sairPortaria } from './acoes';
import '@/components/portaria/portaria.css';

// Portaria da Royals Tickets: o celular lê o QR do ingresso (ou o código digitado) e libera a entrada.
// Senha única da equipe (PORTARIA_SENHA). Fora do Google e do sitemap.
export const metadata: Metadata = { title: 'Portaria · Royals Tickets', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function Portaria({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  const sessao = lerSessaoPortaria((await cookies()).get(COOKIE_PORTARIA)?.value);
  if (sessao) return <Leitor dispositivo={sessao.dispositivo} sair={sairPortaria} />;
  return (
    <main className="pt pt-login">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/marca/tickets/royals-tickets-gold.svg" alt="Royals Tickets" width={170} height={61} />
      <h1>Portaria</h1>
      {portariaConfigurada() ? (
        <form action={entrarPortaria} className="pt-form">
          <label>Senha da portaria<input name="senha" type="password" required autoComplete="current-password" autoCapitalize="none" /></label>
          <label>Seu nome ou portão<input name="dispositivo" required maxLength={40} placeholder="Ex.: Portão 1 · Ana" autoComplete="off" /></label>
          {erro === 'senha' ? <p className="pt-erro">Senha incorreta.</p> : erro === 'limite' ? <p className="pt-erro">Muitas tentativas. Espere 10 minutos.</p> : null}
          <button className="pt-botao pt-botao--ouro">Abrir o leitor</button>
        </form>
      ) : <p className="pt-erro">A portaria ainda não tem senha (PORTARIA_SENHA).</p>}
    </main>
  );
}
