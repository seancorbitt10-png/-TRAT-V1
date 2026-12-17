import { useSyncExternalStore } from 'react';

/** True while the browser says it has a network connection. */
export const isOnline = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false);

const subscribe = (cb: () => void) => {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
};

export function useOnline() {
  return useSyncExternalStore(subscribe, isOnline, () => true);
}
