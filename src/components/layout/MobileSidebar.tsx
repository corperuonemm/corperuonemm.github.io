
"use client";
import React from 'react';
import Link from "next/link";
import { Search } from "lucide-react";
import {
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarSeparator,
  SidebarFooter,
  SidebarTrigger,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton
} from "@/components/ui/sidebar";
import KossliSoftLogo from "@/components/KossliSoftLogo";
import UserProfileButton from "@/components/auth/UserProfileButton";
import SidebarMenuItems from './SidebarMenuItems';
import type { MenuGroup } from '@/app/(authenticated)/layout';

interface MobileSidebarProps {
  logoHref: string;
  menuConfig: MenuGroup[];
  currentPathname: string;
  setOpenMobile: (open: boolean) => void;
  onSearchClick: () => void; 
}

const MobileSidebar: React.FC<MobileSidebarProps> = ({
  logoHref,
  menuConfig,
  currentPathname,
  setOpenMobile,
  onSearchClick,
}) => {

  const handleSearchAndItemClick = () => {
    onSearchClick();
    setOpenMobile(false); 
  };

  const handleMenuItemClick = () => {
    setOpenMobile(false);
  };

  return (
    <Sidebar side="left" collapsible="offcanvas" className="md:hidden print:hidden">
      <SidebarHeader className="flex items-center justify-between p-3 h-16">
        <Link href={logoHref} onClick={handleMenuItemClick}>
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
              onClick={handleSearchAndItemClick}
            >
              <Search />
              <span>Buscar</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <SidebarMenuItems
          menuConfig={menuConfig}
          currentPathname={currentPathname}
          onItemClick={handleMenuItemClick}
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
