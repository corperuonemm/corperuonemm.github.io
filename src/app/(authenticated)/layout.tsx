
import React from 'react';
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import AuthenticatedLayoutShell from '@/components/layout/AuthenticatedLayoutShell';
import { SidebarProvider } from "@/components/ui/sidebar";

export default function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ProtectedRouteClient>
      <SidebarProvider>
        <AuthenticatedLayoutShell>
          {children}
        </AuthenticatedLayoutShell>
      </SidebarProvider>
    </ProtectedRouteClient>
  );
}
