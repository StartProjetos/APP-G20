import Icon from './Icon.jsx';

export default function ReadOnlyNotice() {
  return (
    <div className="notice notice-info">
      <Icon name="eye" />
      <span>Seu perfil não permite lançar nem corrigir. Lançamentos e correções são realizados pelo Conferente de Produção.</span>
    </div>
  );
}
