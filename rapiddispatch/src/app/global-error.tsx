"use client";
export default function GlobalError({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          fontFamily: "Arial, sans-serif",
          padding: "4rem",
          textAlign: "center",
        }}
      >
        <h1>Dispatch could not load</h1>
        <p>Please try again. Your bookings are saved in the database.</p>
        <button onClick={retry}>Try again</button>
      </body>
    </html>
  );
}
