import {
  writeLine, boardListSchema, searchAnswerSchema, tournamentsSchema, wallGameSchema, wallSchema, type Home, type YearAnswer,
  accountListSchema, chatEventSchema, chatInfoSchema, dashboardListSchema, dashboardSchema, gameDetailSchema, gamePageSchema, meSchema, ownerReportSchema, placeListSchema, reportListSchema,
  type Account, type ChatEvent, type ChatRequest, type ChoicesReport, type Colour, type GameMemory, type GameFilter, type LinkAccount, type NewDashboard, type NewReport, type PlaceInput, type PositionReport, type StatsReport,
} from "@chess-hub/shared";
import type { Find, PuzzleList, TryResult } from "@chess-hub/shared/puzzles";
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient, queryOptions } from "@tanstack/react-query";
import { useEffect } from "react";
import type { z } from "zod";
import { countsOf, worthRefreshing, type Counts } from "./freshGames.ts";

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** The one way the client talks to our server. */
async function call(path: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(`/api${path}`, init).catch(() => {
    throw new ApiError(503, "Can't reach the server");
  });
  const body = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, body?.error ?? "Can't reach the server");
  return body;
}

export async function read<Schema extends z.ZodType>(path: string, schema: Schema, init?: RequestInit): Promise<z.infer<Schema>> {
  return schema.parse(await call(path, init));
}

const send = (path: string, method: string, body?: unknown) =>
  call(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });

export function filterQuery(filter: Record<string, string | undefined>): string {
  const set = Object.entries(filter).filter((entry): entry is [string, string] => Boolean(entry[1]));
  return new URLSearchParams(set).toString();
}

export const useMe = () => useQuery({ queryKey: ["me"], queryFn: () => read("/me", meSchema), staleTime: 5 * 60_000 });
export const deleteMyAccount = () => send("/me", "DELETE", { confirm: "delete" });
export const useOwnerReport = () => useQuery({ queryKey: ["owner"], queryFn: () => read("/owner/report", ownerReportSchema) });

export function useAccounts() {
  const signedIn = useMe().data?.signedIn ?? false;
  return useQuery({
    queryKey: ["accounts"],
    queryFn: () => read("/accounts", accountListSchema),
    enabled: signedIn,
    // Ask every second while an import is running, and not at all otherwise.
    refetchInterval: ({ state }) =>
      state.data?.some(({ job }) => job?.status === "queued" || job?.status === "running") ? 1000 : false,
  });
}

/** Everything worked out from the player's games. */
const madeFromGames = ["games", "positions", "stats", "home", "tournaments", "chat"];
/** Kept outside the page, so an import that finishes during the tour is still noticed afterwards. */
let seen: Counts | null = null;

/** Asks for everything again when the player's games change. Used in one place only, or each page would ask once for every part it has. */
export function useFreshGames(accounts: Account[] | undefined) {
  const queries = useQueryClient();
  useEffect(() => {
    if (!accounts || (seen && !worthRefreshing(seen, accounts))) return;
    const first = seen === null; // the page has only just asked for it all
    seen = countsOf(accounts);
    if (!first) for (const name of madeFromGames) void queries.invalidateQueries({ queryKey: [name] });
  }, [queries, accounts]);
}

function useAccountChange<Input>(change: (input: Input) => Promise<unknown>) {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: () => queries.invalidateQueries({ queryKey: ["accounts"] }),
  });
}
export const useLinkAccount = () => useAccountChange((account: LinkAccount) => send("/accounts", "POST", account));
export const useSyncAccount = () => useAccountChange((id: number) => send(`/accounts/${id}/sync`, "POST"));
export const useUnlinkAccount = () => useAccountChange((id: number) => send(`/accounts/${id}`, "DELETE"));

