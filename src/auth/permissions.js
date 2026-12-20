// Regra fundamental: apenas o Conferente de Produção lança e corrige produção/operações.
// O Administrador gerencia usuários/perfis e empresas (não lança produção nem operações).
// (Reforçado nas regras do Firestore — aqui é só a camada de interface.)
export const canWrite = (role) => role === 'conferente';
// Cadastro de empresas/distribuidores: Conferente + Supervisor de Logística + Supervisor Comercial
export const canManageCompanies = (role) => ['administrador', 'conferente', 'supervisor_logistica', 'supervisor_comercial'].includes(role);
// Limpeza de dados lançados (zona de perigo): somente Administrador
export const canPurge = (role) => role === 'administrador';
export const canManageUsers = (role) => role === 'administrador';

export const NAV = [
  { to: '/', label: 'Dashboard', icon: 'dashboard', roles: 'all' },
  { to: '/producao', label: 'Produção', icon: 'factory', roles: 'all' },
  { to: '/fila', label: 'Fila de veículos', icon: 'truck', roles: 'all' },
  { to: '/nova-operacao', label: 'Nova operação', icon: 'plus', roles: ['conferente'] },
  { to: '/historico', label: 'Histórico', icon: 'history', roles: 'all' },
  { to: '/empresas', label: 'Empresas e distribuidores', icon: 'building', roles: 'all' },
  { to: '/relatorios', label: 'Relatórios', icon: 'report', roles: 'all' },
  { to: '/auditoria', label: 'Auditoria', icon: 'shield', roles: 'all' },
  { to: '/usuarios', label: 'Usuários e permissões', icon: 'users', roles: ['administrador'] },
  { to: '/configuracoes', label: 'Configurações', icon: 'settings', roles: 'all' },
];

export const navFor = (role) => NAV.filter((n) => n.roles === 'all' || n.roles.includes(role));
