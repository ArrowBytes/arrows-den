import { useRegisterSW } from 'virtual:pwa-register/react';

/** A new version waits for the player: it never reloads the page in the middle of a rack. */
export function Update() {
  const {
    needRefresh: [ready, setReady],
    updateServiceWorker,
  } = useRegisterSW();
  if (!ready) return null;
  return (
    <div
      role="status"
      className="surface pointer-events-auto absolute bottom-3 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 px-3 py-2"
    >
      A new version is ready.
      <button className="btn btn-brass" onClick={() => void updateServiceWorker(true)}>
        Reload
      </button>
      <button className="btn btn-quiet" onClick={() => setReady(false)}>
        Later
      </button>
    </div>
  );
}
