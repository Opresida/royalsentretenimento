import { redirect } from 'next/navigation';
import { exigirAdmin } from '@/lib/financeiro/auth';

// /painel/promoters: por enquanto leva à gestão (admin). O painel do próprio promoter é de uma fase seguinte.
export default async function Promoters() {
  await exigirAdmin();
  redirect('/painel/promoters/gestao');
}
