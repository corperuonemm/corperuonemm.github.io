
"use client";

import type React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose
} from "@/components/ui/dialog";
import { History, Eye } from "lucide-react";
import type { HistorialReciboItem } from '@/app/(authenticated)/facturacion-individual/page'; 

interface HistorialRecibosTableProps {
  historialRecibos: HistorialReciboItem[];
  setReciboSeleccionadoParaDetalle: (recibo: HistorialReciboItem | null) => void;
  reciboSeleccionadoParaDetalle: HistorialReciboItem | null;
  condominioNombre: string | undefined;
}

const HistorialRecibosTable: React.FC<HistorialRecibosTableProps> = ({
  historialRecibos,
  setReciboSeleccionadoParaDetalle,
  reciboSeleccionadoParaDetalle,
  condominioNombre,
}) => {
  return (
    <Card className="shadow-lg w-full mt-8 max-w-5xl">
      <CardHeader>
        <div className="flex items-center gap-2">
          <History className="h-6 w-6 text-primary" />
          <CardTitle>Historial de Conceptos Creados</CardTitle>
        </div>
        <CardDescription>
          Listado de los conceptos de gasto que has creado en esta sesión para el condominio: {condominioNombre || "N/A"}.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {historialRecibos.length === 0 ? (
          <p className="text-muted-foreground text-center py-4">No hay conceptos en el historial todavía.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Concepto General</TableHead>
                  <TableHead>Aplicable A</TableHead>
                  <TableHead className="text-center">Fecha Creación</TableHead>
                  {/* Columns for montoTotal, numeroDepartamentos, montoPorDepartamento removed */}
                  <TableHead className="text-center">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {historialRecibos.map((recibo) => (
                  <TableRow key={recibo.id}>
                    <TableCell className="font-medium max-w-xs truncate" title={recibo.conceptoGeneral}>{recibo.conceptoGeneral}</TableCell>
                    <TableCell>
                      {recibo.aplicableA === 'condominio' ? 'Todo Condominio' :
                       recibo.aplicableA === 'etapa' ? `Etapa: ${recibo.nombreEtapa || recibo.etapaSeleccionadaId || 'N/A'}` :
                       `Torre: ${recibo.nombreTorre || recibo.torreSeleccionadaId || 'N/A'} (Etapa: ${recibo.nombreEtapa || recibo.etapaSeleccionadaId || 'N/A'})`
                      }
                    </TableCell>
                    <TableCell className="text-center">{recibo.fechaCreacion.toLocaleDateString()}</TableCell>
                    {/* Cells for montoTotal, numeroDepartamentos, montoPorDepartamento removed */}
                    <TableCell className="text-center">
                       <Dialog onOpenChange={(open) => !open && setReciboSeleccionadoParaDetalle(null)}>
                         <DialogTrigger asChild>
                           <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setReciboSeleccionadoParaDetalle(recibo)}>
                             <Eye className="h-4 w-4" />
                             <span className="sr-only">Ver Detalle</span>
                           </Button>
                         </DialogTrigger>
                         {reciboSeleccionadoParaDetalle && reciboSeleccionadoParaDetalle.id === recibo.id && (
                           <DialogContent className="sm:max-w-lg"> {/* Adjusted width */}
                             <DialogHeader>
                               <DialogTitle>Detalle del Concepto: {reciboSeleccionadoParaDetalle.conceptoGeneral}</DialogTitle>
                               <DialogDescription>
                                 Aplicable a: {
                                    reciboSeleccionadoParaDetalle.aplicableA === 'condominio' ? 'Todo el Condominio' :
                                    reciboSeleccionadoParaDetalle.aplicableA === 'etapa' ? `Etapa: ${reciboSeleccionadoParaDetalle.nombreEtapa || reciboSeleccionadoParaDetalle.etapaSeleccionadaId || 'N/A'}` :
                                    `Torre: ${reciboSeleccionadoParaDetalle.nombreTorre || reciboSeleccionadoParaDetalle.torreSeleccionadaId || 'N/A'} (Etapa: ${reciboSeleccionadoParaDetalle.nombreEtapa || reciboSeleccionadoParaDetalle.etapaSeleccionadaId || 'N/A'})`
                                 } <br />
                                 Creado el: {reciboSeleccionadoParaDetalle.fechaCreacion.toLocaleString()}
                                 {/* Information about Monto Total, N° Deptos, Monto por Depto removed */}
                               </DialogDescription>
                             </DialogHeader>
                             <div className="py-4">
                               <p className="text-sm text-muted-foreground">
                                 Este concepto no incluye detalles de montos o ítems de gasto, ya que la funcionalidad de desglose ha sido simplificada/eliminada.
                               </p>
                               {/* Table for itemsGasto removed */}
                             </div>
                             <DialogClose asChild>
                               <Button type="button" variant="outline" className="mt-4">Cerrar</Button>
                             </DialogClose>
                           </DialogContent>
                         )}
                       </Dialog>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default HistorialRecibosTable;
