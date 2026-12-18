// * Entry point: runs once when the app starts. Loads fonts and styles,
// * sets up app-wide mouse rules, then draws <App /> into the page.

import React from "react";
import ReactDOM from "react-dom/client";

// * Fonts: IBM Plex Sans for text, JetBrains Mono for passwords and codes.
// ? Imported as files (not from Google Fonts), so the app works offline
// ? and never contacts a font server.
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";

// * Global styles: Tailwind + Adyton's colour and type tokens.
import "./index.css";
import App from "./App";
import { applyTheme, getSavedTheme } from "./utils/theme";

// * The saved theme before the first draw, so the lock screen never flashes in the wrong colours.
applyTheme(getSavedTheme());

// * No right-click menu in the app (it would show "Reload" and "Inspect Element").
// ? Text fields keep theirs, so you can still paste a password with the mouse.
document.addEventListener("contextmenu", (event) => {
  const target = event.target as HTMLElement;
  if (target.tagName !== "INPUT" && target.tagName !== "TEXTAREA") {
    event.preventDefault(); // cancel the menu
  }
});

// * Block "double-click to maximize" on empty drag areas.
// ? Tauri's drag regions maximize the window on double-click. This stops those
// ? double-clicks before Tauri's script sees them. The green button still works.
function blockDoubleClickMaximize(event: MouseEvent) {
  const target = event.target as HTMLElement;
  // event.detail = click count: 1 = single click (dragging still works), 2 = double-click
  if (event.detail === 2 && target.hasAttribute("data-tauri-drag-region")) {
    event.stopPropagation(); // the event stops here, Tauri never receives it
  }
}

// ! `true` = capture phase: our listener runs BEFORE Tauri's. Without it this does nothing.
// ? mouseup too, because on macOS Tauri maximizes on mouse-up, not mouse-down.
window.addEventListener("mousedown", blockDoubleClickMaximize, true);
window.addEventListener("mouseup", blockDoubleClickMaximize, true);

// * Draw the app into <div id="root"> from index.html.
// ? StrictMode (dev only) runs effects twice on purpose, to catch missing cleanups.
ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
