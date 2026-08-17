import { Providers } from "./components/providers";
import "./globals.css";
import { Lexend } from "next/font/google";
import MiddleWare from "./components/MiddleWare";
import ThemeProvider from "./components/ThemeProvider";

const lexend = Lexend({ subsets: ["latin"] });

export const metadata = {
  title: "PROSync - Smart Task Management",
  description: "AI-powered task management and HR automation platform",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        suppressHydrationWarning={true}
        cz-shortcut-listen="false"
        className={`theme-transition antialiased ${lexend.className}`}
      >
        <ThemeProvider>
          <Providers>
            <MiddleWare>{children}</MiddleWare>
          </Providers>
        </ThemeProvider>
      </body>
    </html>
  );
}
