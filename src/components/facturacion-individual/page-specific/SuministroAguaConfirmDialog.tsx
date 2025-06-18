
"use client";

import type React from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription as AlertDialogPrimDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Loader2, Shield } from "lucide-react";
import type { SuministroAguaFormValues, EtapaConDetallesInfo } from '@/app/(authenticated)/facturacion-individual/page';

interface SuministroAguaConfirmDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  selectedCondominioNombre: string | undefined;
  suministroDataForDialog: SuministroAguaFormValues | null;
  consumoCalculadoSuministro: number;
  precioM3CalculadoSuministro: number;
  etapasDisponibles: EtapaConDetallesInfo[];
  onSubmitSuministroAgua: (data: SuministroAguaFormValues) => Promise<void>;
  isSubmittingSuministro: boolean;
}

const SuministroAguaConfirmDialog: React.FC<SuministroAguaConfirmDialogProps> = ({
  isOpen,
  onOpenChange,
  selectedCondominioNombre,
  suministroDataForDialog,
  consumoCalculadoSuministro,
  precioM3CalculadoSuministro,
  etapasDisponibles,
  onSubmitSuministroAgua,
  isSubmittingSuministro,
}) => {
  if (!suministroDataForDialog) return null;

  return (
    <AlertDialog open={isOpen} onOpenChange={onOpenChange}>
      <AlertDialogContent className="sm:max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2"><Shield className="h-5 w-5 text-primary" />Confirmar Guardado de Datos del Recibo de Agua</AlertDialogTitle>
          <AlertDialogPrimDescription>
            Por favor, revisa los datos antes de confirmar. Estos valores se usarán para los cálculos de facturación del mes actual para <strong className="text-foreground">{selectedCondominioNombre}</strong>.
          </AlertDialogPrimDescription>
        </AlertDialogHeader>
        <div className="max-h-[50vh] overflow-y-auto text-xs space-y-3 pr-2">
          <p><strong>Suministro Principal:</strong> {suministroDataForDialog.numeroSuministro}</p>
          <p><strong>Lect. Anterior General:</strong> {suministroDataForDialog.lecturaAnterior?.toFixed(3) ?? 'N/A'} m³</p>
          <p><strong>Lect. Actual General:</strong> {suministroDataForDialog.lecturaActual?.toFixed(3) ?? 'N/A'} m³</p>
          <p><strong>Consumo General:</strong> {consumoCalculadoSuministro.toFixed(3)} m³</p>
          <p><strong>Monto Total Recibo:</strong> S/. {suministroDataForDialog.montoTotalRecibo?.toFixed(2) ?? 'N/A'}</p>
          <p className="font-semibold text-primary"><strong>Precio por m³ Calculado:</strong> S/. {precioM3CalculadoSuministro.toFixed(3)}</p>

          {suministroDataForDialog.incluirEtapasEnDistribucion && suministroDataForDialog.lecturasEtapas && suministroDataForDialog.lecturasEtapas.length > 0 && (
            <div className="mt-2 pt-2 border-t">
              <p className="font-semibold">Distribución por Etapas:</p>
              {suministroDataForDialog.lecturasEtapas.map((et, i) => {
                const etapaInfo = etapasDisponibles.find(e => e.id === et.etapaId);
                const consumo = (et.tieneLecturaPropia && et.lecturaActual && et.lecturaAnterior && et.lecturaActual >= et.lecturaAnterior) ? et.lecturaActual - et.lecturaAnterior : 0;
                return (<p key={`confirm-et-${i}`}>- {etapaInfo?.nombre || et.etapaId}: Consumo {consumo.toFixed(3)} m³.</p>);
              })}
            </div>
          )}
          {suministroDataForDialog.incluirAreasComunesEnDistribucion && suministroDataForDialog.lecturasAreasComunes && suministroDataForDialog.lecturasAreasComunes.length > 0 && (
            <div className="mt-2 pt-2 border-t">
              <p className="font-semibold">Distribución por Áreas Comunes:</p>
              {suministroDataForDialog.lecturasAreasComunes.map((ac, i) => {
                const keyParts = ac.areaComunSelectionKey?.split(':');
                const nombreAC = keyParts && keyParts.length === 3 ? keyParts[2] : ac.areaComunSelectionKey || "Desconocida";
                const consumo = (ac.tieneLecturaPropia && ac.lecturaActual && ac.lecturaAnterior && ac.lecturaActual >= ac.lecturaAnterior) ? ac.lecturaActual - ac.lecturaAnterior : 0;
                return (<p key={`confirm-ac-${i}`}>- {nombreAC}: {ac.tieneLecturaPropia ? `Consumo ${consumo.toFixed(3)} m³` : 'Sin lectura propia'}. Distribuir por {ac.distribucionCosto === 'numero_unidades' ? `N° Unidades (${ac.numeroUnidadesParaDistribucion || 'N/A'})` : '% Participación'}.</p>);
              })}
            </div>
          )}
          {suministroDataForDialog.incluirGaritasEnDistribucion && suministroDataForDialog.lecturasGaritas && suministroDataForDialog.lecturasGaritas.length > 0 && (
            <div className="mt-2 pt-2 border-t">
              <p className="font-semibold">Distribución por Garitas:</p>
              {suministroDataForDialog.lecturasGaritas.map((ga, i) => {
                const keyParts = ga.garitaSelectionKey?.split(':');
                const nombreGA = keyParts && keyParts.length === 3 ? keyParts[2] : ga.garitaSelectionKey || "Desconocida";
                const consumo = (ga.tieneLecturaPropia && ga.lecturaActual && ga.lecturaAnterior && ga.lecturaActual >= ga.lecturaAnterior) ? ga.lecturaActual - ga.lecturaAnterior : 0;
                return (<p key={`confirm-ga-${i}`}>- {nombreGA}: {ga.tieneLecturaPropia ? `Consumo ${consumo.toFixed(3)} m³` : 'Sin lectura propia'}. Distribuir por {ga.distribucionCosto === 'numero_unidades' ? `N° Unidades (${ga.numeroUnidadesParaDistribucion || 'N/A'})` : '% Participación'}.</p>);
              })}
            </div>
          )}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => { onOpenChange(false); }} disabled={isSubmittingSuministro}>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={() => onSubmitSuministroAgua(suministroDataForDialog)} disabled={isSubmittingSuministro}>
            {isSubmittingSuministro ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Confirmar Guardado
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default SuministroAguaConfirmDialog;
