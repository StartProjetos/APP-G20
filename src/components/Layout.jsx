import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { navFor } from '../auth/permissions.js';
import { APP_NAME, ROLES } from '../utils/constants.js';
import Icon from './Icon.jsx';

export default function Layout() {
  const { profile, role, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const location = useLocation();

  useEffect(() => { setOpen(false); }, [location.pathname]);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  return (
    <div className="shell">
      <header className="topbar">
        <button className="icon-btn" onClick={() => setOpen(true)} aria-label="Abrir menu"><Icon name="menu" size={22} /></button>
        <div className="topbar-title"><Icon name="drop" /> {APP_NAME}</div>
      </header>

      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="brand">
          <img src={`${import.meta.env.BASE_URL}logo-minalba.png`} alt="Minalba" width="46" height="46" style={{ borderRadius: 8 }} />
          <div>
            <div className="brand-name">Gestão de Expedição</div>
            <div className="brand-sub">Minalba • Filial Belém</div>
          </div>
          <button className="icon-btn sidebar-close" onClick={() => setOpen(false)} aria-label="Fechar menu"><Icon name="close" /></button>
        </div>

        <nav className="nav" aria-label="Menu principal">
          {navFor(role).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <Icon name={n.icon} size={19} />
              <span>{n.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="user-chip">
            <div className="avatar">{(profile?.full_name || '?').slice(0, 1).toUpperCase()}</div>
            <div className="user-meta">
              <strong>{profile?.full_name || profile?.email}</strong>
              <span>{ROLES[role]}</span>
            </div>
          </div>
          <button className="btn btn-sidebar" onClick={signOut}><Icon name="logout" /> Sair</button>
        </div>
      </aside>

      <main className="content">
        {!online && (
          <div className="notice notice-warn">
            <Icon name="offline" />
            <span>Sem conexão com a internet. Os lançamentos ficam indisponíveis até a conexão voltar.</span>
          </div>
        )}
        <Outlet />
      </main>
    </div>
  );
}
