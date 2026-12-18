import { authState } from './state.js';
export const getAuth = () => authState;
const notify = () => authState.listeners.forEach((l) => l(authState.current));
export function onAuthStateChanged(_a, cb) {
  authState.listeners.push(cb);
  setTimeout(() => cb(authState.current), 0);
  return () => { authState.listeners = authState.listeners.filter((x) => x !== cb); };
}
export async function signInWithEmailAndPassword(_a, email, password) {
  const u = authState.users[email];
  if (!u || u.password !== password) { const e = new Error('x'); e.code = 'auth/invalid-credential'; throw e; }
  authState.current = { uid: u.uid, email, displayName: null };
  authState.currentUser = authState.current;
  notify();
}
export async function signOut() { authState.current = null; authState.currentUser = null; notify(); }
export async function updatePassword(user, pw) { authState.users[user.email].password = pw; }
