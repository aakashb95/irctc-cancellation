import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

const description =
  "Enter your PNR or upload your e-ticket to see how much refund you get if you cancel your IRCTC train ticket, and the last time to cancel before charges go up. Free, no login.";

export const metadata: Metadata = {
  metadataBase: new URL("https://irctc-cancellation.vercel.app"),
  title: "IRCTC Cancellation Calculator: Train Ticket Refund by PNR",
  description,
  keywords: ["IRCTC cancellation charges", "IRCTC refund calculator", "train ticket cancellation", "PNR refund", "waiting list refund", "Tatkal cancellation"],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "IRCTC Cancellation Calculator",
    title: "How much do I get back if I cancel my train ticket?",
    description: "Enter your PNR. See your refund, and the last time to cancel before charges go up.",
    locale: "en_IN",
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={inter.className}>{children}</body>
    </html>
  );
}
