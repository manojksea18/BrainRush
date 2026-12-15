import { Suspense } from "react";
import { JetBrains_Mono, Press_Start_2P } from "next/font/google";
import "./globals.css";
import { NepalBackdrop } from "@/components/nepal-backdrop";
import { SkyClock } from "@/components/sky-clock";

const body = JetBrains_Mono({ variable: "--font-body", subsets: ["latin"] });
const pixel = Press_Start_2P({ variable: "--font-pixel", subsets: ["latin"], weight: "400" });

export const metadata = {
  title: "BrainRush — Think. Guess. Learn. Repeat.",
  description: "Knowledge games, IQ-style puzzles and live challenges that grow every day.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`dark ${body.variable} ${pixel.variable} h-full antialiased`}>
      <body className="crt legible min-h-full flex flex-col bg-background text-foreground">
        <Suspense fallback={null}><NepalBackdrop /></Suspense>
        <SkyClock />
        {children}
      </body>
    </html>
  );
}
