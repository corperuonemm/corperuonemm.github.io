
"use client";
import * as React from 'react';
import { useAuth, type UserRoleType } from "@/hooks/useAuth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { LogOut, UserCircle, Settings, PanelLeft } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useSidebar, SidebarMenuSkeleton } from "@/components/ui/sidebar"; 
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog";
import { usePalette } from '@/contexts/PaletteContext';
import PaletteSelector from "@/components/settings/PaletteSelector";
import SidebarWidthSettings from "@/components/settings/SidebarWidthSettings";
import ReciboLogoUploader from "@/components/settings/ReciboLogoUploader";
import { Skeleton } from '@/components/ui/skeleton'; 
import { cn } from "@/lib/utils";

export default function UserProfileButton() {
  const { user, signOutUser, role, loading: authLoading } = useAuth(); 
  const { state: sidebarState, expandedWidth, setExpandedWidth, collapsedWidth, setCollapsedWidth } = useSidebar();
  const { selectedPaletteId, setSelectedPaletteId, availablePalettes } = usePalette();
  const [isSettingsOpen, setIsSettingsOpen] = React.useState(false);

  const parseWidthToPx = (widthStr: string | undefined, defaultPx: number): number => {
    if (!widthStr) return defaultPx;
    if (widthStr.endsWith('rem')) return parseFloat(widthStr) * 16;
    if (widthStr.endsWith('px')) return parseInt(widthStr, 10);
    return defaultPx;
  };

  const [tempExpandedWidthPx, setTempExpandedWidthPx] = React.useState<number>(parseWidthToPx(expandedWidth, 230));
  const [tempCollapsedWidthPx, setTempCollapsedWidthPx] = React.useState<number>(parseWidthToPx(collapsedWidth, 76));

  React.useEffect(() => {
    if (isSettingsOpen) {
      setTempExpandedWidthPx(parseWidthToPx(expandedWidth, 230));
      setTempCollapsedWidthPx(parseWidthToPx(collapsedWidth, 76));
    }
  }, [expandedWidth, collapsedWidth, isSettingsOpen]);

  const pxToRem = (px: number): string => `${(px / 16).toFixed(2)}rem`;

  const getInitials = (email: string | null | undefined, displayName?: string | null): string => {
    if (displayName) return displayName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0,2);
    if (!email) return '';
    const namePart = email.split('@')[0];
    if (namePart.includes('.')) return namePart.split('.').map(p => p.charAt(0)).join('').toUpperCase().slice(0, 2);
    if (namePart.includes('_')) return namePart.split('_').map(p => p.charAt(0)).join('').toUpperCase().slice(0, 2);
    if (namePart.length > 1) return namePart.substring(0, 2).toUpperCase();
    return namePart.toUpperCase();
  };

  const displayUsername = user?.displayName || (user?.email ? user.email.split('@')[0] : 'Usuario');

  const getRoleDisplayName = (userRole: UserRoleType): string => {
    switch (userRole) {
      case 'gerente': return 'Gerente';
      case 'supervisor': return 'Supervisor';
      case 'administrador': return 'Administrador';
      case 'agente_lecturas': return 'Agente de Lecturas';
      case 'propietario': return 'Propietario';
      case 'pending_approval': return 'Pendiente Aprobación';
      case 'rejected': return 'Rechazado';
      default: return 'Usuario';
    }
  }

  const handleApplySettings = () => {
    setExpandedWidth(pxToRem(tempExpandedWidthPx));
    setCollapsedWidth(pxToRem(tempCollapsedWidthPx));
    setIsSettingsOpen(false);
  };

  if (authLoading) {
    return (
      <div className="flex flex-col items-center w-full gap-3">
        <div className="flex items-center gap-2 w-full p-1 rounded-md">
          <Skeleton className="h-9 w-9 rounded-full" />
          {sidebarState === 'expanded' && (
            <div className="text-sm overflow-hidden flex-1 min-w-0 space-y-1.5">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          )}
        </div>
        <div className={`flex w-full flex-col ${sidebarState === 'expanded' ? 'items-start gap-1' : 'items-center gap-2'}`}>
          <Skeleton className={`h-9 ${sidebarState === 'expanded' ? 'w-full' : 'w-9'}`} />
          <Skeleton className={`h-9 ${sidebarState === 'expanded' ? 'w-full' : 'w-9'}`} />
          <Skeleton className={`h-9 ${sidebarState === 'expanded' ? 'w-full' : 'w-9'}`} />
          <Skeleton className={`h-4 mt-1 ${sidebarState === 'expanded' ? 'w-1/2' : 'w-6'}`} />
        </div>
      </div>
    );
  }

  if (!user) return null; 

  const userInitials = getInitials(user?.email, user?.displayName);

  return (
    <>
      <div className="flex flex-col items-center w-full gap-3">
        <div className="flex items-center gap-2 w-full p-1 rounded-md hover:bg-sidebar-accent/80 dark:hover:bg-sidebar-accent/50 transition-colors cursor-default">
          <Avatar className="h-9 w-9">
            <AvatarImage src={user.photoURL || undefined} alt={user.email || "User"} />
            <AvatarFallback>{userInitials || <UserCircle />}</AvatarFallback>
          </Avatar>
          {sidebarState === 'expanded' && (
            <div className="text-sm overflow-hidden flex-1 min-w-0">
              <p className="font-semibold text-sidebar-foreground truncate" title={user.displayName || user.email || undefined}>
                {displayUsername}
              </p>
              {user.displayName && user.email && (
                   <p className="text-xs text-sidebar-foreground/70 truncate" title={user.email || undefined}>{user.email}</p>
              )}
              {role && (
                   <p className="text-xs text-sidebar-foreground/70 truncate" title={getRoleDisplayName(role)}>{getRoleDisplayName(role)}</p>
              )}
            </div>
          )}
        </div>

        <div
          className={`flex w-full flex-col ${
            sidebarState === 'expanded' ? 'items-start gap-1' : 'items-center gap-2'
          }`}
        >
          <div
            className={`flex items-center w-full ${sidebarState === 'expanded' ? 'justify-start pl-1' : 'justify-center'} hover:bg-sidebar-accent/80 dark:hover:bg-sidebar-accent/50 p-1 rounded-md group-data-[state=collapsed]:w-auto group-data-[state=collapsed]:aspect-square`}
            title="Cambiar Tema"
          >
            <ThemeToggle />
            {sidebarState === 'expanded' && (
              <span className="ml-2 text-sm text-sidebar-foreground">Cambiar Tema</span>
            )}
          </div>

          <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
            <DialogTrigger asChild>
              <Button
                variant="ghost"
                size={sidebarState === 'expanded' ? "sm" : "icon"}
                className="text-sidebar-foreground hover:bg-sidebar-accent/80 dark:hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground w-full justify-start group-data-[state=collapsed]:justify-center group-data-[state=collapsed]:w-auto"
                title="Ajustes del Menú"
              >
                <Settings className="h-4 w-4" />
                {sidebarState === 'expanded' && <span className="ml-2">Ajustes Menú</span>}
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Ajustes de Personalización</DialogTitle>
                <DialogDescription>
                  Personaliza la apariencia y el comportamiento de la aplicación.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-6 py-4 max-h-[70vh] overflow-y-auto pr-2">

                <PaletteSelector
                  selectedPaletteId={selectedPaletteId}
                  setSelectedPaletteId={setSelectedPaletteId}
                  availablePalettes={availablePalettes}
                />

                <SidebarWidthSettings
                  tempExpandedWidthPx={tempExpandedWidthPx}
                  setTempExpandedWidthPx={setTempExpandedWidthPx}
                  tempCollapsedWidthPx={tempCollapsedWidthPx}
                  setTempCollapsedWidthPx={setTempCollapsedWidthPx}
                  pxToRem={pxToRem}
                />
                
                <ReciboLogoUploader />

              </div>
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="outline">Cancelar</Button>
                </DialogClose>
                <Button type="button" onClick={handleApplySettings}>Aplicar Ajustes</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Button
            variant="ghost"
            size={sidebarState === 'expanded' ? "sm" : "icon"}
            onClick={signOutUser}
            className="text-sidebar-foreground hover:bg-sidebar-accent/80 dark:hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground w-full justify-start group-data-[state=collapsed]:justify-center group-data-[state=collapsed]:w-auto"
            title="Cerrar sesión"
          >
            <LogOut className="h-4 w-4" />
            {sidebarState === 'expanded' && <span className="ml-2">Cerrar sesión</span>}
          </Button>
          
          <div
            className={cn(
              "pt-2 text-xs text-sidebar-foreground/60",
              sidebarState === 'expanded' ? "self-start pl-2" : "self-center text-[10px]"
            )}
            title="Versión del Software"
          >
            Soft. v1.0
          </div>
        </div>
      </div>
    </>
  );
}
