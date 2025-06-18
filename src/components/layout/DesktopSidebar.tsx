
"use client";
import React from 'react';
import Link from "next/link";
import { Search } from "lucide-react"; // Import Search icon
import {
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarSeparator,
  SidebarFooter,
  useSidebar,
  SidebarTrigger,
  SidebarMenu,      // Import SidebarMenu
  SidebarMenuItem,  // Import SidebarMenuItem
  SidebarMenuButton // Import SidebarMenuButton
} from "@/components/ui/sidebar";
import KossliSoftLogo from "@/components/KossliSoftLogo";
import UserProfileButton from "@/components/auth/UserProfileButton";
import SidebarMenuItems from './SidebarMenuItems';
import type { MenuGroup } from '@/app/(authenticated)/layout';
import { useToast } from '@/hooks/use-toast'; // Import useToast

interface DesktopSidebarProps {
  logoHref: string;
  menuConfig: MenuGroup[];
  currentPathname: string;
}

const DesktopSidebar: React.FC<DesktopSidebarProps> = ({
  logoHref,
  menuConfig,
  currentPathname,
}) => {
  const { isMobile: sidebarIsMobile } = useSidebar();
  const { toast } = useToast(); // Initialize toast

  return (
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
        <SidebarMenu className="mb-2">
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={() => toast({ title: "Buscar", description: "Funcionalidad de búsqueda próximamente." })}
              tooltip={{ content: "Buscar en la aplicación", side: "right", align: "center" }}
            >
              <Search />
              <span>Buscar</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <SidebarMenuItems menuConfig={menuConfig} currentPathname={currentPathname} />
      </SidebarContent>
      <SidebarSeparator />
      <SidebarFooter className="p-3 mt-auto">
        <UserProfileButton />
      </SidebarFooter>
    </Sidebar>
  );
};

export default DesktopSidebar;
