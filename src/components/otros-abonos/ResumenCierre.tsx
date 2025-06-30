
"use client";
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Loader2, TrendingUp, Users, FilePieChart } from "lucide-react";

interface Resumen {
  numeroRecibos: number;
  totalFacturado: string;
}

interface ResumenCierreProps {
  resumen: Resumen;
  isLoading: boolean;
  condominioNombre: string | undefined;
}

const ResumenCierre: React.FC<ResumenCierreProps> = ({ resumen, isLoading, condominioNombre }) => {
  return (
    <Card className="shadow-lg rounded-2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TrendingUp className="h-6 w-6 text-primary" />
          Resumen del Cierre - {condominioNombre}
        </CardTitle>
        <CardDescription>Vistazo general de la facturación de este mes.</CardDescription>
      </CardHeader>
      <CardContent className="grid md:grid-cols-2 gap-4 text-sm">
        <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg border">
          <Users className="h-7 w-7 text-primary" />
          <div>
            <p className="text-muted-foreground">N° de Recibos a Emitir:</p>
            <p className="font-semibold text-lg">{isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : resumen.numeroRecibos}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg border">
          <FilePieChart className="h-7 w-7 text-primary" />
          <div>
            <p className="text-muted-foreground">Monto Total a Facturar:</p>
            <p className="font-semibold text-lg">S/. {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : resumen.totalFacturado}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default ResumenCierre;
