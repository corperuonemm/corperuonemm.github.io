
"use client";
import React from 'react';
import Link from "next/link";
import {
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarGroupLabel,
  SidebarSeparator,
} from "@/components/ui/sidebar";
import type { MenuGroup } from '@/app/(authenticated)/layout'; // Assuming types are exported from layout

interface SidebarMenuItemsProps {
  menuConfig: MenuGroup[];
  currentPathname: string;
  onItemClick?: () => void; // For mobile to close sidebar
}

const SidebarMenuItems: React.FC<SidebarMenuItemsProps> = ({
  menuConfig,
  currentPathname,
  onItemClick,
}) => {
  return (
    <>
      {menuConfig.map((group, groupIndex) => (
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
                  isActive={currentPathname === item.href}
                  tooltip={ onItemClick ? undefined : { content: item.tooltip, side: "right", align: "center" }} // Only show tooltip on desktop
                  onClick={onItemClick} // Close mobile sidebar on item click
                >
                  <Link href={item.href}>
                    <item.icon />
                    <span>{item.label}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
          {groupIndex < menuConfig.length - 1 && <SidebarSeparator className="my-4" />}
        </React.Fragment>
      ))}
    </>
  );
};

export default SidebarMenuItems;
