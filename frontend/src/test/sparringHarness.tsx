import { render } from "@testing-library/react";
import { act } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { vi } from "vitest";
import { api } from "../api/client";
import { SparringSessionPage } from "../pages/SparringSessionPage";

export const SESSION_ID = "11111111-2222-3333-4444-555555555555";
export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export class MockWebSocket {
  static instances: MockWebSocket[] = [];
  url: string;
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  sentMessages: string[] = [];

  constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);
  }

  send(data: string) {
    this.sentMessages.push(data);
  }

  close() {
    this.onclose?.();
  }

  triggerMessage(data: object) {
    act(() => {
      this.onmessage?.({ data: JSON.stringify(data) } as MessageEvent<string>);
    });
  }

  sent(): { type: string; [key: string]: unknown }[] {
    return this.sentMessages.map((m) => JSON.parse(m) as { type: string });
  }
}

export function mockSessionDetail(overrides: Record<string, unknown> = {}) {
  return vi.spyOn(api, "GET").mockResolvedValue({
    data: {
      id: SESSION_ID,
      player_id: "player-uuid",
      mode: "freeform",
      relative_difficulty: 0,
      pre_game_prompt: null,
      mid_game_prompting_enabled: true,
      player_color: "white",
      pgn: null,
      result: null,
      created_at: new Date().toISOString(),
      ended_at: null,
      ...overrides,
    },
    error: undefined,
    response: new Response(),
  });
}

export function renderSession() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[`/sparring/${SESSION_ID}`]}>
        <Routes>
          <Route path="/sparring/:sessionId" element={<SparringSessionPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

export function latestSocket(): MockWebSocket {
  const ws = MockWebSocket.instances[MockWebSocket.instances.length - 1];
  if (!ws) throw new Error("WebSocket instance missing");
  return ws;
}
