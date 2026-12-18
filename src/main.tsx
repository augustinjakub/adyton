import React from "react";
import ReactDOM from "react-dom/client";

// Fonts are bundled, so the app never contacts a font server
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";

import "./index.css";
import App from "./App";
import { applyTheme, getSavedTheme } from "./utils/theme";

// Before the first draw, so the lock screen never flashes in the wrong colors
applyTheme(getSavedTheme());

// No right-click menu (it has Reload and Inspect), but text fields keep it for pasting
document.addEventListener("contextmenu", (event) => {
  const target = event.target as HTMLElement;
  if (target.tagName !== "INPUT" && target.tagName !== "TEXTAREA") {
    event.preventDefault();
  }
});

// Stops Tauri's drag areas from maximizing the window on double-click
function blockDoubleClickMaximize(event: MouseEvent) {
  const target = event.target as HTMLElement;
  // detail is the click count, a single click still drags
  if (event.detail === 2 && target.hasAttribute("data-tauri-drag-region")) {
    event.stopPropagation();
  }
}

// Capture phase, so it runs before Tauri's listener. mouseup too, macOS maximizes on mouse-up
window.addEventListener("mousedown", blockDoubleClickMaximize, true);
window.addEventListener("mouseup", blockDoubleClickMaximize, true);

// StrictMode runs effects twice in dev, to catch missing cleanups
ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
