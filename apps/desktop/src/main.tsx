import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

document.documentElement.dataset.platform = navigator.userAgent.includes("Macintosh")
  ? "mac"
  : navigator.userAgent.includes("Windows")
    ? "windows"
    : "linux";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
