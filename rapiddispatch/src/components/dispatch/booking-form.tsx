"use client";

import { useState } from "react";
import { Loader2, MapPin, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api, ApiError } from "@/lib/api";
import { createBookingSchema } from "@/lib/domain/validation";
import type { Booking, Priority } from "@/lib/domain/types";

const locations = [
  { name: "Jubilee Hills", latitude: 17.4326, longitude: 78.4071 },
  { name: "Banjara Hills", latitude: 17.4156, longitude: 78.4347 },
  { name: "Gachibowli", latitude: 17.4401, longitude: 78.3489 },
  { name: "Madhapur", latitude: 17.4483, longitude: 78.3915 },
  { name: "Secunderabad", latitude: 17.4399, longitude: 78.4983 },
  { name: "Kondapur", latitude: 17.4622, longitude: 78.3568 },
];
export function BookingForm({
  onCreated,
}: {
  onCreated: (booking: Booking) => void;
}) {
  const [open, setOpen] = useState(false);
  const [priority, setPriority] = useState<Priority>("normal");
  const [location, setLocation] = useState("custom");
  const [coordinates, setCoordinates] = useState({
    latitude: "",
    longitude: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  function changeLocation(name: string) {
    setLocation(name);
    const selected = locations.find((item) => item.name === name);
    if (selected)
      setCoordinates({
        latitude: String(selected.latitude),
        longitude: String(selected.longitude),
      });
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = createBookingSchema.safeParse({
      patientName: form.get("patientName"),
      phone: form.get("phone"),
      destinationHospital: form.get("destinationHospital"),
      pickupLabel: location === "custom" ? form.get("pickupLabel") : location,
      pickup: {
        latitude: coordinates.latitude.trim()
          ? Number(coordinates.latitude)
          : undefined,
        longitude: coordinates.longitude.trim()
          ? Number(coordinates.longitude)
          : undefined,
      },
      priority,
    });
    setFailure("");
    if (!result.success) {
      setErrors(
        Object.fromEntries(
          result.error.issues.map((issue) => [
            issue.path.join("."),
            issue.message,
          ]),
        ),
      );
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const booking = await api<Booking>("/bookings", {
        method: "POST",
        body: JSON.stringify(result.data),
      });
      setOpen(false);
      onCreated(booking);
    } catch (error) {
      setFailure(
        error instanceof Error ? error.message : "Could not create booking.",
      );
      if (error instanceof ApiError)
        setErrors(
          Object.fromEntries(
            error.details.map((item) => [item.field, item.message]),
          ),
        );
    } finally {
      setBusy(false);
    }
  }
  function fieldError(name: string) {
    return errors[name] ? (
      <p id={`${name}-error`} className="mt-1.5 text-xs text-red-600">
        {errors[name]}
      </p>
    ) : null;
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (busy) return;
        setOpen(value);
        if (value) {
          setErrors({});
          setFailure("");
          setPriority("normal");
          setLocation("custom");
          setCoordinates({ latitude: "", longitude: "" });
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="outline"
          className="h-11 rounded-lg border-red-600 px-3 text-sm text-red-700 shadow-none hover:bg-red-50 hover:text-red-800 sm:px-4"
        >
          <Plus className="size-4" />
          New booking
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[540px]">
        <DialogHeader>
          <DialogTitle>Create a booking</DialogTitle>
          <DialogDescription>
            Enter the trip details. Use fictional patient information only.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="mt-2 space-y-5">
          {failure && (
            <p
              role="alert"
              className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
            >
              {failure}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="patientName">Patient name</Label>
              <Input
                id="patientName"
                name="patientName"
                placeholder="e.g. Asha Demo"
                maxLength={100}
                className="mt-2"
                aria-invalid={!!errors.patientName}
                aria-describedby="patientName-error"
                autoComplete="off"
              />
              {fieldError("patientName")}
            </div>
            <div>
              <Label htmlFor="phone">Phone number</Label>
              <Input
                id="phone"
                name="phone"
                type="tel"
                placeholder="+919000000000"
                className="mt-2"
                aria-invalid={!!errors.phone}
                aria-describedby="phone-error"
                autoComplete="off"
              />
              {fieldError("phone")}
            </div>
          </div>
          <div>
            <Label htmlFor="priority">Priority</Label>
            <Select
              value={priority}
              onValueChange={(value) => setPriority(value as Priority)}
            >
              <SelectTrigger id="priority" className="mt-2 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="critical">
                  Critical — immediate response
                </SelectItem>
                <SelectItem value="urgent">Urgent — prompt response</SelectItem>
                <SelectItem value="normal">
                  Normal — scheduled response
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="rounded-xl border bg-stone-50/70 p-4">
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold">
              <MapPin className="size-4 text-red-600" />
              Pickup location
            </div>
            <Label htmlFor="pickupArea">Area</Label>
            <Select value={location} onValueChange={changeLocation}>
              <SelectTrigger id="pickupArea" className="mt-2 w-full bg-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="custom">
                  Enter coordinates manually
                </SelectItem>
                {locations.map((item) => (
                  <SelectItem key={item.name} value={item.name}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {location === "custom" && (
              <div className="mt-3">
                <Label htmlFor="pickupLabel">Area or landmark (optional)</Label>
                <Input
                  id="pickupLabel"
                  name="pickupLabel"
                  placeholder="e.g. Near Jubilee Hills check post"
                  className="mt-2 bg-white"
                  maxLength={150}
                />
              </div>
            )}
            <div className="mt-3 grid grid-cols-2 gap-3">
              {(["latitude", "longitude"] as const).map((key) => (
                <div key={key}>
                  <Label htmlFor={key} className="capitalize">
                    {key}
                  </Label>
                  <Input
                    id={key}
                    type="number"
                    step="any"
                    value={coordinates[key]}
                    onChange={(event) => {
                      setLocation("custom");
                      setCoordinates({
                        ...coordinates,
                        [key]: event.target.value,
                      });
                    }}
                    placeholder={key === "latitude" ? "17.4326" : "78.4071"}
                    className="mt-2 bg-white"
                    aria-invalid={!!errors[`pickup.${key}`]}
                    aria-describedby={`pickup.${key}-error`}
                  />
                  {fieldError(`pickup.${key}`)}
                </div>
              ))}
            </div>
          </div>
          <div>
            <Label htmlFor="destinationHospital">Destination hospital</Label>
            <Input
              id="destinationHospital"
              name="destinationHospital"
              placeholder="e.g. Apollo Hospital, Jubilee Hills"
              className="mt-2"
              maxLength={150}
              aria-invalid={!!errors.destinationHospital}
              aria-describedby="destinationHospital-error"
            />
            {fieldError("destinationHospital")}
          </div>
          <div className="flex justify-end gap-2 border-t pt-4">
            <Button
              variant="outline"
              type="button"
              onClick={() => setOpen(false)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="size-4 animate-spin" />}Create
              booking
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
