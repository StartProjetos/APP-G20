import Modal from './Modal.jsx';

export default function ConfirmDialog({ title, children, confirmLabel = 'Confirmar', danger = false, busy = false, onConfirm, onCancel }) {
  return (
    <Modal
      title={title}
      onClose={onCancel}
      locked={busy}
      footer={(
        <>
          <button className="btn btn-ghost" onClick={onCancel} disabled={busy}>Cancelar</button>
          <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm} disabled={busy}>
            {busy ? 'Processando…' : confirmLabel}
          </button>
        </>
      )}
    >
      {children}
    </Modal>
  );
}
