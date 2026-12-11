import { describe, expect, it } from "vitest";
import { distanceKm, rankAvailableAmbulances } from "@/lib/domain/assignment";
import type { Ambulance } from "@/lib/domain/types";
const pickup = { latitude: 17.4326, longitude: 78.4071 };
const near: Ambulance = {
  id: "a",
  vehicleNumber: "DEMO-1",
  type: "BLS",
  status: "available",
  ...pickup,
};
const far: Ambulance = { ...near, id: "b", type: "ALS", latitude: 17.4948 };

describe("ambulance selection", () => {
  it("chooses the nearest vehicle for normal bookings", () => {
    expect(rankAvailableAmbulances([far, near], pickup, "normal")[0]).toEqual(
      near,
    );
  });
  it("chooses the nearest vehicle for urgent bookings", () => {
    expect(rankAvailableAmbulances([far, near], pickup, "urgent")[0]).toEqual(
      near,
    );
  });
  it("prioritizes a free ALS for critical bookings even when a BLS is closer", () => {
    expect(rankAvailableAmbulances([near, far], pickup, "critical")[0]).toEqual(
      far,
    );
    expect(rankAvailableAmbulances([far, near], pickup, "critical")[0]).toEqual(
      far,
    );
  });
  it("chooses the nearest ALS among several ALS vehicles", () => {
    const closestAls = { ...near, id: "c", type: "ALS" as const };
    expect(
      rankAvailableAmbulances([near, far, closestAls], pickup, "critical")[0],
    ).toEqual(closestAls);
  });
  it("falls back to BLS when all ALS vehicles are busy", () => {
    expect(
      rankAvailableAmbulances(
        [near, { ...far, status: "busy" }],
        pickup,
        "critical",
      ),
    ).toEqual([near]);
  });
  it("does not choose busy vehicles", () => {
    expect(
      rankAvailableAmbulances([{ ...near, status: "busy" }], pickup, "normal"),
    ).toEqual([]);
  });
  it("returns no candidates for an empty fleet", () => {
    expect(rankAvailableAmbulances([], pickup, "normal")).toEqual([]);
  });
  it("uses a stable ID tie break without mutating the input", () => {
    const fleet = [{ ...near, id: "z" }, near];
    expect(
      rankAvailableAmbulances(fleet, pickup, "normal").map((item) => item.id),
    ).toEqual(["a", "z"]);
    expect(fleet[0].id).toBe("z");
  });
  it("calculates real distances in kilometres", () => {
    expect(
      distanceKm({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 1 }),
    ).toBeCloseTo(111.195, 2);
    expect(distanceKm(pickup, pickup)).toBe(0);
    expect(
      distanceKm(
        { latitude: 0, longitude: 0 },
        { latitude: 0, longitude: 180 },
      ),
    ).toBeCloseTo(20015.087, 2);
  });
});
