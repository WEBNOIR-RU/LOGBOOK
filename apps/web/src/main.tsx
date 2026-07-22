import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "bootstrap-icons/font/bootstrap-icons.css";
import App from "./App";
import { useAppViewportHeight } from "./hooks/useAppViewportHeight";
import { useDisableViewportZoom } from "./hooks/useDisableViewportZoom";
import "./index.css";

function Root() {
  useAppViewportHeight();
  useDisableViewportZoom();
  return (
    <BrowserRouter>
      <App />
    </BrowserRouter>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
