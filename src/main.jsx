import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// Makes the app installable. Nothing is cached, so data stays live.
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js");
}