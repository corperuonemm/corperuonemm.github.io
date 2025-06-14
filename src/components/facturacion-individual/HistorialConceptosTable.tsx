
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
import { History, Eye, Layers3, Users, Building, Repeat, Trash2 } from "lucide-react";
import type { ConceptoHistorialItem } from '@/app/(authenticated)/facturacion-individual/page';

interface HistorialConceptosTableProps {
  conceptos: ConceptoHistorialItem[];
  condominioNombre: string | undefined;
  // Placeholder for future actions:
  // onActivateConcepto?: (id: string) => void;
  // onAddDetailsToConcepto?: (id: string) => void;
}

const HistorialConceptosTable: React.FC<HistorialConceptosTableProps> = ({
  conceptos,
  condominioNombre,
}) => {
  const getAplicableADisplay = (concepto: ConceptoHistorialItem) => {
    switch (concepto.aplicableA) {
      case 'condominio':
        return <span className="flex items-center gap-1"><Building className="h-4 w-4 text-muted-foreground"/> {concepto.nombreCondominioAplicable}</span>;
      case 'etapa':
        return <span className="flex items-center gap-1"><Layers3 className="h-4 w-4 text-muted-foreground"/> Etapa: {concepto.nombreEtapaAplicable || 'N/A'}</span>;
      case 'torre':
        return <span className="flex items-center gap-1"><Users className="h-4 w-4 text-muted-foreground"/> Torre: {concepto.nombreTorreAplicable || 'N/A'} (Etapa: {concepto.nombreEtapaAplicable || 'N/A'})</span>;
      default:
        return 'N/A';
    }
  };

  const getFrecuenciaDisplay = (frecuencia: 'eliminar_al_facturar' | 'renovar_mensual') => {
    if (frecuencia === 'eliminar_al_facturar') {
      return <span className="flex items-center gap-1 text-orange-600"><Trash2 className="h-4 w-4"/> Eliminar al Facturar</span>;
    }
    return <span className="flex items-center gap-1 text-green-600"><Repeat className="h-4 w-4"/> Renovar Mensual</span>;
  };
  
  const getTipoConceptoDisplay = (tipo: 'suministro' | 'cuota' | 'otros') => {
    switch (tipo) {
        case 'suministro': return 'Suministro';
        case 'cuota': return 'Cuota';
        case 'otros': return 'Otros';
        default: return 'N/A';
    }
  };

  return (
    <Card className="shadow-lg w-full mt-8 max-w-5xl">
      <CardHeader>
        <div className="flex items-center gap-2">
          <History className="h-6 w-6 text-primary" />
          <CardTitle>Historial de Conceptos Creados (Sesión Actual)</CardTitle>
        </div>
        <CardDescription>
          Listado de los conceptos de gasto que has definido para el condominio: {condominioNombre || "N/A"}.
          Estos conceptos son temporales hasta ser "Activados" (funcionalidad futura).
        </CardDescription>
      </CardHeader>
      <CardContent>
        {conceptos.length === 0 ? (
          <p className="text-muted-foreground text-center py-4">No hay conceptos creados en esta sesión todavía.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Concepto General</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Aplicable A</TableHead>
                  <TableHead>Frecuencia</TableHead>
                  <TableHead className="text-center">Fecha Creación</TableHead>
                  {/* <TableHead className="text-center">Acciones</TableHead> */}
                </TableRow>
              </TableHeader>
              <TableBody>
                {conceptos.map((concepto) => (
                  <TableRow key={concepto.id}>
                    <TableCell className="font-medium max-w-xs truncate" title={concepto.conceptoGeneral}>{concepto.conceptoGeneral}</TableCell>
                    <TableCell>{getTipoConceptoDisplay(concepto.tipoConcepto)}</TableCell>
                    <TableCell>{getAplicableADisplay(concepto)}</TableCell>
                    <TableCell>{getFrecuenciaDisplay(concepto.frecuencia)}</TableCell>
                    <TableCell className="text-center">{concepto.fechaCreacion.toLocaleDateString()}</TableCell>
                    {/* 
                    <TableCell className="text-center">
                      <Button variant="outline" size="sm" onClick={() => alert(`Detalles para: ${concepto.conceptoGeneral}`)}>
                        <Eye className="mr-1 h-3.5 w-3.5"/> Ver/Detallar
                      </Button>
                       Button placeholder for future "Activate" functionality
                       <Button variant="secondary" size="sm" className="ml-2" onClick={() => alert(`Activar: ${concepto.conceptoGeneral}`)}>
                        Activar
                      </Button> 
                    </TableCell>
                    */}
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

export default HistorialConceptosTable;

