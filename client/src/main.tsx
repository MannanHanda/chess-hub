import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router";
import "@fontsource-variable/schibsted-grotesk";
import "./styles/theme.css";
import "./styles/base.css";
import "./styles/shell.css";
import "./styles/home.css";
import "./styles/games.css";
import "./styles/board.css";
import "./styles/stats.css";
import "./styles/ask.css";
import "./styles/places.css";
import { App } from "./App.tsx";
import { ApiError } from "./api.ts";

const queries = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Trying again won't help if the server understood us and said no.
      retry: (failures, error) => !(error instanceof ApiError && error.status < 500) && failures < 2,
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queries}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
