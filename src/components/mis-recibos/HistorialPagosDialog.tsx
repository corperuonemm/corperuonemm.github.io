
"use client";

import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, Info } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { collection, query, orderBy, getDocs, Timestamp } from 'firebase/firestore';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

// Duplicated from mis-recibos page - could be shared
interface DeptoInfo {
  id: string;
  etapaId: string;
  torreId: string;
  deptoId: string;
  nombreCompleto: string;
}

interface ReceiptInfo {
  id: string;
  periodo: string;
  ajuste?: 'anulado' | 'reducido' | 'aumentado';
  notaAjuste?: string;
  montoAjuste?: number; // Added this field
  montoTotal: number;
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
  
  const ajusteText = recibo?.ajuste ? {
      anulado: `Recibo ANULADO`,
      reducido: `Monto REDUCIDO en S/. ${recibo.montoAjuste?.toFixed(2) || '0.00'}`,
      aumentado: `Monto AUMENTADO en S/. ${recibo.montoAjuste?.toFixed(2) || '0.00'}`
  }[recibo.ajuste] : null;

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Historial de Pagos y Ajustes del Recibo</DialogTitle>
          <DialogDescription>
            Detalle de movimientos para el recibo del periodo <strong>{recibo?.periodo}</strong> del departamento {deptoInfo?.nombreCompleto}.
          </DialogDescription>
        </DialogHeader>

        {recibo?.ajuste && (
          <div className="p-3 my-2 border-l-4 border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-800 dark:text-blue-300">
            <div className="flex items-start gap-2">
              <Info className="h-5 w-5 mt-0.5 flex-shrink-0" />
              <div>
                <h4 className="font-semibold">{ajusteText}</h4>
                {recibo.notaAjuste && <p className="text-xs mt-1"><strong>Nota:</strong> {recibo.notaAjuste}</p>}
              </div>
            </div>
          </div>
        )}

        <div className="max-h-[60vh] overflow-y-auto">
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
      </DialogContent>
    </Dialog>
  );
};

export default HistorialPagosDialog;
