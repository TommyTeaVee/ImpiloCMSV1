import React from "react";
import { BrowserRouter } from "react-router-dom";
import { createRoot, hydrateRoot } from "react-dom/client";

import App from "./App";
import { InitialDataContext } from "./initialData";
import "uikit/dist/css/uikit.min.css";
import "./index.css";

const el = document.getElementById("root");

const app = (
  <React.StrictMode>
    <InitialDataContext.Provider value={window.__DATA__ || {}}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </InitialDataContext.Provider>
  </React.StrictMode>
);

// Pages the server renders only as a readable summary (the magazine reader) are rebuilt in the
// browser instead of hydrated: createRoot replaces the summary with the real flipbook.
if (el.firstElementChild && !el.hasAttribute("data-client-only")) {
  hydrateRoot(el, app);
} else {
  createRoot(el).render(app);
}