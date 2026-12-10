"use client";

import { MantineProvider } from "@mantine/core";

export function AppProviders({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <MantineProvider theme={{ primaryColor: "blue" }}>
      {children}
    </MantineProvider>
  );
}
