import { useCallback, useEffect, useState } from "react";
import {
  disablePushNotifications,
  enablePushNotifications,
  getCurrentPushSubscription,
  getPushPermission,
  isPushSupported,
  syncPushSubscriptionIfGranted,
} from "../lib/pushNotifications";
import { getAuthSnapshot, subscribeAuth } from "../lib/auth";

/**
 * Keep browser push subscriptions in sync for authenticated users.
 */
export function usePushNotifications(): void {
  const [authenticated, setAuthenticated] = useState(getAuthSnapshot);

  useEffect(() => subscribeAuth(() => setAuthenticated(getAuthSnapshot())), []);

  useEffect(() => {
    if (!authenticated || !isPushSupported()) return;
    void syncPushSubscriptionIfGranted();
  }, [authenticated]);
}

export function usePushNotificationControls() {
  const [permission, setPermission] = useState(getPushPermission);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setPermission(getPushPermission());
    const subscription = await getCurrentPushSubscription();
    setEnabled(subscription != null);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const enable = useCallback(async () => {
    setBusy(true);
    try {
      const ok = await enablePushNotifications();
      await refresh();
      return ok;
    } finally {
      setBusy(false);
    }
  }, [refresh]);

  const disable = useCallback(async () => {
    setBusy(true);
    try {
      await disablePushNotifications();
      await refresh();
    } finally {
      setBusy(false);
    }
  }, [refresh]);

  return {
    supported: isPushSupported(),
    permission,
    enabled,
    busy,
    enable,
    disable,
    refresh,
  };
}
