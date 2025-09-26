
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
import type { Privileges } from '@/app/(authenticated)/manager-dashboard/page';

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
  const { loading: authLoading, role, privileges } = useAuth();

  if (authLoading) {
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

  // Filter menu based on role and privileges after loading is complete
  const filteredMenuConfig = menuConfig.reduce((acc: MenuGroup[], group) => {
    let groupVisible = group.condition === undefined || (role && group.condition(role));

    if (groupVisible) {
      const filteredItems = group.items.filter(item => {
        const itemVisibleByRole = item.condition === undefined || (role && item.condition(role));
        if (!itemVisibleByRole) return false;

        // Supervisor specific privilege check
        if (role === 'supervisor') {
          // Extract privilege ID from href, e.g., '/facturacion-agua' -> 'facturacion_agua'
          const privilegeId = item.href.substring(1).replace(/-/g, '_');
          // If a privilege is defined for this ID, the user must have 'view' permission.
          // If no privilege is defined at all for this ID, we deny access by default.
          return privileges?.[privilegeId]?.view === true;
        }

        return true; // Visible for other roles if their role condition passes
      });

      if (filteredItems.length > 0) {
        acc.push({ ...group, items: filteredItems });
      }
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
