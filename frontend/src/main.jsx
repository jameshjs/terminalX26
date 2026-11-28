import React, { Suspense, lazy } from "react";
import ReactDOM from "react-dom/client";
import Shell from "./shell/Shell.jsx";

// /legacy/ serves the earlier multi-studio app; everything else is the new flow + tabs shell.
const isLegacy = window.location.pathname.startsWith("/legacy");
const LegacyApp = lazy(() => import("./legacy.jsx"));

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {isLegacy ? (
      <Suspense fallback={null}>
        <LegacyApp />
      </Suspense>
    ) : (
      <Shell />
    )}
  </React.StrictMode>
);
