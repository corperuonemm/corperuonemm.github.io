
"use client";
import type React from 'react';
import Link from 'next/link';
import { BookCopy, AlertTriangle, Building, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';

export default function ContablePage() {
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
    <div className="flex flex-col gap-6">
      <div className="bg-secondary p-4 rounded-lg shadow-md">
        <div className="flex items-center gap-3">
          <BookCopy className="h-7 w-7 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">
            Módulo Contable
          </h1>
        </div>
      </div>

      <Card className="max-w-3xl mx-auto w-full shadow-lg">
        <CardContent className="pt-6">
          {!selectedCondominio ? (
            <div className="flex flex-col items-center text-center gap-4 py-8">
              <AlertTriangle className="h-12 w-12 text-amber-500" />
              <p className="text-lg font-semibold">No has seleccionado un condominio</p>
              <p className="text-muted-foreground text-justify px-4 sm:px-8">
                Para ver la información de esta sección, primero debes seleccionar un condominio activo desde el panel de gestión.
                {role === 'gerente' && " Puedes crear uno nuevo si aún no existe."}
              </p>
              {role === 'gerente' && (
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
                El módulo contable para el condominio <span className="font-semibold text-foreground">{selectedCondominio.nombre}</span> permitirá registrar y visualizar el estado económico.
              </p>
              <p className="mt-4 text-justify">
                Aquí se consolidarán los ingresos y egresos, incluyendo:
              </p>
              <ul className="list-disc list-inside pl-4 mt-2 text-sm text-muted-foreground space-y-1">
                <li>Los montos totales de los conceptos de gasto definidos en "Facturación Individual".</li>
                <li>Ingresos generados por el "Alquiler de Locales Comerciales", si aplica.</li>
                <li>Ingresos por "Reservas" de áreas comunes (SUM, parrillas, etc.).</li>
              </ul>
              <p className="mt-4 text-sm text-center text-muted-foreground">Esta página está en construcción.</p>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

