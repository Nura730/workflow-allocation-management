import type { Metadata } from "next";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

export const metadata: Metadata = {
  title: "WorkFlow — Work Allocation & Workforce Management",
  description:
    "Centralized enterprise work allocation, task tracking, Google Drive submission, and approval management platform.",
};

const themeInitScript = `
(function() {
  try {
    var stored = window.localStorage.getItem("wf_theme");
    var prefersDark = stored === "dark" || (!stored && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", prefersDark);
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground font-sans selection:bg-primary/15 selection:text-foreground">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
