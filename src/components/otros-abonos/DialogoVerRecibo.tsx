"use client";
import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import ReciboPreview from '@/components/recibo/ReciboPreview';
import { Button } from '@/components/ui/button';
import { Download, Loader2 } from 'lucide-react';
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
  isHistorical?: boolean;
  onDownload?: () => void;
}

const DialogoVerRecibo: React.FC<DialogoVerReciboProps> = ({
  isOpen, onOpenChange, recibo, condominio, calculatedReceiptDates, isLoading, precioAguaM3, isHistorical = false, onDownload
}) => {
  if (!recibo) return null;
  const [isGeneratingPdf, setIsGeneratingPdf] = React.useState(false);


  const handleDownloadClick = async () => {
    if (onDownload) {
        setIsGeneratingPdf(true);
        // The onDownload function is expected to be async and will handle the PDF generation logic.
        try {
          await onDownload();
        } catch (error) {
          console.error("Error during PDF download process:", error);
          // Toast message for error should be handled inside the onDownload implementation itself.
        } finally {
          setIsGeneratingPdf(false);
        }
    }
  };


  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl p-0">
        <DialogHeader className="p-4 border-b">
          <DialogTitle>Vista Previa del Recibo: {recibo.deptoInfo.nombreCliente}</DialogTitle>
          <DialogDescription className="sr-only">
            Este es el detalle del recibo de servicios para el departamento {recibo.deptoInfo.numeroDepto} en {condominio?.nombre}.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[70vh] overflow-y-auto p-4">
            <ReciboPreview
            id="recibo-preview-dialog"
            selectedCondominio={condominio}
            currentDepartamento={recibo.deptoInfo}
            calculatedReceiptDates={calculatedReceiptDates}
            isLoadingBillingConfig={isLoading}
            totalAreaPropiedadesCliente={(recibo.deptoInfo?.unidades || []).reduce((s, u) => s + (u.area || 0), 0)}
            consumoData={{
                anterior: `${recibo.deptoInfo.lectura_anterior_contometro?.toFixed(3) || 'N/A'} m³`,
                actual: `${recibo.deptoInfo.lectura_actual_contometro?.toFixed(3) || 'N/A'} m³`,
                total: `${(recibo.consumoAguaM3 ?? 0).toFixed(3)} m³`,
                totalNumerico: recibo.consumoAguaM3 ?? 0,
            }}
            cargosData={(recibo.conceptosAplicados || []).map(c => ({ concepto: c.nombre, monto: (c.monto || 0).toFixed(2) }))}
            totalAPagarData={(recibo.montoTotalReciboSoles || 0).toFixed(2)}
            verificacionImagenUrl={recibo.deptoInfo.url_foto_lectura_actual}
            verificacionImagenUrlAnterior={recibo.deptoInfo.url_foto_lectura_anterior}
            precioAguaM3={precioAguaM3}
            isHistorical={isHistorical}
            />
        </div>
         {onDownload && (
            <DialogFooter className="p-4 border-t">
                 <Button onClick={handleDownloadClick} disabled={isGeneratingPdf}>
                    {isGeneratingPdf ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                    {isGeneratingPdf ? 'Generando...' : 'Descargar PDF'}
                </Button>
            </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default DialogoVerRecibo;
