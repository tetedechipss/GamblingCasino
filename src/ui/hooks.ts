import { useEffect, useState } from 'preact/hooks';
import type { Store } from '../app/store.ts';

/** Relit la valeur d'un Store à chaque changement. */
export function useStore<T>(store: Store<T>): T {
  const [v, setV] = useState(store.get());
  useEffect(() => {
    setV(store.get());
    return store.subscribe(setV);
  }, [store]);
  return v;
}
