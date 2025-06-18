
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
  CalendarDays,
  BookCopy,
  Store,
  Briefcase, 
  UserCog as AdminIcon, 
  Eye as SupervisorIcon, 
  User as AgentIcon, 
  Home,
  // TestTube, // No longer needed as /prueba is removed
  Settings2,
} from "lucide-react";
import { cn } from '@/lib/utils';

import DesktopSidebar from '@/components/layout/DesktopSidebar';
import MobileSidebar from '@/components/layout/MobileSidebar';
import SearchDialog from '@/components/search/SearchDialog'; 

interface LayoutShellProps {
  children: React.ReactNode;
  logoHref: string;
}

export interface MenuItem {
  href: string;
  icon: React.ElementType;
  label: string;
  tooltip: string;
  condition?: (role: UserRoleType) => boolean;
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
  const [isSearchDialogOpen, setIsSearchDialogOpen] = React.useState(false);

  const menuConfig: MenuGroup[] = [
    {
      groupLabel: "Navegación Principal",
      items: [
        { 
          href: "/manager-dashboard", icon: Briefcase, label: "Central Operaciones", tooltip: "Panel de Gerencia/Supervisión",
          condition: (currentRole) => currentRole === 'gerente' || currentRole === 'supervisor'
        },
      ]
    },
    {
      groupLabel: "Gestión",
      condition: (currentRole) => currentRole === 'gerente' || currentRole === 'supervisor',
      items: [
        { href: "/condominio", icon: LayoutDashboard, label: "Condominio", tooltip: "Gestión de Condominios y Estructura" },
      ]
    },
    {
      groupLabel: "Principal",
      items: [
        { 
          href: "/mi-edificio", icon: CalendarDays, label: "Fecha Facturación", tooltip: "Configurar Ciclo de Facturación",
          condition: (currentRole) => ['gerente', 'supervisor', 'administrador'].includes(currentRole as string)
        },
        { 
          href: "/facturacion-agua", icon: Droplets, label: "Registro Contómetro", tooltip: "Registrar Lecturas de Agua",
          condition: (currentRole) => ['gerente', 'supervisor', 'administrador', 'agente_lecturas'].includes(currentRole as string)
        },
        { 
          href: "/facturacion-individual", icon: FileText, label: "Facturación Individual", tooltip: "Gestionar Conceptos de Gasto",
          condition: (currentRole) => ['gerente', 'supervisor', 'administrador'].includes(currentRole as string)
        },
        { 
          href: "/recibo-usuario", icon: ScrollText, label: "Recibo Usuario", tooltip: "Visualizar y Descargar Recibos",
          condition: (currentRole) => currentRole !== 'pending_approval' && currentRole !== 'rejected' && currentRole !== null
        },
        { 
          href: "/otros-abonos", icon: CreditCard, label: "Proceso de Facturación", tooltip: "Emitir Recibos Generales (Cierre Mes)",
          condition: (currentRole) => ['gerente', 'supervisor', 'administrador'].includes(currentRole as string)
        },
        { 
          href: "/mis-recibos", icon: Receipt, label: "Pago Recibos", tooltip: "Ver y Pagar Mis Recibos",
          condition: (currentRole) => currentRole !== 'pending_approval' && currentRole !== 'rejected' && currentRole !== null
        },
      ]
    },
    {
      groupLabel: "Servicios Adicionales",
      condition: (currentRole) => ['gerente', 'supervisor', 'administrador'].includes(currentRole as string),
      items: [
        {
          href: "/contable",
          icon: BookCopy,
          label: "Contable",
          tooltip: "Gestión Contable y Estado Económico",
          condition: (currentRole) => ['gerente', 'supervisor', 'administrador'].includes(currentRole as string)
        },
        {
          href: "/alquiler-locales",
          icon: Store,
          label: "Alquiler Locales",
          tooltip: "Gestión de Alquiler de Locales Comerciales",
          condition: (currentRole) => ['gerente', 'supervisor', 'administrador'].includes(currentRole as string)
        }
      ]
    },
    {
      groupLabel: "Otros",
      items: [
        { 
          href: "/zona-sum", icon: Users, label: "Reservas", tooltip: "Reservar Áreas Comunes (SUM)",
          condition: (currentRole) => currentRole !== 'pending_approval' && currentRole !== 'rejected' && currentRole !== null
        },
        // { // Página de prueba eliminada
        //   href: "/prueba", icon: TestTube, label: "Página Prueba", tooltip: "Página de Pruebas",
        //   condition: (currentRole) => currentRole !== 'pending_approval' && currentRole !== 'rejected' && currentRole !== null
        // },
      ]
    },
    {
        groupLabel: "Paneles de Control",
        condition: (currentRole) => currentRole === 'administrador', // Show group only if admin
        items: [
            { 
              href: "/admin-dashboard", icon: AdminIcon, label: "Panel Admin", tooltip: "Panel de Administración",
              condition: (currentRole) => currentRole === 'administrador' // Item condition
            },
        ]
    }
  ];

  const finalMenuConfig = menuConfig.reduce((acc: MenuGroup[], group) => {
    if (group.condition === undefined || (role && group.condition(role))) {
      const filteredItems = group.items.filter(item => item.condition === undefined || (role && item.condition(role)));
      if (filteredItems.length > 0) {
        acc.push({ ...group, items: filteredItems });
      }
    }
    return acc;
  }, []);


  return (
    <>
      <DesktopSidebar
        logoHref={logoHref}
        menuConfig={finalMenuConfig}
        currentPathname={pathname}
        onSearchClick={() => setIsSearchDialogOpen(true)}
      />
      <MobileSidebar
        logoHref={logoHref}
        menuConfig={finalMenuConfig}
        currentPathname={pathname}
        setOpenMobile={setOpenMobile}
        onSearchClick={() => setIsSearchDialogOpen(true)}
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
      <SearchDialog open={isSearchDialogOpen} onOpenChange={setIsSearchDialogOpen} />
    </>
  );
}

export default function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  const { role, loading: authLoading } = useAuth();
  let logoHref = "/mi-edificio"; 

  if (!authLoading) {
    switch (role) {
      case 'administrador':
        logoHref = '/admin-dashboard';
        break;
      case 'gerente':
      case 'supervisor':
        logoHref = '/manager-dashboard';
        break;
      case 'agente_lecturas':
        logoHref = '/facturacion-agua';
        break;
      case 'propietario':
      default:
        logoHref = '/mi-edificio';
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

