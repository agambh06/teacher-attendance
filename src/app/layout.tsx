import "@mantine/core/styles.css";
import "./globals.css";
import { AppProviders } from "@/app/providers";
import { appStrings } from "@/features/requests/strings";

export const metadata = {
  title: appStrings.title,
  description: appStrings.subtitle,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="he" dir="rtl">
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
