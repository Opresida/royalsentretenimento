'use client';
// Envio dos formulários do /painel sem o "reset" automático do React 19: com <form action={…}> o React limpa os campos
// depois de cada envio, e um erro de validação apagava tudo o que a pessoa digitou. Aqui o envio vai por onSubmit
// (dentro de uma transição, para o useActionState continuar marcando "Salvando…"); limpar depois de criar fica com a
// página (key do formulário).
import { startTransition, type FormEvent } from 'react';

export const enviarSemLimpar = (acao: (f: FormData) => void) => (ev: FormEvent<HTMLFormElement>) => {
  ev.preventDefault();
  const f = new FormData(ev.currentTarget);
  startTransition(() => acao(f));
};
