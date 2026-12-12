import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BookingForm } from "@/components/dispatch/booking-form";
import { api, ApiError } from "@/lib/api";
import { booking } from "./fixtures";
vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  api: vi.fn(),
}));
beforeEach(() => {
  vi.mocked(api).mockReset();
});
async function openForm() {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "New booking" }));
  return user;
}
async function fillForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Patient name"), "Frontend Demo");
  await user.type(screen.getByLabelText("Phone number"), "+919000000000");
  await user.type(screen.getByLabelText(/latitude/i), "17.43");
  await user.type(screen.getByLabelText(/longitude/i), "78.4");
  await user.type(
    screen.getByLabelText("Destination hospital"),
    "Demo Hospital",
  );
}
describe("booking creation form", () => {
  it("rejects missing data before calling the backend", async () => {
    render(<BookingForm onCreated={vi.fn()} />);
    const user = await openForm();
    await user.click(screen.getByRole("button", { name: "Create booking" }));
    expect(screen.getByLabelText("Patient name")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByLabelText(/latitude/i)).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(api).not.toHaveBeenCalled();
    expect(
      screen.getByText("Enter a patient name with at least 2 characters."),
    ).toBeVisible();
    expect(screen.getByText("Enter a pickup latitude.")).toBeVisible();
  });
  it("sends validated numbers, reports success and closes the dialog", async () => {
    vi.mocked(api).mockResolvedValue(booking);
    const created = vi.fn();
    render(<BookingForm onCreated={created} />);
    const user = await openForm();
    await fillForm(user);
    await user.click(screen.getByRole("button", { name: "Create booking" }));
    await waitFor(() => expect(created).toHaveBeenCalledWith(booking));
    const options = vi.mocked(api).mock.calls[0][1];
    expect(JSON.parse(options?.body as string)).toMatchObject({
      pickup: { latitude: 17.43, longitude: 78.4 },
      priority: "normal",
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("keeps input and displays backend field errors when creation fails", async () => {
    vi.mocked(api).mockRejectedValue(
      new ApiError("Please check your input.", [
        { field: "phone", message: "Phone number rejected" },
      ]),
    );
    const created = vi.fn();
    render(<BookingForm onCreated={created} />);
    const user = await openForm();
    await fillForm(user);
    await user.click(screen.getByRole("button", { name: "Create booking" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Please check your input.",
    );
    expect(screen.getByText("Phone number rejected")).toBeVisible();
    expect(screen.getByLabelText("Patient name")).toHaveValue("Frontend Demo");
    expect(created).not.toHaveBeenCalled();
  });
});
