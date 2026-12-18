import { useEffect, useState } from 'react';
import { listProfiles } from '../services/users.js';

let cache = null;
export function useProfileNames() {
  const [map, setMap] = useState(cache || {});
  useEffect(() => {
    let alive = true;
    if (cache) return undefined;
    listProfiles().then((rows) => {
      cache = Object.fromEntries(rows.map((r) => [r.id, r.full_name || r.email]));
      if (alive) setMap(cache);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);
  return map;
}
export const resetProfileNamesCache = () => { cache = null; };
