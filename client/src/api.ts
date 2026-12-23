import {
  accountListSchema, gameDetailSchema, gamePageSchema,
  type GameFilter, type LinkAccount, type StatsReport,
} from "@chess-hub/shared";
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { z } from "zod";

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

export async function read<Schema extends z.ZodType>(path: string, schema: Schema): Promise<z.infer<Schema>> {
  return schema.parse(await call(path));
}

const send = (path: string, method: string, body?: unknown) =>
  call(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });

export function filterQuery(filter: Record<string, string | undefined>): string {
  const set = Object.entries(filter).filter((entry): entry is [string, string] => Boolean(entry[1]));
  return new URLSearchParams(set).toString();
}

export function useAccounts() {
  const queries = useQueryClient();
  const accounts = useQuery({
    queryKey: ["accounts"],
    queryFn: () => read("/accounts", accountListSchema),
    // Ask every second while an import is running, and not at all otherwise.
    refetchInterval: ({ state }) =>
      state.data?.some(({ job }) => job?.status === "queued" || job?.status === "running") ? 1000 : false,
  });

  // New games make the list out of date straight away. Stats take real work, so they wait
  // for the import to finish instead of being worked out again every second.
  const arrived = accounts.data?.map((account) => `${account.id}:${account.gameCount}`).join();
  const finished = accounts.data?.map((account) => `${account.id}:${account.lastSyncedAt}`).join();
  useEffect(() => {
    if (arrived !== undefined) void queries.invalidateQueries({ queryKey: ["games"] });
  }, [queries, arrived]);
  useEffect(() => {
    if (finished !== undefined) void queries.invalidateQueries({ queryKey: ["stats"] });
  }, [queries, finished]);
  return accounts;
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
    queryFn: ({ pageParam }) => read(`/games?${filterQuery({ ...filter, cursor: pageParam })}`, gamePageSchema),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
  });
}

export function useStats(filter: GameFilter) {
  return useQuery({
    queryKey: ["stats", filter],
    // Not checked with zod: it is large, comes from our own server, and shares its type.
    queryFn: async () => (await call(`/stats?${filterQuery(filter)}`)) as StatsReport,
    placeholderData: keepPreviousData,
  });
}

export function useGame(id: string) {
  return useQuery({
    queryKey: ["game", id],
    queryFn: () => read(`/games/${encodeURIComponent(id)}`, gameDetailSchema),
    staleTime: Infinity, // a finished game never changes
  });
}
