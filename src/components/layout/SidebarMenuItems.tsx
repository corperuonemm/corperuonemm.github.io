
"use client";
import React from 'react';
import Link from "next/link";
import {
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarGroupLabel,
  SidebarSeparator,
  SidebarMenuSkeleton, // Import skeleton
} from "@/components/ui/sidebar";
import type { MenuGroup } from '@/app/(authenticated)/layout';
import { useAuth } from '@/hooks/useAuth'; // Import useAuth

interface SidebarMenuItemsProps {
  menuConfig: MenuGroup[];
  currentPathname: string;
  onItemClick?: () => void;
}

const SidebarMenuItems: React.FC<SidebarMenuItemsProps> = ({
  menuConfig,
  currentPathname,
  onItemClick,
}) => {
  const { loading: authLoading, role } = useAuth(); // Get loading state and role

  if (authLoading) {
    // Render skeleton loaders based on a typical menu structure
    // Adjust the number of skeletons to match your menu approximately
    return (
      <>
        <SidebarMenu className="space-y-1">
          <SidebarGroupLabel className="group-data-[state=collapsed]:opacity-100 group-data-[state=collapsed]:text-center group-data-[state=collapsed]:mx-auto group-data-[state=collapsed]:my-1 group-data-[state=collapsed]:text-xs">
            <div className="w-12 h-3 bg-muted animate-pulse rounded group-data-[state=expanded]:hidden" />
            <div className="w-16 h-4 bg-muted animate-pulse rounded group-data-[state=collapsed]:hidden" />
          </SidebarGroupLabel>
          <SidebarMenuSkeleton />
          <SidebarMenuSkeleton showIcon={false} />
        </SidebarMenu>
        <SidebarSeparator className="my-4" />
        <SidebarMenu className="space-y-1">
           <SidebarGroupLabel className="group-data-[state=collapsed]:opacity-100 group-data-[state=collapsed]:text-center group-data-[state=collapsed]:mx-auto group-data-[state=collapsed]:my-1 group-data-[state=collapsed]:text-xs">
            <div className="w-12 h-3 bg-muted animate-pulse rounded group-data-[state=expanded]:hidden" />
            <div className="w-20 h-4 bg-muted animate-pulse rounded group-data-[state=collapsed]:hidden" />
          </SidebarGroupLabel>
          <SidebarMenuSkeleton />
          <SidebarMenuSkeleton />
          <SidebarMenuSkeleton />
        </SidebarMenu>
      </>
    );
  }

  // Filter menu based on role after loading is complete
  const filteredMenuConfig = menuConfig.reduce((acc: MenuGroup[], group) => {
    if (group.condition === undefined || (role && group.condition(role))) {
      acc.push({
        ...group,
        items: group.items,
      });
    }
    return acc;
  }, []);


  return (
    <>
      {filteredMenuConfig.map((group, groupIndex) => (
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
                  tooltip={ onItemClick ? undefined : { content: item.tooltip, side: "right", align: "center" }}
                  onClick={onItemClick}
                >
                  <Link href={item.href}>
                    <item.icon />
                    <span>{item.label}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
          {groupIndex < filteredMenuConfig.length - 1 && <SidebarSeparator className="my-4" />}
        </React.Fragment>
      ))}
    </>
  );
};

export default SidebarMenuItems;
