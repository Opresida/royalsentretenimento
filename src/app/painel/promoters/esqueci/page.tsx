import type { Metadata } from 'next';
import Link from 'next/link';
import { FormEsqueci } from '@/components/promoters/Formularios';
import '@/app/painel/_financeiro/financeiro.css';
import '@/app/painel/_promoter/promoter.css';

export const metadata: Metadata = { title: 'Esqueci a senha · Royals Club', robots: { index: false, follow: false } };

// Esqueci a senha: link de uso único (1 hora) no e-mail do cadastro. A resposta é sempre a mesma (não revela quem tem cadastro).
export default function EsqueciSenha() {
  return (
    <div className="fin prm">
      <main className="fin-entrar">
        <div className="fin-entrar__caixa">
          {/* SVG do logo: o next/image não ganha nada aqui */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/royals-gold-transparent.svg" alt="Royals Entretenimento" />
          <div>
            <p className="fin-rot fin-rot--ouro">Royals Club</p>
            <h1 className="fin-titulo" style={{ fontSize: 28 }}>Esqueci a senha</h1>
            <p className="fin-sub">Mandamos um link para o e-mail do seu cadastro. Ele vale por 1 hora e só uma vez.</p>
          </div>
          <FormEsqueci />
          <p className="prm-centro"><Link href="/painel/promoters/entrar">Voltar para o login</Link></p>
        </div>
      </main>
    </div>
  );
}
