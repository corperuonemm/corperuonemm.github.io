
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
  Dumbbell,
  Users,
  Flame,
  PersonStanding,
  LayoutDashboard,
  ScrollText
} from "lucide-react";
import { cn } from '@/lib/utils';

// Import new sidebar components
import DesktopSidebar from '@/components/layout/DesktopSidebar';
import MobileSidebar from '@/components/layout/MobileSidebar';

interface LayoutShellProps {
  children: React.ReactNode;
  role: UserRoleType;
  logoHref: string;
}

// Define the structure for menu items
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

function LayoutShell({ children, role, logoHref }: LayoutShellProps) {
  const { setOpenMobile } = useSidebar();
  const pathname = usePathname();

  const menuConfig: MenuGroup[] = [
    {
      groupLabel: "Gestión",
      condition: (currentRole) => currentRole === 'manager',
      items: [
        { href: "/condominio", icon: LayoutDashboard, label: "Condominio", tooltip: "Condominio" },
      ]
    },
    {
      groupLabel: "Principal",
      items: [
        { href: "/mi-edificio", icon: Building2, label: "Mi Condominio", tooltip: "Mi Condominio" },
        { href: "/mis-recibos", icon: Receipt, label: "Mis Recibos", tooltip: "Mis Recibos" },
        { href: "/facturacion-agua", icon: Droplets, label: "Registro Contómetro", tooltip: "Registro Contómetro" },
        { href: "/facturacion-individual", icon: FileText, label: "Facturación Individual", tooltip: "Facturación Individual" },
        { href: "/recibo-usuario", icon: ScrollText, label: "Recibo Usuario", tooltip: "Recibo Usuario" },
        { href: "/otros-abonos", icon: CreditCard, label: "Proceso de facturación", tooltip: "Proceso de facturación" },
      ]
    },
    {
      groupLabel: "Reservas",
      items: [
        { href: "/gimnasio", icon: Dumbbell, label: "Gimnasio", tooltip: "Gimnasio" },
        { href: "/zona-sum", icon: Users, label: "Zona SUM", tooltip: "Zona SUM" },
        { href: "/zona-parrillas", icon: Flame, label: "Zona Parrillas", tooltip: "Zona Parrillas" },
        { href: "/yoga", icon: PersonStanding, label: "Yoga", tooltip: "Yoga" },
      ]
    }
  ];

  // Filter menu items based on role and condition
  const filteredMenuConfig = menuConfig.reduce((acc: MenuGroup[], group) => {
    if (group.condition === undefined || group.condition(role)) {
      acc.push({
        ...group,
        items: group.items, // Items within a group are not individually conditioned in this setup
      });
    }
    return acc;
  }, []);


  return (
    <>
      <DesktopSidebar
        logoHref={logoHref}
        menuConfig={filteredMenuConfig}
        currentPathname={pathname}
      />
      <MobileSidebar
        logoHref={logoHref}
        menuConfig={filteredMenuConfig}
        currentPathname={pathname}
        setOpenMobile={setOpenMobile}
      />

      {/* Main content area wrapper */}
      <div className={cn(
        "flex-1 flex flex-col w-full min-w-0"
      )}>
        <header className="sticky top-0 z-20 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 md:hidden print:hidden h-16">
          <div className="container flex h-full items-center justify-between px-4">
            <SidebarTrigger />
            <div className="flex-1 flex justify-center">
              <Link href={logoHref}>
                <KossliSoftLogo iconSize={28} textSize="text-xl" />
              </Link>
            </div>
            <div className="w-8"></div> {/* Spacer for balance */}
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
  const { role } = useAuth(); // AuthProvider ensures role is loaded before ProtectedRouteClient allows rendering

  let logoHref = "/mi-edificio"; // Default
  if (role === 'admin') {
    logoHref = '/admin-dashboard';
  } else if (role === 'manager') {
    logoHref = '/manager-dashboard';
  }

  return (
    <ProtectedRouteClient> {/* Gatekeeper using context from AuthProvider */}
      <SidebarProvider>
        <LayoutShell role={role} logoHref={logoHref}>
          {children}
        </LayoutShell>
      </SidebarProvider>
    </ProtectedRouteClient>
  );
}

