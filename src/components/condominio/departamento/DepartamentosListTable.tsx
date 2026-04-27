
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
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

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
            ? 'Se muestran los porcentajes de participación por nivel (Condominio, Etapa, Torre).'
            : 'Las unidades adicionales no se muestran detalladas en esta tabla resumen.'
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
                    <>
                      <TableHead className="whitespace-nowrap text-center text-[10px]">
                        <TooltipProvider><Tooltip><TooltipTrigger className="flex items-center gap-0.5">% C</TooltipTrigger><TooltipContent>% Participación Condominio</TooltipContent></Tooltip></TooltipProvider>
                      </TableHead>
                      <TableHead className="whitespace-nowrap text-center text-[10px]">
                        <TooltipProvider><Tooltip><TooltipTrigger className="flex items-center gap-0.5">% E</TooltipTrigger><TooltipContent>% Participación Etapa</TooltipContent></Tooltip></TooltipProvider>
                      </TableHead>
                      <TableHead className="whitespace-nowrap text-center text-[10px]">
                        <TooltipProvider><Tooltip><TooltipTrigger className="flex items-center gap-0.5">% T</TooltipTrigger><TooltipContent>% Participación Torre</TooltipContent></Tooltip></TooltipProvider>
                      </TableHead>
                    </>
                  )}
                  <TableHead className="whitespace-nowrap">Inquilino</TableHead>
                  <TableHead className="whitespace-nowrap">Correo</TableHead>
                  <TableHead className="whitespace-nowrap">Celular</TableHead>
                  <TableHead className="text-center whitespace-nowrap">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {departamentosList.map((depto) => (
                  <TableRow key={depto.id}>
                    <TableCell className="font-medium text-xs">{depto.numero}</TableCell>
                    <TableCell className="text-xs">{depto.propietarioNombre}</TableCell>
                    {condominioPorcentaje && (
                      <>
                        <TableCell className="text-center text-[10px] font-mono text-primary">
                          {typeof depto.participacionCondominio === 'number' ? `${depto.participacionCondominio.toFixed(4)}%` : '-'}
                        </TableCell>
                        <TableCell className="text-center text-[10px] font-mono text-blue-600">
                          {typeof depto.participacionEtapa === 'number' ? `${depto.participacionEtapa.toFixed(4)}%` : '-'}
                        </TableCell>
                        <TableCell className="text-center text-[10px] font-mono text-green-600">
                          {typeof depto.participacionTorre === 'number' ? `${depto.participacionTorre.toFixed(4)}%` : '-'}
                        </TableCell>
                      </>
                    )}
                    <TableCell className="text-xs">{depto.inquilinoNombre || '-'}</TableCell>
                    <TableCell className="text-[10px] truncate max-w-[120px]">{depto.correo || '-'}</TableCell>
                    <TableCell className="text-xs">{depto.celular || '-'}</TableCell>
                    <TableCell className="text-center">
                      <div className="flex items-center justify-center gap-1">
                        <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => handleOpenEditDialog(depto)} disabled={isSupervisor}>
                          {isSupervisor ? <Info className="h-3.5 w-3.5" /> : <Edit className="h-3.5 w-3.5" />}
                        </Button>
                        <Button variant="destructive" size="icon" className="h-7 w-7" onClick={() => handleOpenDeleteDialog(depto)} disabled={isSupervisor}>
                          <Trash2 className="h-3.5 w-3.5" />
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
