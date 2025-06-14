
"use client";

import type React from 'react';
import Link from "next/link";
import { Card, CardContent, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PlusCircle } from "lucide-react";
import type { CondominioDisplayData } from '@/app/(authenticated)/condominio/page'; // Assuming type is exported from here

interface CondominioWelcomeCardProps {
  selectedCondominio: CondominioDisplayData | null;
}

const CondominioWelcomeCard: React.FC<CondominioWelcomeCardProps> = ({ selectedCondominio }) => {
  return (
    <Card className="shadow-lg max-w-3xl mx-auto w-full rounded-2xl">
      <CardContent className="space-y-4 pt-6">
        <CardDescription className="text-justify">
          Administra los condominios existentes (desde Firestore) o crea uno nuevo. Selecciona un condominio para activarlo en las otras secciones.
        </CardDescription>
        <p className="text-muted-foreground text-justify">
          Bienvenido al panel de gestión de condominios. Esta sección es accesible únicamente por gerentes.
        </p>
        
        <div className="flex justify-center pt-2">
          <Link href="/condominio/crear" passHref>
            <Button className="rounded-xl">
              <PlusCircle className="mr-2 h-4 w-4" />
              Crear Nuevo Condominio
            </Button>
          </Link>
        </div>
        {selectedCondominio && (
            <div className="text-center p-2 bg-green-100 dark:bg-green-900 border border-green-300 dark:border-green-700 rounded-md">
                <p className="text-sm text-green-700 dark:text-green-300">
                    Condominio activo: <span className="font-semibold">{selectedCondominio.nombre}</span>
                </p>
            </div>
        )}
      </CardContent>
    </Card>
  );
};

export default CondominioWelcomeCard;

