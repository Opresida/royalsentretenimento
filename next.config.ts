import type { NextConfig } from 'next';
import { SLUGS_TICKETS } from './src/data/tickets';

const nextConfig: NextConfig = {
  // PGlite (banco local de desenvolvimento do Financeiro) carrega WASM do disco; não pode ser empacotado.
  serverExternalPackages: ['@electric-sql/pglite'],
  // testes no navegador automatizado (Playwright) abrem o dev em 127.0.0.2: localhost tem zoom salvo no perfil (só dev)
  allowedDevOrigins: ['127.0.0.2'],
  // Financeiro: o comprovante (foto já reduzida no celular ou PDF até 4 MB) vai junto do formulário do lançamento.
  experimental: { serverActions: { bodySizeLimit: '5mb' } },
  async redirects() {
    return [
      // O Financeiro mudou para /painel/financeiro (Programa de promoters, fase 1). Links antigos continuam valendo,
      // inclusive os convites de primeiro acesso já enviados (/financeiro/convite/<token>).
      { source: '/financeiro/entrar', destination: '/painel/entrar', permanent: false },
      { source: '/financeiro/convite/:token', destination: '/painel/convite/:token', permanent: false },
      { source: '/financeiro', destination: '/painel/financeiro', permanent: false },
      { source: '/financeiro/:caminho*', destination: '/painel/financeiro/:caminho*', permanent: false },
      // Royals Tickets: /<evento> leva ao checkout limpo /<evento>/checkout. Os eventos cadastrados no /painel/eventos
      // (banco) são redirecionados por src/app/[evento]/page.tsx; estes são os do catálogo antigo no código.
      ...SLUGS_TICKETS.map((e) => ({ source: `/${e}`, destination: `/${e}/checkout`, permanent: false })),
    ];
  },
  // fontes e logo das imagens de compartilhamento (OG) do Financeiro, lidas do disco
  outputFileTracingIncludes: { '/socio/**': ['./assets/**'], '/painel/**': ['./assets/**'] },
};

export default nextConfig;
