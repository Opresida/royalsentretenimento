'use client';
// Abas do painel do promoter: barra fixa embaixo no celular, linha de abas no computador. Recrutador tem a aba Equipe.
// Fase 4: aba Bônus (mural dos desafios) para todos.
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function NavPromoter({ recrutador }: { recrutador: boolean }) {
  const c = usePathname();
  const abas: [string, string][] = [['/painel/promoters', 'Início'], ['/painel/promoters/vendas', 'Vendas']];
  if (recrutador) abas.push(['/painel/promoters/equipe', 'Equipe']);
  abas.push(['/painel/promoters/convidados', 'Convidados'], ['/painel/promoters/bonus', 'Bônus']);
  return (
    <nav className={`prm-nav${abas.length > 4 ? ' prm-nav--5' : ''}`} aria-label="Painel do promoter" style={{ gridTemplateColumns: `repeat(${abas.length}, 1fr)` }}>
      {abas.map(([href, rot]) => (
        <Link key={href} href={href} aria-current={(href === '/painel/promoters' ? c === href : c.startsWith(href)) ? 'page' : undefined}>{rot}</Link>
      ))}
    </nav>
  );
}
