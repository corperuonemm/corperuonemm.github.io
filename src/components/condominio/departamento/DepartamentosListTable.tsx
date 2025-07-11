
"use client";

import type React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Loader2, Edit, Trash2, Info, Percent } from "lucide-react"; 
import type { DepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";
import { ScrollArea } from "@/components/ui/scroll-area";

interface DepartamentosListTableProps {
  torreNombre: string;
  etapaNombre: string;
  departamentosList: DepartamentoData[];
  isLoadingDepartamentos: boolean;
  handleOpenEditDialog: (depto: DepartamentoData) => void;
  handleOpenDeleteDialog: (depto: DepartamentoData) => void;
  isSupervisor: boolean; 
  condominioPorcentaje: boolean;
}

const DepartamentosListTable: React.FC<DepartamentosListTableProps> = ({
  torreNombre,
  etapaNombre,
  departamentosList,
  isLoadingDepartamentos,
  handleOpenEditDialog,
  handleOpenDeleteDialog,
  isSupervisor,
  condominioPorcentaje,
}) => {
  return (
    <Card className="shadow-lg w-full mt-6">
      <CardHeader>
        <CardTitle>Departamentos Registrados en {torreNombre} (Etapa: {etapaNombre})</CardTitle>
        <CardDescription className="whitespace-normal">
          Esta lista se actualizará automáticamente al agregar nuevos departamentos.
          {condominioPorcentaje 
            ? 'La columna "% Participación" muestra el porcentaje asignado a cada departamento para el cálculo de gastos comunes.'
            : 'Las unidades adicionales (incluyendo el área del depto. principal si se registró así) no se muestran detalladas en esta tabla resumen.'
          }
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoadingDepartamentos ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="ml-3 text-muted-foreground">Cargando departamentos...</p>
          </div>
        ) : departamentosList.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">
            No hay departamentos registrados para esta torre en esta etapa todavía.
          </p>
        ) : (
          <ScrollArea className="h-[450px] w-full overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="whitespace-nowrap">N° Depto</TableHead>
                  <TableHead className="whitespace-nowrap">Propietario (Titular)</TableHead>
                  {condominioPorcentaje && (
                    <TableHead className="whitespace-nowrap text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Percent className="h-4 w-4" /> % Part.
                      </div>
                    </TableHead>
                  )}
                  <TableHead className="whitespace-nowrap">Inquilino (Opcional)</TableHead>
                  <TableHead className="whitespace-nowrap">Correo</TableHead>
                  <TableHead className="whitespace-nowrap">Celular</TableHead>
                  <TableHead className="text-center whitespace-nowrap">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {departamentosList.map((depto) => (
                  <TableRow key={depto.id}>
                    <TableCell className="font-medium">{depto.numero}</TableCell>
                    <TableCell>{depto.propietarioNombre}</TableCell>
                    {condominioPorcentaje && (
                      <TableCell className="text-center font-mono text-primary">
                        {typeof depto.participacion === 'number' ? `${depto.participacion.toFixed(4)}%` : '-'}
                      </TableCell>
                    )}
                    <TableCell>{depto.inquilinoNombre || '-'}</TableCell>
                    <TableCell>{depto.correo}</TableCell>
                    <TableCell>{depto.celular}</TableCell>
                    <TableCell className="text-center">
                      <div className="flex items-center justify-center gap-2">
                        <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => handleOpenEditDialog(depto)} disabled={isSupervisor}>
                          {isSupervisor ? <Info className="h-4 w-4" /> : <Edit className="h-4 w-4" />}
                          <span className="sr-only">{isSupervisor ? "Ver detalles" : "Editar"}</span>
                        </Button>
                        <Button variant="destructive" size="icon" className="h-8 w-8" onClick={() => handleOpenDeleteDialog(depto)} disabled={isSupervisor}>
                          <Trash2 className="h-4 w-4" />
                          <span className="sr-only">Eliminar</span>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  );
};

export default DepartamentosListTable;
