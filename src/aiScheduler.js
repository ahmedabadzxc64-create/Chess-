/**
 * A cancellable computer calculation. Cancellation is terminal and informs the
 * caller so it can reliably clear active/thinking UI state.
 */
export function scheduleAiTurn({
  delay = 0,
  onStart,
  calculate,
  isCurrent,
  onMove,
  onError,
  onFinish,
  onCancel = () => {},
}) {
  let cancelled = false;
  let settled = false;

  const cancel = () => {
    if (cancelled || settled) return;
    cancelled = true;
    clearTimeout(timer);
    onCancel();
  };

  onStart();
  const timer = setTimeout(() => {
    if (cancelled) return;
    try {
      const move = calculate();
      if (!cancelled && isCurrent()) onMove(move);
    } catch (error) {
      if (!cancelled && isCurrent()) onError(error);
    } finally {
      // The move itself changes FEN/history, so completion must not re-check
      // isCurrent after onMove. The controller's cancellation token owns this run.
      if (!cancelled) onFinish();
      settled = true;
    }
  }, delay);

  return cancel;
}
