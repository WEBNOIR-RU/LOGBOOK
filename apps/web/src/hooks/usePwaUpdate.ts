import { useRegisterSW } from "virtual:pwa-register/react";

interface PwaUpdateState {
  needRefresh: boolean;
  offlineReady: boolean;
  updateApp: () => Promise<void>;
}

/**
 * Track service-worker updates and expose an explicit reload action for PWAs.
 */
export function usePwaUpdate(): PwaUpdateState {
  const { needRefresh, offlineReady, updateServiceWorker } = useRegisterSW({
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
    needRefresh: Boolean(needRefresh),
    offlineReady: Boolean(offlineReady),
    updateApp: async () => {
      await updateServiceWorker(true);
    },
  };
}
