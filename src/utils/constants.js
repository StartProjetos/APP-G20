export const APP_NAME = 'Gestão de Expedição';
export const APP_VERSION = '1.0.0';
export const TIMEZONE = 'America/Belem';

export const ROLES = {
  administrador: 'Administrador',
  conferente: 'Conferente de Produção',
  supervisor_logistica: 'Supervisor de Logística',
  supervisor_industrial: 'Supervisor Industrial',
  supervisor_comercial: 'Supervisor Comercial',
};

export const PRODUCTS = {
  G20: 'Garrafão G20 (20 L)',
  MINI5: 'Mini pote (5 L)',
};
export const PRODUCT_SHORT = { G20: 'G20', MINI5: 'Mini pote' };

export const SHIFTS = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' };

export const STATUS = {
  aguardando: { label: 'Aguardando atendimento', tone: 'yellow', order: 1 },
  na_fila: { label: 'Na fila', tone: 'blue', order: 2 },
  em_carregamento: { label: 'Em carregamento', tone: 'indigo', order: 3 },
  carregamento_finalizado: { label: 'Carregamento finalizado', tone: 'teal', order: 4 },
  aguardando_liberacao: { label: 'Aguardando liberação', tone: 'orange', order: 5 },
  expedido: { label: 'Expedido', tone: 'green', order: 6 },
};

export const VEHICLE_TYPES = [
  'Caminhão baú',
  'Caminhão sider',
  'Grade baixa (com lona)',
];

export const AUDIT_TABLES = {
  operations: 'Operação',
  operation_items: 'Item da operação',
  production_records: 'Produção',
  stock_counts: 'Contagem de estoque',
  system: 'Sistema',
  companies: 'Empresa',
  profiles: 'Usuário',
};

export const AUDIT_ACTIONS = {
  INSERT: 'Criação',
  WORKFLOW: 'Etapa do fluxo',
  CORRECTION: 'Correção',
  UPDATE: 'Alteração',
  PURGE: 'Limpeza de dados',
};

export const FIELD_LABELS = {
  count_date: 'Data da contagem',
  g20: 'G20 em estoque',
  mini: 'Mini potes em estoque',
  op_date: 'Data da operação',
  company_id: 'Empresa',
  driver_name: 'Motorista',
  driver_document: 'CPF/Identificação',
  driver_phone: 'Telefone',
  truck_plate: 'Placa do caminhão',
  trailer_plate: 'Placa da carreta',
  vehicle_type: 'Tipo de veículo',
  notes: 'Observações',
  status: 'Status',
  arrived_at: 'Entrada na empresa',
  queued_at: 'Entrada na fila',
  loading_started_at: 'Início do carregamento',
  loading_finished_at: 'Fim do carregamento',
  checked_at: 'Conferência',
  released_at: 'Liberação/saída',
  planned_g20: 'G20 previsto', planned_mini: 'Mini previsto', loaded_g20: 'G20 carregado', loaded_mini: 'Mini carregado',
  shipped_g20: 'G20 expedido', shipped_mini: 'Mini expedido',
  qty_planned: 'Qtd. prevista',
  qty_loaded: 'Qtd. carregada',
  qty_shipped: 'Qtd. expedida',
  product: 'Produto',
  production_date: 'Data da produção',
  shift: 'Turno',
  quantity: 'Quantidade',
  legal_name: 'Razão social/nome',
  trade_name: 'Nome fantasia',
  cnpj: 'CNPJ',
  phone: 'Telefone',
  contact_person: 'Responsável',
  active: 'Ativo',
  role: 'Perfil',
  full_name: 'Nome',
  email: 'E-mail',
};

// Campos técnicos que não interessam na comparação de auditoria
export const AUDIT_IGNORED_FIELDS = [
  'id', 'created_at', 'updated_at', 'created_by', 'op_number', 'client_request_id',
  'arrived_by', 'queued_by', 'loading_started_by', 'loading_finished_by', 'checked_by', 'released_by', 'operation_id',
  'last_audit_id', 'company_name', 'company_cnpj', 'released_date', 'ref_date',
];

export const IDLE_LOGOUT_MINUTES = 60;
