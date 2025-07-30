
"use client";
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from "@/components/ui/button";
import { Loader2, Eye } from "lucide-react";

interface CalculoReciboItem {
  deptoInfo: {
    id: string;
    etapaId?: string;
    torreId?: string;
    nombreCliente: string;
    etapaNombre?: string;
    torreNombre?: string;
    numeroDepto: string;
  };
  montoTotalReciboSoles: number;
  estadoEmision: 'Pendiente' | 'Generado' | 'Enviado' | 'Error';
  precioAguaM3Aplicado: number | null; // Added
}

interface TablaCierreMesProps {
  cierreMesData: CalculoReciboItem[];
  isLoading: boolean;
  onVerRecibo: (item: CalculoReciboItem) => void;
}

const TablaCierreMes: React.FC<TablaCierreMesProps> = ({ cierreMesData, isLoading, onVerRecibo }) => {
  return (
    <Card className="shadow-lg rounded-2xl">
      <CardHeader>
        <CardTitle>Tabla de Cierre de Mes</CardTitle>
        <CardDescription>Detalle de los montos calculados por departamento. Para generar o enviar, usa los botones globales de arriba.</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center items-center py-10">
            <Loader2 className="h-10 w-10 animate-spin text-primary" /><p className="ml-4 text-muted-foreground">Calculando cierre...</p>
          </div>
        ) : cierreMesData.length === 0 ? (
          <p className="text-muted-foreground text-center py-6">No hay datos para procesar el cierre.</p>
        ) : (
          <div className="overflow-auto max-h-[490px] rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-[250px]">Propietario / Depto.</TableHead>
                  <TableHead className="text-right">Total Recibo (S/.)</TableHead>
                  <TableHead className="text-right">Precio m³ (S/.)</TableHead> {/* New Column */}
                  <TableHead className="text-center">Estado</TableHead>
                  <TableHead className="text-center">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cierreMesData.map((item) => {
                  const compositeId = `${item.deptoInfo.etapaId}-${item.deptoInfo.torreId}-${item.deptoInfo.id}`;
                  return (
                    <TableRow key={compositeId}>
                      <TableCell>
                        <div className="font-medium">{item.deptoInfo.nombreCliente}</div>
                        <div className="text-xs text-muted-foreground">{item.deptoInfo.etapaNombre} - {item.deptoInfo.torreNombre} - {item.deptoInfo.numeroDepto}</div>
                      </TableCell>
                      <TableCell className="text-right font-semibold text-primary">{item.montoTotalReciboSoles.toFixed(2)}</TableCell>
                       <TableCell className="text-right text-xs text-muted-foreground">
                        {item.precioAguaM3Aplicado !== null ? item.precioAguaM3Aplicado.toFixed(3) : 'N/A'}
                      </TableCell>
                      <TableCell className="text-center">
                        <span className={`px-2 py-0.5 text-xs rounded-full ${item.estadoEmision === 'Pendiente' ? 'bg-amber-100 text-amber-700' : item.estadoEmision === 'Generado' ? 'bg-blue-100 text-blue-700' : item.estadoEmision === 'Enviado' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                          {item.estadoEmision}
                        </span>
                      </TableCell>
                      <TableCell className="text-center">
                        <Button variant="outline" size="icon" className="h-8 w-8" title="Ver detalle del recibo" onClick={() => onVerRecibo(item)}>
                          <Eye className="h-4 w-4" />
                        </Button>
                      </TableCell>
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

export default TablaCierreMes;
