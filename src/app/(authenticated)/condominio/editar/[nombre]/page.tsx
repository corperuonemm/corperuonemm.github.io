
"use client";

// This page is no longer directly used for editing as the functionality
// has been moved to a dialog in /condominio page.
// It's kept here as a fallback or for potential future standalone edit page,
// but the primary edit flow is now via the dialog.

import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { Button } from "@/components/ui/button";
import { Loader2, Building } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";

export default function EditCondominioPageRedirect() {
  const router = useRouter();
  
  React.useEffect(() => {
    // Redirect back to the main condominio management page
    // as editing is now handled in a dialog there.
    router.replace('/condominio');
  }, [router]);

  return (
    <ProtectedRouteClient expectedRole="gerente"> {/* Updated from manager to gerente */}
      <div className="flex h-full flex-grow flex-col items-center justify-center bg-background p-6">
        <div className="text-center">
          <Building className="h-12 w-12 text-primary mx-auto mb-4" />
          <h1 className="text-2xl font-semibold text-foreground mb-3">Redirigiendo...</h1>
          <p className="text-muted-foreground mb-6">
            La edición de condominios ahora se realiza en un diálogo en la página principal de gestión.
          </p>
          <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto mb-4" />
          <Link href="/condominio" passHref>
            <Button variant="outline">Ir a Gestión de Condominios</Button>
          </Link>
        </div>
      </div>
    </ProtectedRouteClient>
  );
}
