import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut as fbSignOut } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, isConfigured } from '../firebase.js';
import { friendlyError } from '../utils/errors.js';
import { IDLE_LOGOUT_MINUTES } from '../utils/constants.js';
import { setActor } from '../services/actor.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(isConfigured);
  const [profileError, setProfileError] = useState('');
  const idleTimer = useRef(null);

  // Carrega o perfil; no primeiro acesso cria o perfil INATIVO (as regras do Firestore garantem isso)
  const loadProfile = useCallback(async (u) => {
    if (!u) { setProfile(null); setActor(null); return; }
    try {
      const r = doc(db, 'profiles', u.uid);
      let snap = await getDoc(r);
      if (!snap.exists()) {
        await setDoc(r, {
          full_name: u.displayName || u.email.split('@')[0], email: u.email, role: 'supervisor_logistica', active: false,
          created_at: serverTimestamp(), updated_at: serverTimestamp(),
        });
        snap = await getDoc(r);
      }
      const p = { id: u.uid, ...snap.data() };
      setProfileError('');
      setProfile(p);
      setActor(p.active ? { uid: u.uid, name: p.full_name, email: u.email } : null);
    } catch (e) { setProfileError(friendlyError(e)); setProfile(null); setActor(null); }
  }, []);

  useEffect(() => {
    if (!isConfigured) return undefined;
    return onAuthStateChanged(auth, async (u) => {
      setUser(u ? { id: u.uid, email: u.email } : null);
      await loadProfile(u);
      setLoading(false);
    });
  }, [loadProfile]);

  const signIn = useCallback(async (email, password) => {
    try { await signInWithEmailAndPassword(auth, email.trim(), password); } catch (e) { throw new Error(friendlyError(e)); }
  }, []);

  const signOut = useCallback(async () => {
    await fbSignOut(auth);
    setProfile(null); setActor(null);
  }, []);

  // Logout automático por inatividade
  useEffect(() => {
    if (!user) return undefined;
    const reset = () => {
      clearTimeout(idleTimer.current);
      idleTimer.current = setTimeout(() => { signOut(); }, IDLE_LOGOUT_MINUTES * 60 * 1000);
    };
    const events = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => { clearTimeout(idleTimer.current); events.forEach((e) => window.removeEventListener(e, reset)); };
  }, [user, signOut]);

  const role = profile?.active ? profile.role : null;

  return (
    <AuthContext.Provider value={{
      session: user, user, profile, role, loading, profileError,
      signIn, signOut,
      refreshProfile: () => (auth?.currentUser ? loadProfile(auth.currentUser) : Promise.resolve()),
    }}>
      {children}
    </AuthContext.Provider>
  );
}
