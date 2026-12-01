import type { Metadata } from 'next';
import Link from 'next/link';
import '@/app/painel/_financeiro/financeiro.css';

export const metadata: Metadata = { title: 'Senha criada · Royals Club', robots: { index: false, follow: false } };

// Depois do convite (liberada no src/proxy.ts). Desde a fase 2, quem está ativo entra direto no painel; esta página fica
// para quem foi pausado entre o convite e a senha.
export default function SenhaCriada() {
  return (
    <div className="fin">
      <main className="fin-entrar">
        <div className="fin-entrar__caixa">
          {/* SVG do logo: o next/image não ganha nada aqui */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/royals-gold-transparent.svg" alt="Royals Entretenimento" />
          <div>
            <p className="fin-rot fin-rot--ouro">Royals Club</p>
            <h1 className="fin-titulo" style={{ fontSize: 28 }}>Senha criada</h1>
            <p className="fin-sub">Seu acesso está pronto. Entre com o seu celular (ou e-mail) e a senha.</p>
          </div>
          <Link className="botao botao--lg" href="/painel/promoters/entrar">Entrar no painel</Link>
        </div>
      </main>
    </div>
  );
}
