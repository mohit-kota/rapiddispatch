"use client";
import { Button } from "@/components/ui/button";
export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8">
      <h1 className="text-xl font-semibold">Dispatch could not load</h1>
      <p className="text-sm text-stone-500">
        Please try again. Your bookings are saved in the database.
      </p>
      <Button onClick={retry}>Try again</Button>
    </main>
  );
}
