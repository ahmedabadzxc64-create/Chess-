import { scheduleAiTurn } from "./aiScheduler.js";

/**
 * Owns one pending AI turn independently of React renders. React can change its
 * `thinking` state in onThinking without treating that ordinary render as a
 * cancellation. Only reset, undo, unmount, or a stale game generation cancel.
 */
export class AiTurnController {
  constructor({ session, calculate }) {
    this.session = session;
    this.calculate = calculate;
    this.active = false;
    this.cancelScheduledTurn = null;
  }

  start({
    delay,
    computerColor,
    difficulty,
    budget,
    generation,
    getGeneration,
    getClocks,
    isAllowed = () => true,
    onThinking,
    onMove,
    onError,
    onIdle,
  }) {
    if (this.active) return false;

    const game = this.session.game;
    const fen = game.fen();
    const historyLength = game.history().length;
    const run = { settled: false };
    this.active = true;

    const isCurrent = () =>
      this.active &&
      generation === getGeneration() &&
      this.session.game.fen() === fen &&
      this.session.game.history().length === historyLength &&
      isAllowed();

    const settle = () => {
      if (run.settled) return;
      run.settled = true;
      if (this.cancelScheduledTurn === cancel) this.cancelScheduledTurn = null;
      this.active = false;
      onIdle();
    };

    const cancel = scheduleAiTurn({
      delay,
      onStart: onThinking,
      calculate: () => this.calculate(fen, computerColor, difficulty, budget),
      isCurrent,
      onMove: (move) => {
        if (!move) return;
        const played = this.session.move(move, getClocks());
        onMove(played);
      },
      onError,
      onFinish: settle,
      onCancel: settle,
    });

    this.cancelScheduledTurn = cancel;
    return true;
  }

  cancel() {
    this.cancelScheduledTurn?.();
    this.cancelScheduledTurn = null;
    this.active = false;
  }
}
