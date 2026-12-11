import { describe, expect, it } from "vitest";
import { assertTransition, canCancel } from "@/lib/domain/status";
import { bookingStatuses } from "@/lib/domain/types";
import { AppError } from "@/lib/domain/errors";

const allowed = new Set([
  "requested:assigned",
  "assigned:en_route",
  "en_route:at_pickup",
  "at_pickup:to_hospital",
  "to_hospital:completed",
  "requested:cancelled",
  "assigned:cancelled",
  "en_route:cancelled",
  "at_pickup:cancelled",
]);
describe("booking state machine", () => {
  for (const from of bookingStatuses) {
    for (const to of bookingStatuses) {
      it(`${from} → ${to} is ${allowed.has(`${from}:${to}`) ? "allowed" : "rejected with 409"}`, () => {
        if (allowed.has(`${from}:${to}`))
          expect(() => assertTransition(from, to)).not.toThrow();
        else {
          try {
            assertTransition(from, to);
            expect.fail("Expected an invalid transition to fail");
          } catch (error) {
            expect(error).toBeInstanceOf(AppError);
            expect(error).toMatchObject({ status: 409 });
          }
        }
      });
    }
  }
  it.each(bookingStatuses)(
    "cancellation availability matches the state machine for %s",
    (status) => {
      expect(canCancel(status)).toBe(allowed.has(`${status}:cancelled`));
    },
  );
});
