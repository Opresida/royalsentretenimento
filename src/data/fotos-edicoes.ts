// Fotos das EDIÇÕES de um evento recorrente, para o "Relembre momentos" com download (07/12/2026, pedido do Humberto:
// "subir as fotos das pessoas organizadas por edição, para que elas possam baixar; assim que baixarem, aparece uma
// mensagem convidando para o próximo domingo"). Cada edição: scripts/fotos-edicao.mjs → src/data/fotos/<slug>-edicao-NN.json.
import varandinha01 from './fotos/varandinha-edicao-01.json';
import varandinha02 from './fotos/varandinha-edicao-02.json';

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
      // 2ª edição (13/12/2026): 36 fotos do @levifilmando (álbum Lightroom "Varandinha 13.12"), moldura creme. Pedido do Humberto, Telegram 10643.
      numero: 2, titulo: '2ª edição', data: '2026-12-13', local: 'Nexus Lounge',
      atracoes: ['Andrew Aguiar', 'Jyou Guerra', 'Dekodes vs FIFA', 'DJ Jhon', 'Ítalo DJ', 'DJ Pen Drive'],
      fotografo: { nome: '@levifilmando', instagram: 'levifilmando' },
      fotos: varandinha02,
    },
    {
      numero: 1, titulo: '1ª edição', data: '2026-12-06', local: 'Nexus Lounge',
      atracoes: ['Jyou Guerra', 'Ricardo Mendes', 'DJ Deshawn', 'DJ Meireles'],
      fotografo: { nome: '@levifilmando', instagram: 'levifilmando' },
      fotos: varandinha01,
    },
  ],
};
