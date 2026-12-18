import Icon from './Icon.jsx';

export default function ReadOnlyNotice() {
  return (
    <div className="notice notice-info">
      <Icon name="eye" />
      <span>Seu perfil é somente de consulta. Lançamentos e correções são realizados pelo Conferente de Produção.</span>
    </div>
  );
}
