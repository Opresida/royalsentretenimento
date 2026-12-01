import type { Metadata } from 'next';

// O Financeiro mora em /painel/financeiro (antes /financeiro, que redireciona). A casca e o menu são do /painel.
export const metadata: Metadata = {
  title: { default: 'Financeiro', template: '%s · Financeiro Royals' },
  robots: { index: false, follow: false },
};

export default function LayoutFinanceiro({ children }: { children: React.ReactNode }) {
  return children;
}
