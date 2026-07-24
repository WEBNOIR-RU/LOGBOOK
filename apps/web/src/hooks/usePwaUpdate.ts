import { useRegisterSW } from "virtual:pwa-register/react";

interface PwaUpdateState {
  needRefresh: boolean;
  offlineReady: boolean;
  updateApp: () => Promise<void>;
  dismissUpdate: () => void;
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
      try {
        await updateServiceWorker(true);
      } finally {
        // If nothing was waiting, still drop the banner so it cannot stick.
        setNeedRefresh(false);
      }
    },
  };
}
