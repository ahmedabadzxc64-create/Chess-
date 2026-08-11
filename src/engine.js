import { Chess } from "chess.js";

const PIECE_VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20_000 };
const MATE_SCORE = 1_000_000;
const PAWN_TABLE = [0, 5, 5, 0, 5, 10, 50, 0];
const KNIGHT_TABLE = [-50, -30, -15, -10, -10, -15, -30, -50];
const CENTER_FILE_BONUS = [0, 4, 8, 12, 12, 8, 4, 0];

function positionalValue(piece, row, column) {
  const rankFromWhite = 7 - row;
  const forwardRank = piece.color === "w" ? rankFromWhite : 7 - rankFromWhite;
  if (piece.type === "p")
    return PAWN_TABLE[forwardRank] + CENTER_FILE_BONUS[column];
  if (piece.type === "n") return KNIGHT_TABLE[row] + CENTER_FILE_BONUS[column];
  if (piece.type === "b" || piece.type === "q")
    return CENTER_FILE_BONUS[column] / 2;
  return 0;
}

/** Evaluation is positive when `perspective` is better. */
export function evaluatePosition(chess, perspective, ply = 0) {
  if (chess.isCheckmate()) {
    // Fewer plies until a win yields a larger score; delayed losses are preferred.
    return chess.turn() === perspective ? -MATE_SCORE + ply : MATE_SCORE - ply;
  }
  if (chess.isDraw()) return 0;

  let score = 0;
  chess.board().forEach((row, rowIndex) => {
    row.forEach((piece, columnIndex) => {
      if (!piece) return;
      const value =
        PIECE_VALUE[piece.type] + positionalValue(piece, rowIndex, columnIndex);
      score += piece.color === perspective ? value : -value;
    });
  });

  // A small legal-move mobility bonus makes development and open lines meaningful.
  const mobility = chess.moves().length * 2;
  return score + (chess.turn() === perspective ? mobility : -mobility);
}

function moveOrder(a, b) {
  const score = (move) =>
    (move.captured ? PIECE_VALUE[move.captured] * 10 : 0) +
    (move.promotion ? PIECE_VALUE[move.promotion] : 0) +
    (move.san.includes("#") ? MATE_SCORE : 0) +
    (move.san.includes("+") ? 30 : 0);
  return score(b) - score(a) || a.san.localeCompare(b.san);
}

function search(chess, depth, alpha, beta, aiColor, ply, deadline) {
  if (performance.now() >= deadline || depth === 0 || chess.isGameOver()) {
    return evaluatePosition(chess, aiColor, ply);
  }

  const maximizing = chess.turn() === aiColor;
  const moves = chess.moves({ verbose: true }).sort(moveOrder);
  let best = maximizing ? -Infinity : Infinity;

  for (const move of moves) {
    if (performance.now() >= deadline) break;
    chess.move(move);
    const score = search(
      chess,
      depth - 1,
      alpha,
      beta,
      aiColor,
      ply + 1,
      deadline,
    );
    chess.undo();

    if (maximizing) {
      best = Math.max(best, score);
      alpha = Math.max(alpha, best);
    } else {
      best = Math.min(best, score);
      beta = Math.min(beta, best);
    }
    if (beta <= alpha) break;
  }
  return best === Infinity || best === -Infinity
    ? evaluatePosition(chess, aiColor, ply)
    : best;
}

/**
 * Bounded minimax: the time limit protects the browser main thread at every level.
 * The UI separately delays the search a fraction of a second so it can render its
 * thinking state before this synchronous local calculation begins.
 */
export function chooseComputerMove(fen, color, depth = 2, timeBudgetMs = 350) {
  const chess = new Chess(fen);
  const moves = chess.moves({ verbose: true }).sort(moveOrder);
  if (!moves.length || chess.turn() !== color) return null;

  const deadline = performance.now() + timeBudgetMs;
  let bestScore = -Infinity;
  let bestMove = moves[0];

  for (const move of moves) {
    if (performance.now() >= deadline) break;
    chess.move(move);
    const score = search(
      chess,
      Math.max(0, depth - 1),
      -Infinity,
      Infinity,
      color,
      1,
      deadline,
    );
    chess.undo();
    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }
  return bestMove;
}

export const depthForDifficulty = { easy: 1, medium: 2, hard: 3 };
export const budgetForDifficulty = { easy: 100, medium: 250, hard: 600 };
