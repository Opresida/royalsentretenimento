// Fotos das EDIÇÕES de um evento recorrente, para o "Relembre momentos" com download (07/12/2026, pedido do Humberto:
// "subir as fotos das pessoas organizadas por edição, para que elas possam baixar; assim que baixarem, aparece uma
// mensagem convidando para o próximo domingo"). Cada edição: scripts/fotos-edicao.mjs → src/data/fotos/<slug>-edicao-NN.json.
import varandinha01 from './fotos/varandinha-edicao-01.json';

export type FotoEdicao = { id: string; w: number; h: number; p: string; g: string; original: string; moldura?: string };
export type EdicaoFotos = {
  numero: number;
  titulo: string;
  data: string;            // AAAA-MM-DD
  local?: string;
  atracoes?: string[];
  fotografo?: { nome: string; instagram?: string };
  fotos: FotoEdicao[];
};

/** por slug do evento (a página da série no Relembre momentos), da edição mais nova para a mais antiga */
export const FOTOS_EDICOES: Record<string, EdicaoFotos[]> = {
  varandinha: [
    {
      numero: 1, titulo: '1ª edição', data: '2026-12-06', local: 'Nexus Lounge',
      atracoes: ['Jyou Guerra', 'Ricardo Mendes', 'DJ Deshawn', 'DJ Meireles'],
      fotografo: { nome: '@levifilmando', instagram: 'levifilmando' },
      fotos: varandinha01,
    },
  ],
};
