
"use client";
import type React from 'react';
import Link from 'next/link';
import { PersonStanding, AlertTriangle, Building, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';

export default function YogaPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-secondary p-4 rounded-lg shadow-md">
        <div className="flex items-center gap-3">
          <PersonStanding className="h-7 w-7 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">
            Yoga
          </h1>
        </div>
      </div>

      <Card className="max-w-3xl mx-auto w-full shadow-lg">
        <CardContent className="pt-6">
          <div className="mb-6">
            <p className="text-lg font-semibold text-center text-primary">Bienvenido a la Sección de Yoga</p>
            <p className="text-muted-foreground text-justify mt-2">
              Aquí podrás consultar los horarios de las clases de yoga, verificar la disponibilidad
              y realizar tus reservas para participar en las sesiones. Mantente activo y encuentra
              tu momento de paz y bienestar.
            </p>
          </div>
          <hr className="my-4"/>

          {isLoadingCondominio ? (
            <div className="flex flex-col items-center justify-center h-32">
              <Loader2 className="h-8 w-8 animate-spin text-primary mb-3" />
              <p className="text-muted-foreground text-sm">Cargando información del condominio...</p>
            </div>
          ) : !selectedCondominio ? (
            <div className="flex flex-col items-center text-center gap-4 py-8">
              <AlertTriangle className="h-12 w-12 text-amber-500" />
              <p className="text-lg font-semibold">No has seleccionado un condominio</p>
              <p className="text-muted-foreground text-justify px-4 sm:px-8">
                Para ver la información de esta sección, primero debes seleccionar un condominio activo desde el panel de gestión.
                {role === 'manager' && " Puedes crear uno nuevo si aún no existe."}
              </p>
              {role === 'manager' && (
                <Link href="/condominio" passHref>
                  <Button variant="outline">
                    <Building className="mr-2 h-4 w-4" /> Ir a Gestión de Condominios
                  </Button>
                </Link>
              )}
            </div>
          ) : (
            <>
              <p className="text-muted-foreground text-justify">
                Clases de yoga y horarios para: <span className="font-semibold text-foreground">{selectedCondominio.nombre}</span>.
              </p>
              <p className="mt-4 text-justify">Información sobre clases de yoga, horarios y reservas.</p>
              <p className="mt-4 text-sm text-center text-muted-foreground">Esta página está en construcción.</p>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

