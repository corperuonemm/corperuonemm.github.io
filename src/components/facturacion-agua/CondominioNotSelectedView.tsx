
"use client";
import type React from 'react';
import Link from 'next/link';
import { AlertTriangle, Building } from "lucide-react";
import { Button } from '@/components/ui/button';
import type { UserRoleType } from '@/hooks/useAuth';

interface CondominioNotSelectedViewProps {
  role: UserRoleType;
}

const CondominioNotSelectedView: React.FC<CondominioNotSelectedViewProps> = ({ role }) => {
  return (
    <div className="flex flex-col items-center text-center gap-4 py-8">
      <AlertTriangle className="h-12 w-12 text-amber-500" />
      <p className="text-lg font-semibold">No has seleccionado un condominio</p>
      <p className="text-muted-foreground text-justify px-4 sm:px-8">
        Para registrar lecturas, primero debes seleccionar un condominio activo desde el panel de gestión.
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
  );
};
export default CondominioNotSelectedView;
