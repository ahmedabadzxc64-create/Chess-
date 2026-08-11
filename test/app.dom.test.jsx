import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

vi.mock("../src/engine.js", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, chooseComputerMove: () => ({ from: "e7", to: "e5" }) };
});

import { App } from "../src/main.jsx";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function playE4() {
  fireEvent.click(screen.getByRole("gridcell", { name: /بيدق أبيض على e2/i }));
  fireEvent.click(
    screen.getByRole("gridcell", { name: /مربع فارغ على e4.*نقلة قانونية/i }),
  );
}

describe("browser AI flow", () => {
  it("plays e4, receives an AI reply, and returns an enabled board and undo control", async () => {
    render(<App />);
    playE4();
    expect(screen.getByRole("grid").getAttribute("aria-disabled")).toBe("true");
    await waitFor(
      () => expect(screen.getByText(/لعب الحاسوب e5/)).toBeTruthy(),
      { timeout: 2500 },
    );
    expect(screen.getByText("e4")).toBeTruthy();
    expect(screen.getByText("e5")).toBeTruthy();
    expect(screen.getByRole("grid").getAttribute("aria-disabled")).toBe(
      "false",
    );
    expect(
      screen.getAllByRole("button", { name: /تراجع عن آخر دور/i })[0].disabled,
    ).toBe(false);
  });

  it("keeps Undo enabled while AI is pending and cancels/reverts e4", () => {
    render(<App />);
    playE4();
    const undo = screen.getAllByRole("button", {
      name: /تراجع عن آخر دور/i,
    })[0];
    expect(undo.disabled).toBe(false);
    fireEvent.click(undo);
    expect(screen.getByText("لم تبدأ أي نقلة بعد")).toBeTruthy();
    expect(screen.getByRole("grid").getAttribute("aria-disabled")).toBe(
      "false",
    );
  });
});
