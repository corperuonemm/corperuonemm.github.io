
"use client";

import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, Info, FileEdit, Calendar, User, DollarSign, StickyNote } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { collection, query, orderBy, getDocs, Timestamp } from 'firebase/firestore';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Badge } from "@/components/ui/badge";
import { Separator } from '@/components/ui/separator';

// --- Type Definitions ---
interface DeptoInfo {
  id: string;
  etapaId: string;
  torreId: string;
  deptoId: string;
  nombreCompleto: string;
}

interface Adjustment {
  tipo: 'anulado' | 'reducido' | 'aumentado';
  nota: string;
  montoAjuste?: number;
  fecha: Timestamp;
  realizadoPor: string;
}

interface ReceiptInfo {
  id: string;
  periodo: string;
  montoTotal: number;
  historialAjustes?: Adjustment[];
}

export interface Pago {
  id?: string;
  montoPagado: number;
  fechaPago: Timestamp;
  metodoPago: 'efectivo' | 'banco' | 'saldo_favor';
  numeroOperacion?: string | null;
  saldosAFavorAplicados?: { reciboOrigenId: string; montoAplicado: number }[];
  realizadoPor?: string;
}

interface HistorialPagosDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  deptoInfo: DeptoInfo | null;
  recibo: ReceiptInfo | null;
  condominioId: string | undefined;
}

const HistorialPagosDialog: React.FC<HistorialPagosDialogProps> = ({
  isOpen,
  onOpenChange,
  deptoInfo,
  recibo,
  condominioId,
}) => {
  const [pagos, setPagos] = useState<Pago[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (!isOpen || !deptoInfo || !recibo?.id || !condominioId) {
      setPagos([]);
      return;
    }

    const fetchPagos = async () => {
      setIsLoading(true);
      try {
        const pagosPath = `condominios/${condominioId}/etapas/${deptoInfo.etapaId}/torres/${deptoInfo.torreId}/departamentos/${deptoInfo.deptoId}/recibos_historicos/${recibo?.id}/pagos`;
        const q = query(collection(db, pagosPath), orderBy("fechaPago", "desc"));
        const querySnapshot = await getDocs(q);
        
        const fetchedPagos = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Pago));
        setPagos(fetchedPagos);
      } catch (error) {
        console.error("Error fetching payment history:", error);
        toast({ title: "Error", description: "No se pudo cargar el historial de pagos.", variant: "destructive" });
      } finally {
        setIsLoading(false);
      }
    };

    fetchPagos();
  }, [isOpen, deptoInfo, recibo?.id, condominioId, toast]);
  
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Historial de Pagos y Ajustes del Recibo</DialogTitle>
          <DialogDescription>
            Detalle de movimientos para el recibo del periodo <strong>{recibo?.periodo}</strong> del departamento {deptoInfo?.nombreCompleto}.
          </DialogDescription>
        </DialogHeader>
        
        <div className="max-h-[60vh] overflow-y-auto space-y-4">
          
          <div>
            <h3 className="text-sm font-semibold mb-2 text-primary flex items-center gap-2">
              <FileEdit className="h-4 w-4" />
              Historial de Ajustes
            </h3>
            {isLoading ? (
               <div className="flex justify-center items-center py-4"><Loader2 className="h-5 w-5 animate-spin"/></div>
            ) : recibo?.historialAjustes && recibo.historialAjustes.length > 0 ? (
              <div className="space-y-2 text-xs">
                {recibo.historialAjustes.map((ajuste, index) => {
                  const ajusteTipoText = ajuste.tipo.charAt(0).toUpperCase() + ajuste.tipo.slice(1);
                  return (
                    <div key={index} className="p-2 border rounded-md bg-muted/50">
                      <div className="flex justify-between items-start">
                        <Badge variant={ajuste.tipo === 'anulado' ? 'destructive' : 'secondary'} className="capitalize">{ajusteTipoText}</Badge>
                        <div className="text-right">
                          <p className="font-semibold text-foreground">S/. {ajuste.montoAjuste?.toFixed(2) || '0.00'}</p>
                          <p className="text-muted-foreground text-[10px]">{format(ajuste.fecha.toDate(), 'dd/MM/yy HH:mm')}</p>
                        </div>
                      </div>
                      <p className="text-muted-foreground mt-1 text-[11px]"><strong className="text-foreground/80">Nota:</strong> {ajuste.nota}</p>
                      <p className="text-muted-foreground text-[10px] text-right">Por: {ajuste.realizadoPor}</p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-center text-muted-foreground text-xs py-4">No se encontraron ajustes para este recibo.</p>
            )}
          </div>
          
          <Separator />
          
          <div>
            <h3 className="text-sm font-semibold mb-2 text-primary flex items-center gap-2">
              Historial de Pagos
            </h3>
            {isLoading ? (
              <div className="flex justify-center items-center py-8"><Loader2 className="h-6 w-6 animate-spin"/></div>
            ) : pagos.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No se encontraron pagos para este recibo.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Método</TableHead>
                    <TableHead>Detalle</TableHead>
                    <TableHead className="text-right">Monto (S/.)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagos.map((pago) => (
                    <TableRow key={pago.id}>
                      <TableCell className="text-xs">{pago.fechaPago ? format(pago.fechaPago.toDate(), 'dd/MM/yyyy HH:mm', { locale: es }) : 'N/A'}</TableCell>
                      <TableCell className="text-xs capitalize">{pago.metodoPago}</TableCell>
                      <TableCell className="text-xs">
                        {pago.metodoPago === 'banco' && `Op: ${pago.numeroOperacion || 'N/A'}`}
                        {pago.metodoPago === 'saldo_favor' && `Crédito aplicado`}
                      </TableCell>
                      <TableCell className="text-right font-medium text-xs">{(pago.montoPagado || 0).toFixed(2)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default HistorialPagosDialog;
