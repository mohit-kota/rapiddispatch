import type { Metadata } from "next";
import { Toaster } from "sonner";
import { QueryProvider } from "@/components/query-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "RapidDispatch | RED.Health",
  description:
    "Hyderabad ambulance booking and dispatch. RED.Health take-home assignment with fictional demo data.",
  robots: { index: false, follow: false },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <QueryProvider>{children}</QueryProvider>
        <Toaster richColors position="bottom-right" closeButton />
      </body>
    </html>
  );
}
