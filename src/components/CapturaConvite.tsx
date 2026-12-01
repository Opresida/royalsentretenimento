'use client';
// Programa de promoters: o link exclusivo é qualquer página do site com ?p=CODIGO (ex.: /varandinha?p=BIA27).
// Ao abrir, o código vai para o servidor, que confere e grava o cookie de 7 dias (vale o último link válido).
// Não muda nada na página; sem ?p=, não faz nada.
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { gravarConvite } from '@/app/acoes-convite';

export function CapturaConvite() {
  const caminho = usePathname();
  useEffect(() => {
    if (caminho.startsWith('/painel') || caminho.startsWith('/portaria')) return;
    const p = new URLSearchParams(window.location.search).get('p');
    if (p && /^[A-Za-z0-9]{3,20}$/.test(p)) gravarConvite(p).catch(() => {});
  }, [caminho]);
  return null;
}
