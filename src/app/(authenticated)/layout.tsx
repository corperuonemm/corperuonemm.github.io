
"use client";
import React from 'react';
import Link from "next/link";
import { SidebarProvider, Sidebar, SidebarHeader, SidebarContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarGroupLabel, SidebarSeparator, SidebarFooter, useSidebar, SidebarTrigger } from "@/components/ui/sidebar";
import KossliSoftLogo from "@/components/KossliSoftLogo";
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import UserProfileButton from "@/components/auth/UserProfileButton";
// ThemeToggle ya no es necesario aquí directamente si se maneja en UserProfileButton
// import { ThemeToggle } from "@/components/ThemeToggle"; 
import { useAuth, type UserRoleType } from "@/hooks/useAuth";
import { usePathname } from 'next/navigation'; 
import {
  Building2,
  Receipt,
  Landmark, // Icono de Banco que se va a eliminar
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

interface LayoutShellProps {
  children: React.ReactNode;
  role: UserRoleType;
  logoHref: string;
}

function LayoutShell({ children, role, logoHref }: LayoutShellProps) {
  const { setOpenMobile, isMobile: sidebarIsMobile, state: sidebarState } = useSidebar();
  const pathname = usePathname(); 

  const menuItems = [
    {
      groupLabel: "Gestión",
      condition: role === 'manager',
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

  return (
    <>
      {/* Desktop Sidebar */}
      <Sidebar side="left" collapsible="icon" className="border-r hidden md:flex print:hidden">
        <SidebarHeader className="p-3 h-16 flex group-data-[state=expanded]:justify-start group-data-[state=collapsed]:justify-center">
          <Link href={logoHref} className="flex-shrink-0 group-data-[state=expanded]:ml-2">
            <KossliSoftLogo iconSize={28} textSize="text-xl" className="group-data-[state=collapsed]:[&>span]:hidden" />
          </Link>
        </SidebarHeader>

        <div className="px-3 pt-1 pb-3 flex group-data-[state=expanded]:justify-start group-data-[state=collapsed]:justify-center">
         {!sidebarIsMobile && <SidebarTrigger className="group-data-[state=expanded]:ml-2" />}
        </div>
        <SidebarSeparator />

        <SidebarContent className="p-3">
          {menuItems.map((group, groupIndex) => (
            (group.condition === undefined || group.condition) && (
              <React.Fragment key={group.groupLabel || `group-${groupIndex}`}>
                <SidebarMenu className="space-y-1">
                  {group.groupLabel && (
                    <SidebarGroupLabel className="group-data-[state=collapsed]:opacity-100 group-data-[state=collapsed]:text-center group-data-[state=collapsed]:mx-auto group-data-[state=collapsed]:my-1 group-data-[state=collapsed]:text-xs">
                      {group.groupLabel}
                    </SidebarGroupLabel>
                  )}
                  {group.items.map(item => (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        asChild
                        isActive={pathname === item.href}
                        tooltip={{ content: item.tooltip, side: "right", align: "center" }}
                      >
                        <Link href={item.href}>
                          <item.icon />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
                {groupIndex < menuItems.filter(g => g.condition === undefined || g.condition).length -1 && <SidebarSeparator className="my-4" />}
              </React.Fragment>
            )
          ))}
        </SidebarContent>
        <SidebarSeparator />
        <SidebarFooter className="p-3 mt-auto">
           <UserProfileButton />
        </SidebarFooter>
      </Sidebar>

      {/* Mobile Sidebar (Offcanvas) */}
       <Sidebar side="left" collapsible="offcanvas" className="md:hidden print:hidden">
         <SidebarHeader className="flex items-center justify-between p-3 h-16">
          <Link href={logoHref}>
            <KossliSoftLogo iconSize={28} textSize="text-xl" />
          </Link>
          <div className="grow" />
          <SidebarTrigger asSheetPrimitiveTrigger={true} />
        </SidebarHeader>
        <SidebarSeparator />
        <SidebarContent className="p-3">
          {menuItems.map((group, groupIndex) => (
             (group.condition === undefined || group.condition) && (
              <React.Fragment key={`mobile-${group.groupLabel || groupIndex}`}>
                <SidebarMenu className="space-y-1">
                  {group.groupLabel && <SidebarGroupLabel>{group.groupLabel}</SidebarGroupLabel>}
                  {group.items.map(item => (
                    <SidebarMenuItem key={`mobile-${item.href}`}>
                      <SidebarMenuButton
                        asChild
                        isActive={pathname === item.href}
                        onClick={() => setOpenMobile(false)}
                      >
                        <Link href={item.href}>
                          <item.icon />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
                {groupIndex < menuItems.filter(g => g.condition === undefined || g.condition).length - 1 && <SidebarSeparator className="my-4" />}
              </React.Fragment>
            )
          ))}
        </SidebarContent>
        <SidebarSeparator />
        <SidebarFooter className="p-3 mt-auto">
           <UserProfileButton />
        </SidebarFooter>
      </Sidebar>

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
  const { role } = useAuth();

  let logoHref = "/mi-edificio"; // Default to "Mi Condominio"
  if (role === 'admin') {
    logoHref = '/admin-dashboard';
  } else if (role === 'manager') {
    logoHref = '/manager-dashboard';
  }

  return (
    <ProtectedRouteClient>
      <SidebarProvider>
        <LayoutShell role={role} logoHref={logoHref}>
          {children}
        </LayoutShell>
      </SidebarProvider>
    </ProtectedRouteClient>
  );
}
