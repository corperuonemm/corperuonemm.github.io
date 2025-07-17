"use client";

import type React from 'react';

// This is a minimal layout that doesn't include the main application sidebar or header.
// It's used to provide a full-screen experience for the mass upload page.
export default function CargaMasivaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {children}
    </div>
  );
}
