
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
import { Loader2, Shield, AlertTriangle } from "lucide-react";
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

  const getNombreEtapaFromId = (etapaId: string): string => {
    const etapa = etapasDisponibles.find(e => e.id === etapaId);
    return etapa?.nombre || etapaId;
  };

  const montoTotalReciboPrincipal = parseFloat(String(suministroDataForDialog.montoTotalRecibo)) || 0;
  let sumaCostosDetalladosConMedidor = 0;
  let saldoAFavorCalculado = 0;

  if (precioM3CalculadoSuministro > 0) {
    (suministroDataForDialog.lecturasEtapas || []).forEach(etapa => {
        const la = parseFloat(String(etapa.lecturaAnterior));
        const lc = parseFloat(String(etapa.lecturaActual));
        if (!isNaN(la) && !isNaN(lc) && lc >= la) { // Cambiado lc > la a lc >= la
            sumaCostosDetalladosConMedidor += (lc - la) * precioM3CalculadoSuministro;
        }
    });
    (suministroDataForDialog.lecturasAreasComunes || []).forEach(ac => {
        if (ac.tieneLecturaPropia) {
            const la = parseFloat(String(ac.lecturaAnterior));
            const lc = parseFloat(String(ac.lecturaActual));
            if (!isNaN(la) && !isNaN(lc) && lc >= la) { // Cambiado lc > la a lc >= la
                sumaCostosDetalladosConMedidor += (lc - la) * precioM3CalculadoSuministro;
            }
        }
    });
    (suministroDataForDialog.lecturasGaritas || []).forEach(ga => {
        if (ga.tieneLecturaPropia) {
            const la = parseFloat(String(ga.lecturaAnterior));
            const lc = parseFloat(String(ga.lecturaActual));
            if (!isNaN(la) && !isNaN(lc) && lc >= la) { // Cambiado lc > la a lc >= la
                sumaCostosDetalladosConMedidor += (lc - la) * precioM3CalculadoSuministro;
            }
        }
    });
  }
  saldoAFavorCalculado = montoTotalReciboPrincipal - sumaCostosDetalladosConMedidor;
  const costosDetalladosExcedenPrincipal = saldoAFavorCalculado < -0.001; // True si hay saldo a favor significativo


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
          {costosDetalladosExcedenPrincipal && (
            <div className="p-3 mb-3 border border-destructive bg-destructive/10 rounded-md text-destructive-foreground">
                <div className="flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 mt-0.5 flex-shrink-0" />
                    <div>
                        <p className="font-semibold">Advertencia de Inconsistencia (Saldo a Favor)</p>
                        <p>La suma de los costos de las unidades con medidor propio (S/. {sumaCostosDetalladosConMedidor.toFixed(2)}) es mayor que el Monto Total del Recibo Principal (S/. {montoTotalReciboPrincipal.toFixed(2)}). Se generará un saldo a favor de <strong className="font-bold">S/. {Math.abs(saldoAFavorCalculado).toFixed(2)}</strong>, que se distribuirá a las unidades sin medidor propio.</p>
                    </div>
                </div>
            </div>
          )}
          <div className="border-b pb-2 mb-2">
            <p className="font-semibold text-sm text-primary mb-1">Resumen Suministro Principal:</p>
            <p><strong>Número Suministro:</strong> {suministroDataForDialog.numeroSuministro || 'N/A'}</p>
            <p><strong>Lect. Anterior General:</strong> {suministroDataForDialog.lecturaAnterior?.toFixed(3) ?? '0.000'} m³</p>
            <p><strong>Lect. Actual General:</strong> {suministroDataForDialog.lecturaActual?.toFixed(3) ?? '0.000'} m³</p>
            <p><strong>Consumo General:</strong> {consumoCalculadoSuministro.toFixed(3)} m³</p>
            <p><strong>Monto Total Recibo:</strong> S/. {suministroDataForDialog.montoTotalRecibo?.toFixed(2) ?? '0.00'}</p>
            <p className="font-semibold text-primary"><strong>Precio por m³ Calculado:</strong> S/. {precioM3CalculadoSuministro.toFixed(3)}</p>
          </div>

          {suministroDataForDialog.lecturasEtapas && suministroDataForDialog.lecturasEtapas.length > 0 && (
            <div className="border-b pb-2 mb-2">
              <p className="font-semibold text-sm text-primary mb-1">Lecturas de Etapas:</p>
              {suministroDataForDialog.lecturasEtapas.map((et, i) => {
                const nombreEtapa = getNombreEtapaFromId(et.etapaId || "");
                const consumo = (et.lecturaActual && et.lecturaAnterior && et.lecturaActual >= et.lecturaAnterior) ? et.lecturaActual - et.lecturaAnterior : 0;
                return (
                  <p key={`confirm-et-${i}`} className="pl-2">
                    - <strong className="text-foreground/80">{nombreEtapa}</strong>: 
                    Lect. Ant: {et.lecturaAnterior?.toFixed(3) ?? 'N/A'} m³, 
                    Lect. Act: {et.lecturaActual?.toFixed(3) ?? 'N/A'} m³, 
                    Consumo: {consumo.toFixed(3)} m³.
                  </p>
                );
              })}
            </div>
          )}

          {suministroDataForDialog.lecturasAreasComunes && suministroDataForDialog.lecturasAreasComunes.length > 0 && (
            <div className="border-b pb-2 mb-2">
              <p className="font-semibold text-sm text-primary mb-1">Lecturas de Áreas Comunes:</p>
              {suministroDataForDialog.lecturasAreasComunes.map((ac, i) => {
                const keyParts = ac.areaComunSelectionKey?.split(':');
                const nombreAC = keyParts && keyParts.length === 3 ? keyParts[2] : ac.areaComunSelectionKey || "Desconocida";
                const consumo = (ac.tieneLecturaPropia && ac.lecturaActual && ac.lecturaAnterior && ac.lecturaActual >= ac.lecturaAnterior) ? ac.lecturaActual - ac.lecturaAnterior : 0;
                return (
                  <p key={`confirm-ac-${i}`} className="pl-2">
                    - <strong className="text-foreground/80">{nombreAC}</strong>: 
                    {ac.tieneLecturaPropia ? ` Consumo ${consumo.toFixed(3)} m³ (Lect. Ant: ${ac.lecturaAnterior?.toFixed(3) ?? 'N/A'}, Act: ${ac.lecturaActual?.toFixed(3) ?? 'N/A'})` : ' Sin lectura propia'}. 
                    Distribuir por: {ac.distribucionCosto === 'numero_unidades' ? `N° Unidades (${ac.numeroUnidadesParaDistribucion || 'N/A'})` : '% Participación'}.
                  </p>
                );
              })}
            </div>
          )}

          {suministroDataForDialog.lecturasGaritas && suministroDataForDialog.lecturasGaritas.length > 0 && (
            <div className="border-b pb-2 mb-2">
              <p className="font-semibold text-sm text-primary mb-1">Lecturas de Garitas:</p>
              {suministroDataForDialog.lecturasGaritas.map((ga, i) => {
                const keyParts = ga.garitaSelectionKey?.split(':');
                const nombreGA = keyParts && keyParts.length === 3 ? keyParts[2] : ga.garitaSelectionKey || "Desconocida";
                const consumo = (ga.tieneLecturaPropia && ga.lecturaActual && ga.lecturaAnterior && ga.lecturaActual >= ga.lecturaAnterior) ? ga.lecturaActual - ga.lecturaAnterior : 0;
                return (
                  <p key={`confirm-ga-${i}`} className="pl-2">
                    - <strong className="text-foreground/80">{nombreGA}</strong>: 
                    {ga.tieneLecturaPropia ? ` Consumo ${consumo.toFixed(3)} m³ (Lect. Ant: ${ga.lecturaAnterior?.toFixed(3) ?? 'N/A'}, Act: ${ga.lecturaActual?.toFixed(3) ?? 'N/A'})` : ' Sin lectura propia'}. 
                    Distribuir por: {ga.distribucionCosto === 'numero_unidades' ? `N° Unidades (${ga.numeroUnidadesParaDistribucion || 'N/A'})` : '% Participación'}.
                  </p>
                );
              })}
            </div>
          )}
          {(!suministroDataForDialog.lecturasEtapas || suministroDataForDialog.lecturasEtapas.length === 0) &&
           (!suministroDataForDialog.lecturasAreasComunes || suministroDataForDialog.lecturasAreasComunes.length === 0) &&
           (!suministroDataForDialog.lecturasGaritas || suministroDataForDialog.lecturasGaritas.length === 0) && (
            <p className="text-muted-foreground italic">No se han ingresado lecturas detalladas para etapas, áreas comunes o garitas.</p>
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


