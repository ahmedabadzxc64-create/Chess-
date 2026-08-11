import { describe, expect, it } from "vitest";
import { GameSession } from "../src/gameSession.js";

describe("GameSession", () => {
  it("preserves accumulated chess.js history and captures rather than rebuilding from FEN", () => {
    const session = new GameSession();
    const clock = { w: 600, b: 600 };
    session.move("e4", clock);
    session.move("d5", clock);
    session.move("exd5", clock);

    expect(session.game.history()).toEqual(["e4", "d5", "exd5"]);
    expect(session.game.history({ verbose: true }).at(-1).captured).toBe("p");
    expect(session.game.fen()).toContain(" b ");
  });

  it("truly undoes a complete player and AI turn and restores the pre-turn clock snapshot", () => {
    const session = new GameSession();
    session.move("e4", { w: 597, b: 600 });
    session.move("e5", { w: 597, b: 596 });
    session.move("Nf3", { w: 590, b: 596 });
    session.move("Nc6", { w: 590, b: 590 });

    const outcome = session.undoTurn("w", { w: 580, b: 580 });
    expect(outcome.undone).toBe(2);
    expect(session.game.history()).toEqual(["e4", "e5"]);
    expect(session.game.turn()).toBe("w");
    expect(outcome.clocks).toEqual({ w: 590, b: 596 });
  });

  it("retains threefold repetition state across render revisions", () => {
    const session = new GameSession();
    const clock = { w: 600, b: 600 };
    ["Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng1", "Ng8"].forEach((move) =>
      session.move(move, clock),
    );

    expect(session.game.isThreefoldRepetition()).toBe(true);
  });
});
