// Converte erros do Firebase em mensagens claras em português.
export function friendlyError(err) {
  if (!err) return 'Erro desconhecido.';
  const code = String(err.code || '');
  const msg = String(err.message || err);

  if (err.isFriendly) return msg;
  if (/network-request-failed|unavailable|Failed to fetch|offline/i.test(code + msg)) return 'Sem conexão com o servidor. Verifique a internet e tente novamente.';
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(code)) return 'E-mail ou senha incorretos.';
  if (code === 'auth/user-disabled') return 'Este usuário foi desativado no Firebase.';
  if (code === 'auth/too-many-requests') return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.';
  if (code === 'auth/weak-password') return 'Senha fraca: use pelo menos 6 caracteres.';
  if (code === 'auth/requires-recent-login') return 'Por segurança, saia e entre novamente antes de trocar a senha.';
  if (code === 'auth/unauthorized-domain') return 'Domínio não autorizado no Firebase (Authentication → Configurações → Domínios autorizados).';
  if (code === 'permission-denied' || code === 'firestore/permission-denied') return 'Você não tem permissão para realizar esta ação (ou ela viola as regras do sistema).';
  if (code === 'unauthenticated') return 'Sua sessão expirou. Entre novamente.';
  if (code === 'aborted' || code === 'failed-precondition') return 'O registro foi alterado por outro usuário. Atualize a tela e tente novamente.';
  if (code === 'resource-exhausted') return 'Limite de uso do plano gratuito do Firebase atingido por hoje. Tente novamente amanhã.';
  return msg;
}

export class AppError extends Error {}
