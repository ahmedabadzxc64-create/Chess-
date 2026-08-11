import { describe, expect, it, vi } from "vitest";
import { scheduleAiTurn } from "../src/aiScheduler.js";

describe("AI scheduling lifecycle", () => {
  it("runs a current calculation, transitions from thinking, and publishes its move", () => {
    vi.useFakeTimers();
    const events = [];
    scheduleAiTurn({
      delay: 25,
      onStart: () => events.push("thinking"),
      calculate: () => "e5",
      isCurrent: () => true,
      onMove: (move) => events.push(move),
      onError: () => events.push("error"),
      onFinish: () => events.push("ready"),
    });
    vi.advanceTimersByTime(25);
    expect(events).toEqual(["thinking", "e5", "ready"]);
    vi.useRealTimers();
  });

  it("does not apply a stale or cancelled calculation", () => {
    vi.useFakeTimers();
    const onMove = vi.fn();
    const onFinish = vi.fn();
    const onCancel = vi.fn();
    const cancel = scheduleAiTurn({
      delay: 25,
      onStart: vi.fn(),
      calculate: () => "e5",
      isCurrent: () => false,
      onMove,
      onError: vi.fn(),
      onFinish,
      onCancel,
    });
    vi.advanceTimersByTime(25);
    expect(onMove).not.toHaveBeenCalled();
    // Stale calculations do not publish moves but still release scheduling state.
    expect(onFinish).toHaveBeenCalledOnce();
    // It already settled as a stale calculation; later cancellation is a no-op.
    cancel();
    expect(onCancel).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("releases the thinking state even when calculation throws", () => {
    vi.useFakeTimers();
    const onError = vi.fn();
    const onFinish = vi.fn();
    scheduleAiTurn({
      delay: 0,
      onStart: vi.fn(),
      calculate: () => {
        throw new Error("engine failed");
      },
      isCurrent: () => true,
      onMove: vi.fn(),
      onError,
      onFinish,
    });
    vi.runAllTimers();
    expect(onError).toHaveBeenCalledOnce();
    expect(onFinish).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
});
