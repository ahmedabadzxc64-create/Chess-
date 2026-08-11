import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { chooseComputerMove, evaluatePosition } from "../src/engine.js";

describe("local chess engine", () => {
  it("always returns a legal move for the side to move", () => {
    const chess = new Chess();
    const candidate = chooseComputerMove(chess.fen(), "w", 2);
    expect(candidate).not.toBeNull();
    expect(chess.moves()).toContain(candidate.san);
  });

  it("recognizes checkmate as decisively favorable to the winning color", () => {
    const chess = new Chess("7k/6Q1/6K1/8/8/8/8/8 b - - 0 1");
    expect(chess.isCheckmate()).toBe(true);
    expect(evaluatePosition(chess, "w")).toBeGreaterThan(90000);
    expect(evaluatePosition(chess, "b")).toBeLessThan(-90000);
  });

  it("does not suggest a move when it is not the engine color turn", () => {
    const chess = new Chess();
    expect(chooseComputerMove(chess.fen(), "b")).toBeNull();
  });
});
