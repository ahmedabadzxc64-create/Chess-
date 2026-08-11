import { describe, expect, it, vi } from "vitest";
import { AiTurnController } from "../src/aiTurnController.js";
import { GameSession } from "../src/gameSession.js";

describe("AI turn orchestration", () => {
  it("survives the onThinking render race and completes an AI reply", () => {
    vi.useFakeTimers();
    const session = new GameSession();
    const clocks = { w: 600, b: 600 };
    session.move("e4", clocks);
    const state = { thinking: false, renders: 0, generation: 0 };
    const controller = new AiTurnController({
      session,
      calculate: () => ({ from: "e7", to: "e5" }),
    });

    controller.start({
      delay: 50,
      computerColor: "b",
      difficulty: 1,
      budget: 1,
      generation: state.generation,
      getGeneration: () => state.generation,
      getClocks: () => clocks,
      onThinking: () => {
        state.thinking = true;
        state.renders += 1; // Simulates React rerender caused by setThinking(true).
      },
      onMove: () => {
        state.renders += 1;
      },
      onError: vi.fn(),
      onIdle: () => {
        state.thinking = false;
      },
    });

    expect(state).toMatchObject({ thinking: true, renders: 1 });
    expect(controller.active).toBe(true);
    vi.advanceTimersByTime(50);
    expect(session.game.history()).toEqual(["e4", "e5"]);
    expect(state.thinking).toBe(false);
    expect(controller.active).toBe(false);
    vi.useRealTimers();
  });

  it("allows pending-AI undo to cancel, clear state, and undo the human move", () => {
    vi.useFakeTimers();
    const session = new GameSession();
    const clocks = { w: 598, b: 600 };
    session.move("e4", clocks);
    const state = { thinking: false, generation: 0 };
    const controller = new AiTurnController({
      session,
      calculate: () => ({ from: "e7", to: "e5" }),
    });
    controller.start({
      delay: 50,
      computerColor: "b",
      difficulty: 1,
      budget: 1,
      generation: state.generation,
      getGeneration: () => state.generation,
      getClocks: () => clocks,
      onThinking: () => {
        state.thinking = true;
      },
      onMove: vi.fn(),
      onError: vi.fn(),
      onIdle: () => {
        state.thinking = false;
      },
    });

    // This is the same control flow as clicking Undo while the AI is pending.
    state.generation += 1;
    controller.cancel();
    const outcome = session.undoTurn("w", clocks);
    expect(outcome.undone).toBe(1);
    expect(session.game.history()).toEqual([]);
    expect(state.thinking).toBe(false);
    expect(controller.active).toBe(false);
    vi.advanceTimersByTime(50);
    expect(session.game.history()).toEqual([]);
    vi.useRealTimers();
  });

  it("starts and completes the opening AI move when the player chose black", () => {
    vi.useFakeTimers();
    const session = new GameSession();
    const controller = new AiTurnController({
      session,
      calculate: () => ({ from: "e2", to: "e4" }),
    });
    const state = { thinking: false, generation: 0 };
    controller.start({
      delay: 0,
      computerColor: "w",
      difficulty: 1,
      budget: 1,
      generation: 0,
      getGeneration: () => state.generation,
      getClocks: () => ({ w: 600, b: 600 }),
      onThinking: () => {
        state.thinking = true;
      },
      onMove: vi.fn(),
      onError: vi.fn(),
      onIdle: () => {
        state.thinking = false;
      },
    });
    vi.runAllTimers();
    expect(session.game.history()).toEqual(["e4"]);
    expect(state.thinking).toBe(false);
    vi.useRealTimers();
  });
});
