const RULES: [RegExp, string][] = [
  [/invalid login credentials|invalid_credentials/i, 'E-mail ou senha incorretos.'],
  [/email not confirmed|email_not_confirmed/i, 'Confirme seu e-mail antes de entrar. Verifique a caixa de entrada.'],
  [/already registered|already been registered|user_already_exists/i, 'Este e-mail já está cadastrado.'],
  [/password should be at least|weak_password|password is too weak/i, 'Senha fraca: use pelo menos 6 caracteres.'],
  [/rate limit|too many requests|only request this after|over_.*_rate_limit/i, 'Muitas tentativas. Aguarde um pouco e tente de novo.'],
  [/invalid.*email|email.*invalid|unable to validate email/i, 'E-mail inválido.'],
  [/signups? not allowed|signup_disabled/i, 'Novos cadastros estão desativados.'],
  [/network|fetch|timeout|timed out/i, 'Sem conexão. Verifique a internet e tente de novo.'],
];

export function authMessage(error: unknown): string {
  const e = error as { message?: unknown; code?: unknown } | null;
  const text = `${typeof e?.code === 'string' ? e.code : ''} ${typeof e?.message === 'string' ? e.message : String(error)}`;
  return RULES.find(([re]) => re.test(text))?.[1] ?? 'Não foi possível concluir. Tente novamente.';
}
