import React, {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { createRoot } from "react-dom/client";
import {
  budgetForDifficulty,
  chooseComputerMove,
  depthForDifficulty,
} from "./engine.js";
import { GameSession } from "./gameSession.js";
import { AiTurnController } from "./aiTurnController.js";
import "./styles.css";

const GLYPHS = {
  w: { p: "♙", n: "♘", b: "♗", r: "♖", q: "♕", k: "♔" },
  b: { p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚" },
};
const AR_PIECES = {
  p: "بيدق",
  n: "حصان",
  b: "فيل",
  r: "رخ",
  q: "وزير",
  k: "ملك",
};
const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];
const INITIAL_SETTINGS = { difficulty: "medium", color: "white" };
const INITIAL_CLOCK = 600;

function loadSettings() {
  try {
    return {
      ...INITIAL_SETTINGS,
      ...JSON.parse(localStorage.getItem("kish-settings")),
    };
  } catch {
    return INITIAL_SETTINGS;
  }
}

function formatClock(seconds) {
  const safe = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(safe / 60)
    .toString()
    .padStart(2, "0")}:${(safe % 60).toString().padStart(2, "0")}`;
}

function gameResult(game, playerColor, flagColor) {
  if (flagColor)
    return flagColor === playerColor
      ? "انتهى الوقت — فاز الحاسوب"
      : "انتهى وقت الحاسوب — لقد فزت!";
  if (game.isCheckmate())
    return game.turn() === playerColor
      ? "كش مات — فاز الحاسوب"
      : "كش مات — أحسنت، لقد فزت!";
  if (game.isStalemate()) return "تعادل بالخنق";
  if (game.isThreefoldRepetition()) return "تعادل بتكرار الوضع";
  if (game.isDrawByFiftyMoves()) return "تعادل بقاعدة الخمسين نقلة";
  if (game.isInsufficientMaterial()) return "تعادل لعدم كفاية القطع";
  if (game.isDraw()) return "تعادل";
  return null;
}

function squareDescription(square, piece, selected, move) {
  const content = piece
    ? `${AR_PIECES[piece.type]} ${piece.color === "w" ? "أبيض" : "أسود"}`
    : "مربع فارغ";
  const state = [
    selected && "محدد",
    move?.captured && "نقلة أسر قانونية",
    move && !move.captured && "نقلة قانونية",
  ]
    .filter(Boolean)
    .join("، ");
  return `${content} على ${square}${state ? `، ${state}` : ""}`;
}

export function App() {
  const sessionRef = useRef(new GameSession());
  const [, render] = useReducer((version) => version + 1, 0);
  const [settings, setSettings] = useState(loadSettings);
  const [selected, setSelected] = useState(null);
  const [legalMoves, setLegalMoves] = useState([]);
  const [promotion, setPromotion] = useState(null);
  const [thinking, setThinking] = useState(false);
  const [message, setMessage] = useState("جاهز للعب");
  const [clocks, setClocks] = useState({ w: INITIAL_CLOCK, b: INITIAL_CLOCK });
  const clocksRef = useRef(clocks);
  const [flagColor, setFlagColor] = useState(null);
  const [activeTab, setActiveTab] = useState("history");
  const aiControllerRef = useRef(null);
  const generationRef = useRef(0);
  const promotionFirstChoiceRef = useRef(null);

  if (!aiControllerRef.current) {
    aiControllerRef.current = new AiTurnController({
      session: sessionRef.current,
      calculate: chooseComputerMove,
    });
  }

  const game = sessionRef.current.game;
  const playerColor = settings.color === "black" ? "b" : "w";
  const computerColor = playerColor === "w" ? "b" : "w";
  const result = gameResult(game, playerColor, flagColor);
  const gameOver = Boolean(result);
  const boardDisabled = thinking || gameOver || game.turn() !== playerColor;

  const clearSelection = useCallback(() => {
    setSelected(null);
    setLegalMoves([]);
  }, []);

  const invalidateAi = useCallback(() => {
    generationRef.current += 1;
    aiControllerRef.current.cancel();
    setThinking(false);
  }, []);

  const resetGame = useCallback(
    (nextMessage = "بدأت مباراة جديدة — حظاً موفقاً!") => {
      invalidateAi();
      sessionRef.current.reset();
      clearSelection();
      setPromotion(null);
      setFlagColor(null);
      setClocks({ w: INITIAL_CLOCK, b: INITIAL_CLOCK });
      setMessage(nextMessage);
      render();
    },
    [clearSelection, invalidateAi],
  );

  useEffect(() => {
    localStorage.setItem("kish-settings", JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    clocksRef.current = clocks;
  }, [clocks]);

  useEffect(
    () => () => {
      generationRef.current += 1;
      aiControllerRef.current.cancel();
    },
    [],
  );

  // Monotonic time keeps clocks accurate even when the browser delays intervals.
  useEffect(() => {
    // AI thinking is still the computer's turn: its clock must continue running.
    if (gameOver) return undefined;
    const side = game.turn();
    const startedAt = performance.now();
    const startingSeconds = clocksRef.current[side];
    const timer = setInterval(() => {
      const remaining = Math.max(
        0,
        startingSeconds - (performance.now() - startedAt) / 1000,
      );
      setClocks((current) => ({ ...current, [side]: remaining }));
      if (remaining === 0) {
        clearInterval(timer);
        setFlagColor(side);
        invalidateAi();
        setMessage("سقط العلم؛ انتهت المباراة بالوقت");
      }
    }, 125);
    return () => clearInterval(timer);
  }, [game.turn(), gameOver, invalidateAi]);

  useEffect(() => {
    if (gameOver || game.turn() !== computerColor) return undefined;

    aiControllerRef.current.start({
      delay: 180,
      computerColor,
      difficulty: depthForDifficulty[settings.difficulty],
      budget: budgetForDifficulty[settings.difficulty],
      generation: generationRef.current,
      getGeneration: () => generationRef.current,
      getClocks: () => clocksRef.current,
      isAllowed: () => !flagColor,
      onThinking: () => {
        setThinking(true);
        setMessage("الحاسوب يحلّل الرقعة…");
      },
      onMove: (played) => {
        render();
        setMessage(
          played.san.includes("#")
            ? "كش مات!"
            : played.san.includes("+")
              ? "الحاسوب أعطاك كشاً!"
              : `لعب الحاسوب ${played.san}`,
        );
      },
      onError: (error) => {
        console.error("Computer move failed", error);
        setMessage(
          "تعذّر على الحاسوب حساب نقلة؛ يمكنك التراجع أو بدء مباراة جديدة.",
        );
      },
      onIdle: () => setThinking(false),
    });

    // Deliberately do not cancel on this effect's cleanup: onThinking causes a
    // normal React rerender. Explicit invalidation owns cancellation instead.
    return undefined;
  }, [
    computerColor,
    flagColor,
    game.fen(),
    game.history().length,
    gameOver,
    render,
    settings.difficulty,
  ]);

  const commitMove = useCallback(
    (from, to, promotionPiece) => {
      if (boardDisabled) return;
      try {
        const played = sessionRef.current.move(
          { from, to, promotion: promotionPiece },
          clocksRef.current,
        );
        clearSelection();
        setPromotion(null);
        render();
        setMessage(
          played.san.includes("#")
            ? "كش مات!"
            : played.san.includes("+")
              ? "كش!"
              : `لعبت ${played.san}`,
        );
      } catch {
        clearSelection();
        setMessage("هذه نقلة غير قانونية.");
      }
    },
    [boardDisabled, clearSelection],
  );

  const onSquare = useCallback(
    (square) => {
      if (boardDisabled) return;
      const piece = game.get(square);
      if (selected) {
        const move = legalMoves.find((candidate) => candidate.to === square);
        if (move) {
          if (move.promotion) {
            setPromotion({ from: selected, to: square });
            return;
          }
          commitMove(selected, square);
          return;
        }
      }
      if (piece?.color === playerColor) {
        setSelected(square);
        setLegalMoves(game.moves({ square, verbose: true }));
        setMessage(`اختر وجهة ${AR_PIECES[piece.type]}`);
      } else {
        clearSelection();
      }
    },
    [
      boardDisabled,
      clearSelection,
      commitMove,
      game,
      legalMoves,
      playerColor,
      selected,
    ],
  );

  const undo = () => {
    if (!game.history().length) return;
    invalidateAi();
    const outcome = sessionRef.current.undoTurn(playerColor, clocksRef.current);
    setClocks(outcome.clocks);
    clearSelection();
    setPromotion(null);
    setFlagColor(null);
    render();
    setMessage(
      outcome.undone === 2
        ? "تم التراجع عن دورك ورد الحاسوب."
        : "تم التراجع عن نقلة اللاعب.",
    );
  };

  const chooseColor = (color) => {
    const resolved =
      color === "random" ? (Math.random() < 0.5 ? "white" : "black") : color;
    if (resolved === settings.color && color !== "random") return;
    setSettings((previous) => ({ ...previous, color: resolved }));
    resetGame(
      color === "random"
        ? `اختير ${resolved === "white" ? "الأبيض" : "الأسود"} عشوائياً؛ بدأت مباراة جديدة.`
        : "بدأت مباراة جديدة بلونك المختار.",
    );
  };

  const squares = useMemo(() => {
    const ranks =
      playerColor === "w" ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
    const shownFiles = playerColor === "w" ? FILES : [...FILES].reverse();
    return ranks.map((rank) => shownFiles.map((file) => `${file}${rank}`));
  }, [playerColor]);

  const history = game.history({ verbose: true });
  const lastMove = history.at(-1);
  const captured = history
    .filter((move) => move.captured)
    .map((move) => ({
      type: move.captured,
      color: move.color === "w" ? "b" : "w",
    }));
  const moveRows = [];
  for (let index = 0; index < history.length; index += 2)
    moveRows.push([history[index], history[index + 1]]);
  const status =
    result ||
    (thinking
      ? "الحاسوب يفكّر…"
      : game.turn() === playerColor
        ? game.isCheck()
          ? "كش! يجب حماية الملك"
          : "دورك الآن"
        : "دور الحاسوب");

  return (
    <div className="shell">
      <header>
        <div className="brand">
          <div className="mark" aria-hidden="true">
            ♞
          </div>
          <div>
            <h1>نادي كِش</h1>
            <p>CHESS CLUB · PLAY SMART</p>
          </div>
        </div>
        <div className="online">
          <i></i>
          <span>المحرّك المحلي جاهز</span>
        </div>
      </header>
      <main>
        <SettingsPanel
          settings={settings}
          chooseColor={chooseColor}
          setSettings={setSettings}
          resetGame={resetGame}
          undo={undo}
          undoDisabled={!history.length}
          thinking={thinking}
        />
        <section className="board-column" aria-label="رقعة الشطرنج">
          <PlayerCard
            computer
            color={computerColor}
            clock={clocks[computerColor]}
            active={!gameOver && game.turn() === computerColor}
            difficulty={settings.difficulty}
          />
          <Board
            squares={squares}
            game={game}
            selected={selected}
            legalMoves={legalMoves}
            lastMove={lastMove}
            disabled={boardDisabled}
            onSquare={onSquare}
          />
          <div className="status" role="status" aria-live="polite">
            <i></i>
            <span>
              {status} — {message}
            </span>
          </div>
          <PlayerCard
            color={playerColor}
            clock={clocks[playerColor]}
            active={!gameOver && game.turn() === playerColor}
          />
        </section>
        <HistoryPanel
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          moveRows={moveRows}
          captured={captured}
        />
        <div className="mobile-actions">
          <button className="primary" onClick={() => resetGame()}>
            مباراة جديدة
          </button>
          <button
            className="icon-btn"
            onClick={undo}
            disabled={!history.length}
            aria-label="تراجع عن آخر دور"
          >
            ↶
          </button>
        </div>
      </main>
      {promotion && (
        <PromotionDialog
          promotion={promotion}
          playerColor={playerColor}
          onChoose={(piece) => commitMove(promotion.from, promotion.to, piece)}
          onClose={() => {
            setPromotion(null);
            clearSelection();
          }}
          firstChoiceRef={promotionFirstChoiceRef}
        />
      )}
    </div>
  );
}

function SettingsPanel({
  settings,
  chooseColor,
  setSettings,
  resetGame,
  undo,
  undoDisabled,
  thinking,
}) {
  return (
    <aside className="panel card side settings" aria-label="إعدادات المباراة">
      <div className="eyebrow">إعداد المباراة</div>
      <h2>تحدَّ الحاسوب</h2>
      <span className="label">مستوى الصعوبة</span>
      <div className="levels" role="radiogroup" aria-label="مستوى الصعوبة">
        {[
          ["easy", "مبتدئ", "عمق ١"],
          ["medium", "متوسط", "عمق ٢"],
          ["hard", "خبير", "عمق ٣"],
        ].map(([key, title, hint]) => (
          <button
            key={key}
            className={`level ${settings.difficulty === key ? "active" : ""}`}
            role="radio"
            aria-checked={settings.difficulty === key}
            onClick={() =>
              setSettings((value) => ({ ...value, difficulty: key }))
            }
          >
            {title}
            <small>{hint}</small>
          </button>
        ))}
      </div>
      <span className="label">لون القطع</span>
      <div className="choice" role="radiogroup" aria-label="لون قطع اللاعب">
        <button
          className={settings.color === "white" ? "active" : ""}
          role="radio"
          aria-checked={settings.color === "white"}
          onClick={() => chooseColor("white")}
        >
          ♙ الأبيض
        </button>
        <button
          className={settings.color === "black" ? "active" : ""}
          role="radio"
          aria-checked={settings.color === "black"}
          onClick={() => chooseColor("black")}
        >
          ♟ الأسود
        </button>
        <button
          role="radio"
          aria-checked={false}
          onClick={() => chooseColor("random")}
        >
          عشوائي
        </button>
      </div>
      <div className="actions">
        <button className="primary" onClick={() => resetGame()}>
          مباراة جديدة
        </button>
        <button
          className="icon-btn"
          onClick={undo}
          disabled={undoDisabled}
          aria-label="تراجع عن آخر دور"
          title="تراجع"
        >
          ↶
        </button>
      </div>
      <div className="rule"></div>
      <div className="tip">
        <b>i</b>
        <span>
          انقر على قطعة لرؤية النقلات القانونية. تستخدم اللعبة التبييت والترقية
          والأخذ بالتجاوز وقواعد التعادل.
        </span>
      </div>
    </aside>
  );
}

function Board({
  squares,
  game,
  selected,
  legalMoves,
  lastMove,
  disabled,
  onSquare,
}) {
  const moveFocus = (event, rowIndex, columnIndex) => {
    const deltas = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    if (!deltas[event.key]) return;
    event.preventDefault();
    const [rowDelta, columnDelta] = deltas[event.key];
    const target = squares[rowIndex + rowDelta]?.[columnIndex + columnDelta];
    document.querySelector(`[data-square="${target}"]`)?.focus();
  };
  return (
    <div className="board-wrap">
      <div
        className="board"
        role="grid"
        aria-label="رقعة الشطرنج؛ الأسهم للتنقل، ومسافة أو إدخال لاختيار مربع"
        aria-disabled={disabled}
      >
        {squares.map((row, rowIndex) => (
          <div className="board-row" role="row" key={rowIndex}>
            {row.map((square, columnIndex) => {
              const piece = game.get(square);
              const move = legalMoves.find(
                (candidate) => candidate.to === square,
              );
              const isLast =
                lastMove &&
                (lastMove.from === square || lastMove.to === square);
              const light =
                (FILES.indexOf(square[0]) + Number(square[1])) % 2 === 1;
              return (
                <button
                  key={square}
                  role="gridcell"
                  disabled={disabled}
                  className={`sq ${light ? "light-square" : "dark-square"} ${piece?.color === "b" ? "black" : ""} ${selected === square ? "selected" : ""} ${move ? (piece ? "capture" : "move") : ""} ${isLast ? "last" : ""}`}
                  data-square={square}
                  onKeyDown={(event) => moveFocus(event, rowIndex, columnIndex)}
                  onClick={() => onSquare(square)}
                  aria-label={squareDescription(
                    square,
                    piece,
                    selected === square,
                    move,
                  )}
                  aria-pressed={selected === square}
                >
                  <span aria-hidden="true">
                    {piece && GLYPHS[piece.color][piece.type]}
                  </span>
                  {columnIndex === 0 && (
                    <span
                      className={`coord rank ${light ? "lightText" : "darkText"}`}
                    >
                      {square[1]}
                    </span>
                  )}
                  {rowIndex === 7 && (
                    <span
                      className={`coord file ${light ? "lightText" : "darkText"}`}
                    >
                      {square[0]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function HistoryPanel({ activeTab, setActiveTab, moveRows, captured }) {
  return (
    <aside className="panel card side history-panel">
      <div className="tabs" role="tablist">
        <button
          role="tab"
          aria-selected={activeTab === "history"}
          className={`tab ${activeTab === "history" ? "active" : ""}`}
          onClick={() => setActiveTab("history")}
        >
          سجل النقلات
        </button>
        <button
          role="tab"
          aria-selected={activeTab === "captured"}
          className={`tab ${activeTab === "captured" ? "active" : ""}`}
          onClick={() => setActiveTab("captured")}
        >
          القطع المأسورة
        </button>
      </div>
      {activeTab === "history" ? (
        <div className="history" aria-label="سجل النقلات">
          {moveRows.length ? (
            moveRows.map((row, index) => (
              <div
                className={`move ${index === moveRows.length - 1 ? "current" : ""}`}
                key={index}
              >
                <span className="num">{index + 1}.</span>
                <span>{row[0]?.san || "—"}</span>
                <span>{row[1]?.san || "—"}</span>
              </div>
            ))
          ) : (
            <p className="empty">لم تبدأ أي نقلة بعد</p>
          )}
        </div>
      ) : (
        <div className="captured-view" aria-label="القطع المأسورة">
          {captured.length ? (
            captured.map((piece, index) => (
              <span key={`${piece.color}-${piece.type}-${index}`}>
                {GLYPHS[piece.color][piece.type]}
              </span>
            ))
          ) : (
            <p className="empty">لا توجد قطع مأسورة</p>
          )}
        </div>
      )}
      <div className="side-footer">
        <span>تُحفظ الإعدادات على هذا الجهاز</span>
        <span>النقلة {moveRows.length}</span>
      </div>
    </aside>
  );
}

function PlayerCard({ computer = false, color, clock, active, difficulty }) {
  const labels = { easy: "مبتدئ", medium: "متوسط", hard: "خبير" };
  return (
    <div className="player">
      <div className="identity">
        <div className={`avatar ${computer ? "computer" : ""}`}>
          {computer ? "♚" : "♙"}
        </div>
        <div>
          <strong>{computer ? "نورس · الحاسوب" : "أنت"}</strong>
          <span>
            {computer
              ? `${labels[difficulty]} · محرّك محلي`
              : color === "w"
                ? "الأبيض"
                : "الأسود"}
          </span>
        </div>
      </div>
      <div className={`clock ${active ? "active" : ""}`}>
        {formatClock(clock)}
      </div>
    </div>
  );
}

function PromotionDialog({ playerColor, onChoose, onClose, firstChoiceRef }) {
  useEffect(() => {
    firstChoiceRef.current?.focus();
    const escape = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [firstChoiceRef, onClose]);
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className="promotion"
        role="dialog"
        aria-modal="true"
        aria-labelledby="promotion-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 id="promotion-title">اختر قطعة الترقية</h2>
        <p>وصل البيدق إلى نهاية الرقعة. اضغط Escape للإلغاء.</p>
        <div>
          {["q", "r", "b", "n"].map((type, index) => (
            <button
              key={type}
              ref={index === 0 ? firstChoiceRef : undefined}
              onClick={() => onChoose(type)}
              aria-label={`ترقية إلى ${AR_PIECES[type]}`}
            >
              {GLYPHS[playerColor][type]}
            </button>
          ))}
        </div>
        <button className="close-promotion" onClick={onClose}>
          إلغاء
        </button>
      </div>
    </div>
  );
}

const rootElement = document.getElementById("root");
if (rootElement) createRoot(rootElement).render(<App />);