export function useGames(filter: GameFilter) {
  return useInfiniteQuery({
    queryKey: ["games", filter],
    queryFn: ({ pageParam, signal }) => read(`/games?${filterQuery({ ...filter, cursor: pageParam })}`, gamePageSchema, { signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
  });
}

/** Kept under "games", so new games refresh it. The last answer stays up while the next one is fetched. */
export const useSearch = (typed: string) => useQuery({
  queryKey: ["games", "search", typed], enabled: typed !== "", placeholderData: keepPreviousData,
  queryFn: ({ signal }) => read(`/games/search?${filterQuery({ q: typed })}`, searchAnswerSchema, { signal }),
});

export function useStats(filter: GameFilter) {
  return useQuery({
    queryKey: ["stats", filter],
    // Not checked with zod: it is large, comes from our own server, and shares its type.
    // The signal gives up on an old filter when a new one is picked, and the server skips it.
    queryFn: async ({ signal }) => (await call(`/stats?${filterQuery(filter)}`, { signal })) as StatsReport,
    placeholderData: keepPreviousData,
  });
}

/** Asked again every two seconds while older games are still being gone through. */
const untilReady = ({ state }: { state: { data?: { waiting: number } | undefined } }) => (state.data && state.data.waiting > 0 ? 2000 : false);
// Not checked with zod, for the same reason as the stats.
export const positionQuery = (line: readonly string[], filter: GameFilter & { colour: Colour }) => queryOptions({
  queryKey: ["positions", "at", writeLine(line), filter],
  queryFn: async ({ signal }) => (await call(`/positions?${filterQuery({ ...filter, line: writeLine(line) })}`, { signal })) as PositionReport,
});
export const usePosition = (line: readonly string[], filter: GameFilter & { colour: Colour }) =>
  useQuery({ ...positionQuery(line, filter), placeholderData: keepPreviousData, refetchInterval: untilReady });
export const useChoices = ({ colour: _both, ...filter }: GameFilter) => useQuery({
  queryKey: ["positions", "choices", filter], placeholderData: keepPreviousData,
  queryFn: async ({ signal }) => (await call(`/positions/choices?${filterQuery(filter)}`, { signal })) as ChoicesReport,
});
export const useGameMemory = (id: number) => useQuery({ queryKey: ["positions", "game", id], queryFn: async () => (await call(`/positions/game/${id}`)) as GameMemory });

export const useHome = (since: number | undefined) => useQuery({
  queryKey: ["home", "top", since],
  // Not checked with zod, for the same reason as the stats.
  queryFn: async () => (await call(`/home?${filterQuery({ since: since?.toString() })}`)) as Home,
});
export const useWall = () => useQuery({ queryKey: ["home", "wall"], queryFn: () => read("/home/wall", wallSchema), staleTime: 5 * 60_000 });
/** One block of the wall, by game number. */
export const wallBlock = (ids: number[]) => queryOptions({
  queryKey: ["wall-games", ids[0], ids.at(-1), ids.length],
  queryFn: async () => new Map((await read(`/home/wall/games?ids=${ids.join()}`, wallGameSchema.array())).map((game) => [game.id, game])),
  staleTime: Infinity, structuralSharing: false,
});
export const useYear = (year: number) => useQuery({ queryKey: ["home", "year", year], queryFn: async () => (await call(`/home/year/${year}`)) as YearAnswer });
export const useEvents = () => useQuery({ queryKey: ["events"], queryFn: () => read("/events", boardListSchema), staleTime: 5 * 60_000 });
export const useTournaments = () => useQuery({ queryKey: ["tournaments"], queryFn: () => read("/home/tournaments", tournamentsSchema), staleTime: 5 * 60_000 });

// Not checked with zod, for the same reason as the stats.
export const puzzleList = async (limit: number) => (await call(`/puzzles?limit=${limit}`)) as PuzzleList;
/** Just the first, for Home. Always asked again, because the puzzles page may have changed it. */
export const usePuzzles = () => useQuery({ queryKey: ["puzzles"], queryFn: () => puzzleList(1), staleTime: 0 });
export const savePuzzles = (gameId: number, finds: Find[]) => send("/puzzles/checked", "POST", { gameId, finds });
export const saveTry = async (id: number, result: TryResult) => (await send(`/puzzles/${id}/tries`, "POST", result)) as { dueAt: number | null };

export const gameQuery = (id: string) => queryOptions({
  queryKey: ["game", id],
  queryFn: () => read(`/games/${encodeURIComponent(id)}`, gameDetailSchema),
  staleTime: Infinity, // a finished game never changes
});
export const useGame = (id: string) => useQuery(gameQuery(id));

export const useChatInfo = () => useQuery({ queryKey: ["chat"], queryFn: () => read("/chat", chatInfoSchema) });

/** Asks a question and hands over each part of the answer as it arrives, one JSON object per line. */
export async function askQuestion(request: ChatRequest, onEvent: (event: ChatEvent) => void): Promise<void> {
  const response = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request) })
    .catch(() => { throw new ApiError(503, "Can't reach the server"); });
  if (!response.ok || !response.body) {
    const body = await response.json().catch(() => null);
    throw new ApiError(response.status, body?.error ?? "Can't reach the server");
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let waiting = ""; // a chunk can end in the middle of a line
  for (;;) {
    const { done, value } = await reader.read();
    const lines = (waiting + (value ?? "")).split("\n");
    waiting = lines.pop()!;
    for (const line of lines) if (line) onEvent(chatEventSchema.parse(JSON.parse(line)));
    if (done) return;
  }
}

export const useDashboards = () => useQuery({ queryKey: ["dashboards"], queryFn: () => read("/dashboards", dashboardListSchema) });
export const useDashboard = (id: string) =>
  useQuery({ queryKey: ["dashboards", id], queryFn: () => read(`/dashboards/${encodeURIComponent(id)}`, dashboardSchema) });
function useDashboardChange<Input, Output>(change: (input: Input) => Promise<Output>) {
  const queries = useQueryClient();
  return useMutation({ mutationFn: change, onSuccess: () => queries.invalidateQueries({ queryKey: ["dashboards"], exact: true }) });
}
export const useSaveDashboard = () => useDashboardChange(async (dashboard: NewDashboard) => (await send("/dashboards", "POST", dashboard)) as { id: number });
export const useDeleteDashboard = () => useDashboardChange((id: number) => send(`/dashboards/${id}`, "DELETE"));

export const usePlaces = () => useQuery({ queryKey: ["places"], queryFn: () => read("/places", placeListSchema) });
export const useReports = () => useQuery({ queryKey: ["places", "reports"], queryFn: () => read("/places/reports", reportListSchema) });
export const useSendReport = () => useMutation({ mutationFn: (report: NewReport) => send("/places/reports", "POST", report) });
function usePlaceChange<Input, Output>(change: (input: Input) => Promise<Output>) {
  const queries = useQueryClient();
  // Waiting for the fresh list means the page we go to next already has the change.
  return useMutation({ mutationFn: change, onSuccess: () => queries.invalidateQueries({ queryKey: ["places"] }) });
}
export const useSavePlace = () => usePlaceChange(async ({ id, input }: { id: number | undefined; input: PlaceInput }) =>
  (await (id === undefined ? send("/places", "POST", input) : send(`/places/${id}`, "PUT", input))) as { id: number });
export const useFinishReport = () => usePlaceChange((id: number) => send(`/places/reports/${id}/done`, "PUT"));
