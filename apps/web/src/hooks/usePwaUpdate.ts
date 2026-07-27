import { useRegisterSW } from "virtual:pwa-register/react";

interface PwaUpdateState {
  needRefresh: boolean;
  offlineReady: boolean;
  updateApp: () => Promise<void>;
  dismissUpdate: () => void;
}

/**
 * Delete every Cache Storage entry so the next navigation cannot serve a
 * stale Workbox precache from a previous deploy.
 */
async function clearServiceWorkerCaches(): Promise<void> {
  if (!("caches" in window)) return;
  const keys = await caches.keys();
  await Promise.all(keys.map((key) => caches.delete(key)));
}

/**
 * Activate a waiting service worker (if any), then resolve once the page
 * has a new controller — or after a short timeout so we never hang.
 */
async function activateWaitingWorker(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;

  const registration = await navigator.serviceWorker.getRegistration();
  const waiting = registration?.waiting;
  if (!waiting) return;

  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      navigator.serviceWorker.removeEventListener("controllerchange", onChange);
      resolve();
    };

    const onChange = () => {
      finish();
    };

    navigator.serviceWorker.addEventListener("controllerchange", onChange);
    waiting.postMessage({ type: "SKIP_WAITING" });
    window.setTimeout(finish, 2_000);
  });
}

/**
 * Hard navigation that bypasses bfcache and picks up a fresh index.html.
 * Query-string busting is avoided so React Router paths stay clean.
 */
function hardReload(): void {
  window.location.reload();
}

/**
 * Track service-worker updates and expose an explicit reload action for PWAs.
 *
 * `useRegisterSW` returns React state tuples — destructure them; do not
 * Boolean()-coerce the tuple itself (that is always true).
 */
export function usePwaUpdate(): PwaUpdateState {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;

      const checkForUpdate = () => {
        void registration.update();
      };

      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
          checkForUpdate();
        }
      });

      window.setInterval(checkForUpdate, 60 * 60 * 1000);
    },
  });

  return {
    needRefresh,
    offlineReady,
    dismissUpdate: () => {
      setNeedRefresh(false);
    },
    updateApp: async () => {
      setNeedRefresh(false);
      try {
        // 1) Drop precached shells/assets from previous deploys.
        await clearServiceWorkerCaches();
        // 2) Promote waiting SW without the plugin's own reload (we reload once below).
        await activateWaitingWorker();
        try {
          await updateServiceWorker(false);
        } catch {
          // Registration may already be gone; hard reload still applies the update.
        }
        // 3) Wipe again in case activation briefly re-seeded an old cache.
        await clearServiceWorkerCaches();
      } finally {
        hardReload();
      }
    },
  };
}
