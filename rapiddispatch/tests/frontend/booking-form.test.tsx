import {
  render as renderComponent,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BookingForm } from "@/components/dispatch/booking-form";
import { api, ApiError } from "@/lib/api";
import { booking } from "./fixtures";
import { createQueryContext } from "./query-context";
function render(ui: React.ReactNode) {
  return renderComponent(ui, { wrapper: createQueryContext().wrapper });
}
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
    await waitFor(() =>
      expect(screen.getByLabelText("Patient name")).toHaveAttribute(
        "aria-invalid",
        "true",
      ),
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

it("focuses the first invalid field and clears its error after correction", async () => {
  render(<BookingForm onCreated={vi.fn()} />);
  const user = await openForm();
  await user.click(screen.getByRole("button", { name: "Create booking" }));
  await waitFor(() =>
    expect(screen.getByLabelText("Patient name")).toHaveFocus(),
  );
  await user.type(screen.getByLabelText("Patient name"), "Corrected Demo");
  await waitFor(() =>
    expect(screen.getByLabelText("Patient name")).toHaveAttribute(
      "aria-invalid",
      "false",
    ),
  );
});

it("rejects a cleared coordinate instead of treating it as zero", async () => {
  render(<BookingForm onCreated={vi.fn()} />);
  const user = await openForm();
  await fillForm(user);
  await user.clear(screen.getByLabelText(/latitude/i));
  await user.click(screen.getByRole("button", { name: "Create booking" }));
  expect(await screen.findByText("Enter a pickup latitude.")).toBeVisible();
  expect(api).not.toHaveBeenCalled();
});

it("disables edits and repeat submissions while the create request is pending", async () => {
  let resolve!: (value: typeof booking) => void;
  vi.mocked(api).mockReturnValue(
    new Promise((yes) => {
      resolve = yes;
    }),
  );
  const created = vi.fn();
  render(<BookingForm onCreated={created} />);
  const user = await openForm();
  await fillForm(user);
  const submit = screen.getByRole("button", { name: "Create booking" });
  await user.click(submit);
  await waitFor(() => expect(submit).toBeDisabled());
  expect(screen.getByLabelText("Patient name")).toBeDisabled();
  expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  await user.click(submit);
  expect(api).toHaveBeenCalledTimes(1);
  resolve(booking);
  await waitFor(() => expect(created).toHaveBeenCalledOnce());
});

it("sets preset coordinates and removes the preset label when coordinates are edited", async () => {
  vi.mocked(api).mockResolvedValue(booking);
  render(<BookingForm onCreated={vi.fn()} />);
  const user = await openForm();
  await fillForm(user);
  await user.click(screen.getByLabelText("Area", { exact: true }));
  await user.click(screen.getByRole("option", { name: "Jubilee Hills" }));
  expect(screen.getByLabelText(/latitude/i)).toHaveValue(17.4326);
  await user.clear(screen.getByLabelText(/longitude/i));
  await user.type(screen.getByLabelText(/longitude/i), "78.5");
  expect(screen.getByLabelText("Area or landmark (optional)")).toHaveValue("");
  await user.click(screen.getByRole("button", { name: "Create booking" }));
  await waitFor(() => expect(api).toHaveBeenCalledOnce());
  expect(
    JSON.parse(vi.mocked(api).mock.calls[0][1]?.body as string),
  ).toMatchObject({
    pickup: { latitude: 17.4326, longitude: 78.5 },
    pickupLabel: "",
  });
});

it("maps nested server errors and resets values and errors on reopening", async () => {
  vi.mocked(api).mockRejectedValue(
    new ApiError("Check the pickup.", [
      {
        field: "pickup.latitude",
        message: "Pickup is outside the service area",
      },
    ]),
  );
  render(<BookingForm onCreated={vi.fn()} />);
  const user = await openForm();
  await fillForm(user);
  await user.click(screen.getByRole("button", { name: "Create booking" }));
  expect(
    await screen.findByText("Pickup is outside the service area"),
  ).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  await user.click(screen.getByRole("button", { name: "New booking" }));
  expect(screen.getByLabelText("Patient name")).toHaveValue("");
  expect(screen.getByLabelText(/latitude/i)).toHaveValue(null);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(
    screen.queryByText("Pickup is outside the service area"),
  ).not.toBeInTheDocument();
});
