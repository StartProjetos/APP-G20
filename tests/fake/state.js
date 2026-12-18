// Banco em memória usado SOMENTE nos testes de interface (não vai para o app real).
export const store = new Map();            // "colecao/id" -> dados
export const authState = { users: {}, current: null, listeners: [] };
export const log = [];                     // gravações realizadas (para conferência nos testes)
if (typeof window !== 'undefined') window.__fake = { store, authState, log };
