import { Chess } from "chess.js";

/**
 * Keeps chess.js's single game instance alive. Rebuilding from FEN discards the
 * internal position history that chess.js needs for threefold repetition, so UI
 * code should render `revision` rather than replacing this instance.
 */
export class GameSession {
  constructor() {
    this.game = new Chess();
    this.revision = 0;
    this.clockSnapshots = [];
  }

  reset() {
    this.game.reset();
    this.clockSnapshots = [];
    this.revision += 1;
  }

  move(moveInput, clocksBeforeMove) {
    const move = this.game.move(moveInput);
    this.clockSnapshots.push({ ...clocksBeforeMove });
    this.revision += 1;
    return move;
  }

  /** Undo the player's move and the following AI reply, when it exists. */
  undoTurn(playerColor, currentClocks) {
    const totalMoves = this.game.history().length;
    if (!totalMoves) return { undone: 0, clocks: currentClocks };

    // At the start of the player's turn the last move was normally the AI reply.
    // While the AI is thinking only the just-played human move exists to undo.
    const count =
      this.game.turn() === playerColor ? Math.min(2, totalMoves) : 1;
    const restoreIndex = totalMoves - count;
    const clocks = this.clockSnapshots[restoreIndex] ?? currentClocks;

    for (let index = 0; index < count; index += 1) this.game.undo();
    this.clockSnapshots.splice(restoreIndex, count);
    this.revision += 1;
    return { undone: count, clocks };
  }
}
