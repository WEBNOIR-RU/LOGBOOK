/**
 * Drop stale production service workers in Vite dev.
 *
 * A previously registered PWA SW can keep serving an old precached bundle
 * (e.g. with client-side plan switching) even after source changes.
 */
export async function clearDevServiceWorkers(): Promise<void> {
  if (!import.meta.env.DEV) return;
  if (!("serviceWorker" in navigator)) return;

  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.all(registrations.map((registration) => registration.unregister()));

  if ("caches" in window) {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => caches.delete(key)));
  }
}
