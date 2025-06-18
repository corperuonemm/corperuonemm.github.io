
"use client";

import { useAuth } from "@/hooks/useAuth";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
// ThemeToggle ya no es necesario
// import { ThemeToggle } from "@/components/ThemeToggle";
import { AlertTriangle, ShieldCheck, ShieldX } from "lucide-react"; 
import KossliSoftLogo from "@/components/KossliSoftLogo";
import CatSVG from "@/components/CatSVG";

export default function HomePage() {
  const { user, loading, role, signOutUser } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading) { 
      if (user) { 
        if (role === 'gerente') {
          router.push('/manager-dashboard');
        } else if (role === 'administrador') {
          router.push('/admin-dashboard');
        } else if (role === 'supervisor') {
          router.push('/manager-dashboard'); // Or a specific supervisor dashboard if created
        } else if (role === 'agente_lecturas') {
           router.push('/facturacion-agua');
        } else if (role === 'propietario') {
           router.push('/mi-edificio');
        } else if (role && role !== 'pending_approval' && role !== 'rejected' && role !== null) {
          router.push('/mi-edificio'); // Fallback for other valid roles
        }
        // If role is 'pending_approval' or 'rejected', they stay on this page to see the message.
      } else { 
        router.push('/login'); 
      }
    }
  }, [user, loading, role, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center">
          <div role="status">
            <svg aria-hidden="true" className="inline w-10 h-10 text-primary animate-spin fill-accent" viewBox="0 0 100 101" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M100 50.5908C100 78.2051 77.6142 100.591 50 100.591C22.3858 100.591 0 78.2051 0 50.5908C0 22.9766 22.3858 0.59082 50 0.59082C77.6142 0.59082 100 22.9766 100 50.5908ZM9.08144 50.5908C9.08144 73.1895 27.4013 91.5094 50 91.5094C72.5987 91.5094 90.9186 73.1895 90.9186 50.5908C90.9186 27.9921 72.5987 9.67226 50 9.67226C27.4013 9.67226 9.08144 27.9921 9.08144 50.5908Z" fill="currentColor"/>
                <path d="M93.9676 39.0409C96.393 38.4038 97.8624 35.9116 97.0079 33.5539C95.2932 28.8227 92.871 24.3692 89.8167 20.348C85.8452 15.1192 80.8826 10.7238 75.2124 7.41289C69.5422 4.10194 63.2754 1.94025 56.7698 1.05124C51.7666 0.367541 46.6976 0.446843 41.7345 1.27873C39.2613 1.69328 37.813 4.19778 38.4501 6.62326C39.0873 9.04874 41.5694 10.4717 44.0505 10.1071C47.8511 9.54855 51.7191 9.52689 55.5402 10.0492C60.8642 10.7766 65.9928 12.5457 70.6331 15.2552C75.2735 17.9648 79.3347 21.5619 82.5849 25.841C84.9175 28.9121 86.7997 32.2913 88.1811 35.8758C89.083 38.2158 91.5421 39.6781 93.9676 39.0409Z" fill="currentFill"/>
            </svg>
            <span className="sr-only">Cargando...</span>
          </div>
        </div>
      </div>
    );
  }

  if (!loading && user) {
    if (role === 'pending_approval') {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-background p-6 text-center">
          <KossliSoftLogo textSize="text-3xl" className="mb-6" />
          <CatSVG width="100" height="100" className="mb-6" />
          <div className="bg-card p-8 rounded-lg shadow-xl max-w-lg w-full">
            <ShieldCheck className="h-12 w-12 text-amber-500 mx-auto mb-4" />
            <h1 className="text-2xl font-semibold text-foreground mb-3">Acceso Pendiente de Aprobación</h1>
            <p className="text-muted-foreground mb-6">
              Tu cuenta ({user.email}) ha sido creada con el rol solicitado, pero necesita ser aprobada por un gerente antes de que puedas acceder.
              Se ha notificado al Gerente para que revise tu solicitud.
            </p>
            <Button onClick={signOutUser} variant="outline" className="w-full sm:w-auto">Cerrar Sesión</Button>
          </div>
        </div>
      );
    }

    if (role === 'rejected') {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-background p-6 text-center">
          <KossliSoftLogo textSize="text-3xl" className="mb-6" />
          <CatSVG width="100" height="100" className="mb-6" />
          <div className="bg-card p-8 rounded-lg shadow-xl max-w-lg w-full">
            <ShieldX className="h-12 w-12 text-destructive mx-auto mb-4" />
            <h1 className="text-2xl font-semibold text-destructive mb-3">Acceso Denegado</h1>
            <p className="text-muted-foreground mb-6">
              Tu solicitud de cuenta ({user.email}) ha sido rechazada. Si crees que esto es un error, por favor contacta al soporte.
            </p>
            <Button onClick={signOutUser} variant="outline" className="w-full sm:w-auto">Cerrar Sesión</Button>
          </div>
        </div>
      );
    }
    
    if (role === null && user.email) { 
       return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-background p-6 text-center">
          <KossliSoftLogo textSize="text-3xl" className="mb-6" />
          <CatSVG width="100" height="100" className="mb-6" />
          <div className="bg-card p-8 rounded-lg shadow-xl max-w-lg w-full">
            <AlertTriangle className="h-12 w-12 text-red-500 mx-auto mb-4" />
            <h1 className="text-2xl font-semibold text-destructive mb-3">Problema con la Cuenta</h1>
            <p className="text-muted-foreground mb-6">
              No pudimos determinar el estado de tu cuenta ({user.email}). Puede que tu perfil no esté configurado correctamente.
              Por favor, intenta cerrar sesión y volver a iniciarla. Si el problema persiste, contacta al soporte.
            </p>
            <Button onClick={signOutUser} variant="outline" className="w-full sm:w-auto">Cerrar Sesión</Button>
          </div>
        </div>
      );
    }

    // If user is logged in and role is determined & not pending/rejected, redirection happens in useEffect.
    // This part is a fallback or for when useEffect hasn't kicked in yet.
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-muted-foreground">Redirigiendo...</p>
      </div>
    );
  }

  // If !loading and !user, redirection to /login happens in useEffect.
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-muted-foreground">Redirigiendo a inicio de sesión...</p>
    </div>
  );
}
