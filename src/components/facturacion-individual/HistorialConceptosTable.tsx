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
import { History, Eye, Layers3, Users, Building, Repeat, Trash2, Edit2, Loader2, Edit as EditIcon, Trash2 as TrashIcon, Coins, DivideCircle, Hash, CalendarClock, RefreshCw, FileDown } from "lucide-react";
import type { ConceptoHistorialItem } from '@/app/(authenticated)/facturacion-individual/page';
import type { Timestamp } from 'firebase/firestore';
import { ScrollArea } from '@/components/ui/scroll-area';

interface HistorialConceptosTableProps {
  conceptos: ConceptoHistorialItem[];
  condominioNombre: string | undefined;
  isLoadingConceptos: boolean;
  onEdit: (concepto: ConceptoHistorialItem) => void;
  onDelete: (conceptoId: string, conceptoNombre: string) => void;
  onDownloadReport: (concepto: ConceptoHistorialItem) => void;
}

const HistorialConceptosTable: React.FC<HistorialConceptosTableProps> = ({
  conceptos,
  condominioNombre,
  isLoadingConceptos,
  onEdit,
  onDelete,
  onDownloadReport,
}) => {
  const getAplicableADisplay = (concepto: ConceptoHistorialItem) => {
    switch (concepto.aplicableA) {
      case 'condominio':
        return <span className="flex items-center gap-1"><Building className="h-4 w-4 text-muted-foreground"/> {concepto.nombreCondominioAplicable}</span>;
      case 'etapa':
        const etapasNombres = concepto.nombresEtapasAplicables?.join(', ') || 'N/A';
        return <span className="flex items-center gap-1"><Layers3 className="h-4 w-4 text-muted-foreground"/> Etapa(s): {etapasNombres}</span>;
      case 'torre':
        const torresNombres = concepto.nombresTorresAplicables?.join(', ') || 'N/A';
        const etapaPadreNombre = concepto.nombreEtapaUnicaFiltroTorres || 'N/A';
        return <span className="flex items-center gap-1"><Users className="h-4 w-4 text-muted-foreground"/> Torre(s): {torresNombres} (Etapa: {etapaPadreNombre})</span>;
      default:
        return 'N/A';
    }
  };

  const getFrecuenciaDisplay = (frecuencia: 'eliminar_al_facturar' | 'renovar_mensual' | 'fraccionado') => {
    if (frecuencia === 'eliminar_al_facturar') {
      return <span className="flex items-center gap-1 text-orange-600"><Trash2 className="h-4 w-4"/> Eliminar al Facturar</span>;
    }
    if (frecuencia === 'fraccionado') {
      return <span className="flex items-center gap-1 text-blue-600"><DivideCircle className="h-4 w-4"/> Fraccionado</span>;
    }
    return <span className="flex items-center gap-1 text-green-600"><Repeat className="h-4 w-4"/> Renovar Mensual</span>;
  };

  const getTipoConceptoDisplay = (concepto: ConceptoHistorialItem) => {
    if (concepto.tipoConcepto === 'suministro_energia') {
        return 'Suministro Energía';
    }
    if (concepto.tipoConcepto === 'suministro_agua') {
        return 'Suministro Agua';
    }
    if (concepto.tipoConcepto === 'otros' && concepto.tipoConceptoPersonalizado && concepto.tipoConceptoPersonalizado.trim() !== "") {
      return <span className="flex items-center gap-1"><Edit2 className="h-4 w-4 text-blue-600"/> {concepto.tipoConceptoPersonalizado}</span>;
    }
    switch (concepto.tipoConcepto) {
        case 'cuota': return 'Cuota';
        case 'otros': return 'Otros (Sin especificar)';
        default: return 'N/A';
    }
  };

  const formatDate = (timestamp: Timestamp | undefined) => {
    if (!timestamp) return 'N/A';
    return timestamp.toDate().toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };


  return (
    <Card className="shadow-lg w-full mt-8 rounded-2xl">
      <CardHeader className="p-4">
        <div className="flex items-center gap-2">
          <History className="h-6 w-6 text-primary" />
          <CardTitle className="text-lg">Conceptos de Gasto Guardados (Mes Actual)</CardTitle>
        </div>
        <CardDescription className="text-sm">
          Listado de los conceptos de gasto guardados en Firestore para el condominio: {condominioNombre || "N/A"} del mes en curso.
          Estos conceptos están en estado '{conceptos[0]?.status || conceptos[0]?.estado || "pendiente"}' hasta ser activados para la facturación.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-4">
        {isLoadingConceptos ? (
          <div className="flex justify-center items-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="ml-3 text-muted-foreground">Cargando conceptos...</p>
          </div>
        ) : conceptos.length === 0 ? (
          <p className="text-muted-foreground text-center py-4">No hay conceptos guardados para este condominio en el mes actual.</p>
        ) : (
          <div className="relative w-full overflow-x-auto rounded-lg border shadow-sm scrollbar-on-hover">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-center sticky left-0 bg-card z-10 w-32 min-w-[150px]">Acciones</TableHead>
                  <TableHead className="min-w-[200px]">Concepto General</TableHead>
                  <TableHead className="min-w-[150px]">Tipo</TableHead>
                  <TableHead className="min-w-[150px]">N° Suministro</TableHead>
                  <TableHead className="min-w-[250px]">Aplicable A</TableHead>
                  <TableHead className="text-right min-w-[120px]">Monto Gasto (S/.)</TableHead>
                  <TableHead className="text-center min-w-[100px]">N° Deptos.</TableHead>
                  <TableHead className="text-right min-w-[120px]">S/. por Depto.</TableHead>
                  <TableHead className="text-right min-w-[120px]">Monto Fraccionado</TableHead>
                  <TableHead className="min-w-[180px]">Frecuencia</TableHead>
                  <TableHead className="text-center min-w-[100px]">Meses Restantes</TableHead>
                  <TableHead className="min-w-[100px]">Estado</TableHead>
                  <TableHead className="text-center min-w-[120px]">Fecha Creación</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {conceptos.map((concepto) => {
                  const montoFraccionado =
                    concepto.frecuencia === 'fraccionado' &&
                    typeof concepto.montoPorDepartamentoFraccionado === 'number'
                      ? `S/. ${concepto.montoPorDepartamentoFraccionado.toFixed(2)}`
                      : '-';

                  return (
                    <TableRow key={concepto.id}>
                      <TableCell className="text-center sticky left-0 bg-card z-10">
                        <div className="flex items-center justify-center gap-2">
                          <Button variant="outline" size="icon" className="h-8 w-8 rounded-xl" onClick={() => onDownloadReport(concepto)} title="Descargar reporte detallado (.xls)">
                            <FileDown className="h-4 w-4 text-blue-600" />
                          </Button>
                          <Button variant="outline" size="icon" className="h-8 w-8 rounded-xl" onClick={() => onEdit(concepto)} title="Editar concepto">
                            <EditIcon className="h-4 w-4" />
                          </Button>
                          <Button variant="destructive" size="icon" className="h-8 w-8 rounded-xl" onClick={() => onDelete(concepto.id, concepto.conceptoGeneral)} title="Eliminar concepto">
                            <TrashIcon className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                      <TableCell className="font-medium max-w-[200px] truncate" title={concepto.conceptoGeneral}>{concepto.conceptoGeneral}</TableCell>
                      <TableCell>{getTipoConceptoDisplay(concepto)}</TableCell>
                      <TableCell>{concepto.numeroSuministro || '-'}</TableCell>
                      <TableCell>{getAplicableADisplay(concepto)}</TableCell>
                      <TableCell className="text-right">{concepto.montoGasto?.toFixed(2) || '0.00'}</TableCell>
                      <TableCell className="text-center">{concepto.numeroDepartamentosParaDivision ?? '-'}</TableCell>
                      <TableCell className="text-right">{concepto.montoPorDepartamentoCalculado?.toFixed(2) || '-'}</TableCell>
                      <TableCell className="text-right font-semibold text-blue-600">{montoFraccionado}</TableCell>
                      <TableCell>{getFrecuenciaDisplay(concepto.frecuencia)}</TableCell>
                      <TableCell className="text-center font-medium">
                        {concepto.frecuencia === 'fraccionado' ? (concepto.mesesRestantesFraccionamiento ?? '-') : '-'}
                      </TableCell>
                      <TableCell className="capitalize">{concepto.estado}</TableCell>
                      <TableCell className="text-center">{formatDate(concepto.fechaCreacion)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default HistorialConceptosTable;
