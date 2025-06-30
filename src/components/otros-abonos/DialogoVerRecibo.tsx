
"use client";
import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import ReciboPreview from '@/components/recibo/ReciboPreview';
import type {
  DepartamentoInfoPDF,
  CondominioInfoPDF,
  CalculatedReceiptDates,
  ConsumoData,
  CargoItem,
} from '@/app/(authenticated)/recibo-usuario/page';

interface CalculoReciboItem {
  deptoInfo: DepartamentoInfoPDF;
  consumoAguaM3: number;
  conceptosAplicados: { nombre: string; monto: number }[];
  montoTotalReciboSoles: number;
}

interface DialogoVerReciboProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  recibo: CalculoReciboItem | null;
  condominio: CondominioInfoPDF | null;
  calculatedReceiptDates: CalculatedReceiptDates | null;
  isLoading: boolean;
  precioAguaM3: number | null;
}

const DialogoVerRecibo: React.FC<DialogoVerReciboProps> = ({
  isOpen, onOpenChange, recibo, condominio, calculatedReceiptDates, isLoading, precioAguaM3
}) => {
  if (!recibo) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl p-0">
        <DialogHeader className="p-4 border-b">
          <DialogTitle>Vista Previa del Recibo: {recibo.deptoInfo.nombreCliente}</DialogTitle>
          <DialogDescription className="sr-only">
            Este es el detalle del recibo de servicios para el departamento {recibo.deptoInfo.numeroDepto} en {condominio?.nombre}.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[80vh] overflow-y-auto p-4">
            <ReciboPreview
            id="recibo-preview-dialog"
            selectedCondominio={condominio}
            currentDepartamento={recibo.deptoInfo}
            calculatedReceiptDates={calculatedReceiptDates}
            isLoadingBillingConfig={isLoading}
            totalAreaPropiedadesCliente={recibo.deptoInfo.unidades.reduce((s, u) => s + u.area, 0)}
            consumoData={{
                anterior: `${recibo.deptoInfo.lectura_anterior_contometro?.toFixed(3) || 'N/A'} m³`,
                actual: `${recibo.deptoInfo.lectura_actual_contometro?.toFixed(3) || 'N/A'} m³`,
                total: `${recibo.consumoAguaM3.toFixed(3)} m³`,
                totalNumerico: recibo.consumoAguaM3,
            }}
            cargosData={recibo.conceptosAplicados.map(c => ({ concepto: c.nombre, monto: c.monto.toFixed(2) }))}
            totalAPagarData={recibo.montoTotalReciboSoles.toFixed(2)}
            verificacionImagenUrl={recibo.deptoInfo.url_foto_lectura_actual}
            verificacionImagenUrlAnterior={recibo.deptoInfo.url_foto_lectura_anterior}
            precioAguaM3={precioAguaM3}
            />
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default DialogoVerRecibo;
