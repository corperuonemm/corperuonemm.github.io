
"use client";

import type React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2 } from "lucide-react";
import CondominioCardItem from "./CondominioCardItem";
import type { CondominioDisplayData } from '@/app/(authenticated)/condominio/page';

interface CondominioListProps {
  condominiosList: CondominioDisplayData[];
  isLoadingCondominios: boolean;
  selectedCondominio: CondominioDisplayData | null;
  handleOpenEditDialog: (condominio: CondominioDisplayData) => void;
  openDeleteDialog: (nombre: string) => void;
  handleSelectCondominio: (condominio: CondominioDisplayData) => void;
  isSupervisor: boolean; // New prop
}

const CondominioList: React.FC<CondominioListProps> = ({
  condominiosList,
  isLoadingCondominios,
  selectedCondominio,
  handleOpenEditDialog,
  openDeleteDialog,
  handleSelectCondominio,
  isSupervisor, // Destructure
}) => {
  return (
    <Card className="shadow-lg max-w-3xl mx-auto w-full mt-6 rounded-2xl">
      <CardHeader>
        <CardTitle>Condominios Existentes</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoadingCondominios ? (
           <div className="flex justify-center items-center py-8">
             <Loader2 className="h-8 w-8 animate-spin text-primary" />
             <p className="ml-3 text-muted-foreground">Cargando condominios desde Firestore...</p>
           </div>
        ) : condominiosList.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">
            No hay condominios creados aún en Firestore. Comienza creando uno nuevo.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {condominiosList.map((condominio) => (
              <CondominioCardItem
                key={condominio.id || condominio.nombre}
                condominio={condominio}
                isSelected={selectedCondominio?.id === condominio.id}
                onEdit={handleOpenEditDialog}
                onDelete={openDeleteDialog}
                onSelect={handleSelectCondominio}
                isSupervisor={isSupervisor} // Pass down
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default CondominioList;
