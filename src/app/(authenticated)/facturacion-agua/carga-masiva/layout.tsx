
import * as React from 'react';

// This layout intentionally does not use the main AuthenticatedLayout
// to provide a full-screen experience without the sidebar.
export default function CargaMasivaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen w-full flex flex-col bg-background">
        {/* The background is transparent, so it will inherit from the RootLayout's body style */}
        {children}
    </div>
  );
}
