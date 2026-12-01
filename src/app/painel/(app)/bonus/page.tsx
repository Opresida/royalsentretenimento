import { exigirAdmin } from '@/lib/financeiro/auth';

export const metadata = { title: 'Bônus' };

// /painel/bonus: o programa de bônus (desafios e mural) é de uma fase seguinte do programa de promoters.
export default async function Bonus() {
  await exigirAdmin(); // a página confere sozinha: o layout roda em paralelo e não protege o conteúdo
  return (
    <>
      <div className="fin-cab"><div><p className="fin-rot fin-rot--ouro">Programa de promoters</p><h1 className="fin-titulo">Bônus</h1></div></div>
      <div className="fin-bloco fin-vazio"><b>Em breve</b>Desafios por evento (equipe que mais vende, influencer top 1), com placar no mural de todos os promoters.</div>
    </>
  );
}
