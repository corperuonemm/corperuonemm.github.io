
"use client";

import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { collection, query, orderBy, getDocs, Timestamp } from 'firebase/firestore';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

interface DeptoInfo {
  id: string;
  etapaId: string;
  torreId: string;
  deptoId: string;
  nombreCompleto: string;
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
  reciboId: string | null;
  condominioId: string | undefined;
}

const HistorialPagosDialog: React.FC<HistorialPagosDialogProps> = ({
  isOpen,
  onOpenChange,
  deptoInfo,
  reciboId,
  condominioId,
}) => {
  const [pagos, setPagos] = useState<Pago[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (!isOpen || !deptoInfo || !reciboId || !condominioId) {
      setPagos([]);
      return;
    }

    const fetchPagos = async () => {
      setIsLoading(true);
      try {
        const pagosPath = `condominios/${condominioId}/etapas/${deptoInfo.etapaId}/torres/${deptoInfo.torreId}/departamentos/${deptoInfo.deptoId}/recibos_historicos/${reciboId}/pagos`;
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
  }, [isOpen, deptoInfo, reciboId, condominioId, toast]);

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Historial de Pagos del Recibo</DialogTitle>
          <DialogDescription>
            Detalle de todos los pagos registrados para el recibo del periodo <strong>{reciboId}</strong> del departamento {deptoInfo?.nombreCompleto}.
          </DialogDescription>
        </DialogHeader>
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
