import type { Metadata } from 'next';
import '@/app/painel/_financeiro/financeiro.css';

export const metadata: Metadata = { title: 'Senha criada · Royals Club', robots: { index: false, follow: false } };

// Depois do convite: confirmação para o promoter (liberada no src/proxy.ts). O painel dele é de uma fase seguinte.
export default function SenhaCriada() {
  return (
    <div className="fin">
      <main className="fin-entrar">
        <div className="fin-entrar__caixa">
          <img src="/marca/royals-gold-transparent.svg" alt="Royals Entretenimento" />
          <div>
            <p className="fin-rot fin-rot--ouro">Royals Club</p>
            <h1 className="fin-titulo" style={{ fontSize: 28 }}>Senha criada</h1>
            <p className="fin-sub">Seu acesso está pronto. O painel do promoter abre em breve: a Royals avisa quando estiver no ar.</p>
          </div>
        </div>
      </main>
    </div>
  );
}
