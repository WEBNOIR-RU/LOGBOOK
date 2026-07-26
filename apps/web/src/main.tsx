import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "bootstrap-icons/font/bootstrap-icons.css";
import App from "./App";
import { PwaUpdateBanner } from "./components/ui/PwaUpdateBanner";
import { useAppViewportHeight } from "./hooks/useAppViewportHeight";
import { useDisableViewportZoom } from "./hooks/useDisableViewportZoom";
import { usePushNotifications } from "./hooks/usePushNotifications";
import { usePwaUpdate } from "./hooks/usePwaUpdate";
import { clearDevServiceWorkers } from "./lib/clearDevServiceWorkers";
import "./index.css";

function Root() {
  useAppViewportHeight();
  useDisableViewportZoom();
  usePushNotifications();
  const { needRefresh, updateApp, dismissUpdate } = usePwaUpdate();

  return (
    <BrowserRouter>
      <App />
      {needRefresh ? (
        <PwaUpdateBanner onUpdate={updateApp} onDismiss={dismissUpdate} />
      ) : null}
    </BrowserRouter>
  );
}

void clearDevServiceWorkers().finally(() => {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <Root />
    </StrictMode>,
  );
});
