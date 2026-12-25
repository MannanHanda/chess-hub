import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router";
import "@fontsource-variable/schibsted-grotesk";
import "./styles/theme.css";
import "./styles/base.css";
import "./styles/shell.css";
import "./styles/home.css";
import "./styles/games.css";
import "./styles/board.css";
import "./styles/puzzles.css";
import "./styles/stats.css";
import "./styles/openings.css";
import "./styles/ask.css";
import "./styles/places.css";
import "./styles/account.css";
import "./styles/story.css";
import { App } from "./App.tsx";
import { ApiError } from "./api.ts";

const queries: QueryClient = new QueryClient({
  // Signed out somewhere else, or the session ran out: ask again who we are, and the page offers sign-in.
  queryCache: new QueryCache({ onError: (error) => { if (error instanceof ApiError && error.status === 401) void queries.invalidateQueries({ queryKey: ["me"] }); } }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 30 * 60_000, // long enough to play through a game and find the list as you left it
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
