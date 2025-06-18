
"use client";
import React from 'react';
import Link from "next/link";
import { SidebarProvider, useSidebar, SidebarTrigger } from "@/components/ui/sidebar";
import KossliSoftLogo from "@/components/KossliSoftLogo";
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { useAuth, type UserRoleType } from "@/hooks/useAuth";
import { usePathname } from 'next/navigation';
import {
  Building2,
  Receipt,
  Droplets,
  FileText,
  CreditCard,
  Users,
  LayoutDashboard,
  ScrollText,
  CalendarDays 
} from "lucide-react";
import { cn } from '@/lib/utils';

import DesktopSidebar from '@/components/layout/DesktopSidebar';
import MobileSidebar from '@/components/layout/MobileSidebar';

interface LayoutShellProps {
  children: React.ReactNode;
  logoHref: string;
}

export interface MenuItem {
  href: string;
  icon: React.ElementType;
  label: string;
  tooltip: string;
}

export interface MenuGroup {
  groupLabel?: string;
  condition?: (role: UserRoleType) => boolean;
  items: MenuItem[];
}

function LayoutShell({ children, logoHref }: LayoutShellProps) {
  const { setOpenMobile } = useSidebar();
  const pathname = usePathname();
  const { role, loading: authLoading } = useAuth();

  const menuConfig: MenuGroup[] = [
    {
      groupLabel: "Gestión",
      condition: (currentRole) => currentRole === 'gerente', // Updated role
      items: [
        { href: "/condominio", icon: LayoutDashboard, label: "Condominio", tooltip: "Condominio" },
      ]
    },
    {
      groupLabel: "Principal",
      items: [
        { href: "/mi-edificio", icon: CalendarDays, label: "Fecha Facturación", tooltip: "Fecha Facturación" },
        { href: "/facturacion-agua", icon: Droplets, label: "Registro Contómetro", tooltip: "Registro Contómetro" },
        { href: "/facturacion-individual", icon: FileText, label: "Facturación Individual", tooltip: "Facturación Individual" },
        { href: "/recibo-usuario", icon: ScrollText, label: "Recibo Usuario", tooltip: "Recibo Usuario" },
        { href: "/otros-abonos", icon: CreditCard, label: "Proceso de facturación", tooltip: "Proceso de facturación" },
        { href: "/mis-recibos", icon: Receipt, label: "Pago Recibos", tooltip: "Mis Recibos" },
      ]
    },
    {
      groupLabel: "Otros",
      items: [
        { href: "/zona-sum", icon: Users, label: "Reservas", tooltip: "Reservas" },
      ]
    }
  ];

  return (
    <>
      <DesktopSidebar
        logoHref={logoHref}
        menuConfig={menuConfig}
        currentPathname={pathname}
      />
      <MobileSidebar
        logoHref={logoHref}
        menuConfig={menuConfig}
        currentPathname={pathname}
        setOpenMobile={setOpenMobile}
      />

      <div className={cn(
        "flex-1 flex flex-col w-full min-w-0"
      )}>
        <header className="sticky top-0 z-20 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 md:hidden print:hidden h-16">
          <div className="container flex h-full items-center justify-between px-4">
            <SidebarTrigger />
            <div className="flex-1 flex justify-center">
              <Link href={logoHref}>
                <KossliSoftLogo textSize="text-xl" />
              </Link>
            </div>
            <div className="w-8"></div>
          </div>
        </header>
        <main
          className={cn(
            "flex-1 container mx-auto px-4 sm:px-6 lg:px-8 py-8 print:p-0 print:bg-transparent"
          )}
          style={{
            backgroundColor: 'hsl(var(--background))',
            color: 'hsl(var(--foreground))'
          }}
        >
          {children}
        </main>
      </div>
    </>
  );
}

export default function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  const { role, loading: authLoading } = useAuth();
  let logoHref = "/mi-edificio"; // Default for most users

  if (!authLoading) {
    switch (role) {
      case 'administrador':
        logoHref = '/admin-dashboard';
        break;
      case 'gerente':
        logoHref = '/manager-dashboard';
        break;
      case 'supervisor':
      case 'agente_lecturas':
      case 'propietario':
        logoHref = '/mi-edificio'; // Or a specific dashboard if they have one
        break;
      default:
        logoHref = '/mi-edificio'; // Fallback
    }
  }
  
  return (
    <ProtectedRouteClient>
      <SidebarProvider>
        <LayoutShell logoHref={logoHref}>
          {children}
        </LayoutShell>
      </SidebarProvider>
    </ProtectedRouteClient>
  );
}
