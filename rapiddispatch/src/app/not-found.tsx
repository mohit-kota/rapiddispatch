import Link from "next/link";
export default function NotFound() {
  return (
    <main className="p-12">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <Link href="/" className="mt-4 inline-block text-red-600 underline">
        Back to dispatch
      </Link>
    </main>
  );
}
