import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles/tokens.css";
import "./styles/layout.css";
import "./styles/overview.css";
import "./styles/results.css";
import "./styles/dialogs.css";
import "./styles/responsive.css";

createRoot(document.getElementById("root")!).render(<App />);
