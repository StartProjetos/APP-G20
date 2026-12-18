// Usuário logado (preenchido pelo AuthContext) — usado nos registros de auditoria.
let actor = null;
export const setActor = (a) => { actor = a; };
export const getActor = () => {
  if (!actor?.uid) throw new Error('Sessão expirada. Entre novamente.');
  return actor;
};
