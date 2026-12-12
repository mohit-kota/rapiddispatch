import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import ErrorPage from "@/app/error";
it("allows the dispatcher to retry a failed route", () => {
  const retry = vi.fn();
  render(<ErrorPage retry={retry} />);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(retry).toHaveBeenCalledTimes(1);
});
