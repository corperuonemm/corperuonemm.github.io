
"use client";

import type React from 'react';
import Link from "next/link";
import { Users, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

interface DepartamentoPageHeaderProps {
  condominioNombre: string;
  etapaNombre: string;
  torreNombreOriginal: string;
  backLinkHref: string;
}

const DepartamentoPageHeader: React.FC<DepartamentoPageHeaderProps> = ({
  condominioNombre,
  etapaNombre,
  torreNombreOriginal,
  backLinkHref,
}) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3 md:gap-4">
      <div className="bg-secondary p-1.5 sm:p-2 md:p-3 lg:p-4 rounded-lg shadow-md flex-grow min-w-0 w-full">
        <div className="flex items-center gap-1 sm:gap-1.5 md:gap-2 lg:gap-3">
          <Users className="h-4 w-4 sm:h-5 md:h-6 lg:h-7 text-primary flex-shrink-0" />
          <h1 
            className="text-base sm:text-lg md:text-xl lg:text-2xl font-bold text-foreground whitespace-normal" 
            title={`Agregar Deptos a Torre: ${torreNombreOriginal} (Etapa: ${etapaNombre}, Condominio: ${condominioNombre})`}
          >
            Agregar Deptos a Torre: {torreNombreOriginal} (Etapa: {etapaNombre}, Condominio: {condominioNombre})
          </h1>
        </div>
      </div>
      <Link href={backLinkHref} passHref className="ml-0 sm:ml-4 flex-shrink-0 w-full sm:w-auto">
        <Button variant="outline" className="w-full sm:w-auto">
          <ArrowLeft className="mr-2 h-4 w-4" /> Volver a Torres
        </Button>
      </Link>
    </div>
  );
};

export default DepartamentoPageHeader;
