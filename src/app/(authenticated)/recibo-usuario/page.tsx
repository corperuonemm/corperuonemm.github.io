
"use client";
import React from 'react';
import Link from 'next/link';
import { ScrollText, AlertTriangle, Building, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";

export default function ReciboUsuarioPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();

  if (isLoadingCondominio) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Cargando información del condominio...</p>
      </div>
    );
  }

  return (
    <ProtectedRouteClient>
      <div className="flex flex-col gap-6">
        <div className="bg-secondary p-4 rounded-lg shadow-md">
          <div className="flex items-center gap-3">
            <ScrollText className="h-7 w-7 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">Recibo de Usuario</h1>
          </div>
        </div>

        {!selectedCondominio ? (
            <Card className="max-w-3xl mx-auto w-full shadow-lg">
                <CardContent className="pt-6">
                    <div className="flex flex-col items-center text-center gap-4 py-8">
                        <AlertTriangle className="h-12 w-12 text-amber-500" />
                        <p className="text-lg font-semibold">No has seleccionado un condominio</p>
                        <p className="text-muted-foreground px-4 sm:px-8">
                            Para ver esta sección, primero selecciona un condominio activo.
                            {role === 'gerente' && (
                                <Link href="/condominio" passHref className="block mt-2">
                                    <Button variant="outline"><Building className="mr-2 h-4 w-4" /> Ir a Gestión</Button>
                                </Link>
                            )}
                        </p>
                    </div>
                </CardContent>
            </Card>
        ) : (
            <Card>
                <CardHeader>
                <CardTitle>Visualización de Recibo</CardTitle>
                <CardDescription>
                    Aquí se mostrará la vista previa del recibo para el departamento seleccionado. Esta funcionalidad está en construcción.
                </CardDescription>
                </CardHeader>
                <CardContent>
                <p className="text-muted-foreground">Contenido del recibo en desarrollo.</p>
                </CardContent>
            </Card>
        )}
      </div>
    </ProtectedRouteClient>
  );
}
