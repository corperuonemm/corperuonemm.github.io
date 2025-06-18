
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

interface MobileSidebarProps {
  logoHref: string;
  menuConfig: MenuGroup[];
  currentPathname: string;
  setOpenMobile: (open: boolean) => void;
}

const MobileSidebar: React.FC<MobileSidebarProps> = ({
  logoHref,
  menuConfig,
  currentPathname,
  setOpenMobile,
}) => {
  const { toast } = useToast(); // Initialize toast

  const handleItemClick = () => {
    setOpenMobile(false);
  };

  return (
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
        <SidebarMenu className="mb-2">
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={() => {
                toast({ title: "Buscar", description: "Funcionalidad de búsqueda próximamente." });
                handleItemClick(); // Close mobile sidebar
              }}
            >
              <Search />
              <span>Buscar</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <SidebarMenuItems
          menuConfig={menuConfig}
          currentPathname={currentPathname}
          onItemClick={handleItemClick}
        />
      </SidebarContent>
      <SidebarSeparator />
      <SidebarFooter className="p-3 mt-auto">
        <UserProfileButton />
      </SidebarFooter>
    </Sidebar>
  );
};

export default MobileSidebar;
