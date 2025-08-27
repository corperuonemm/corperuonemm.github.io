
"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { useFormContext, type UseFieldArrayReturn } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Layers, Trash, CalendarDays, ShieldAlert, AlertTriangle, Loader2, Calculator } from "lucide-react";
import type { SuministroAguaFormValues, SuministroAguaDataFirestore, EtapaConDetallesInfo } from '@/app/(authenticated)/facturacion-individual/page';
import type { DepartamentoData as FirestoreDepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";

import { cn } from '@/lib/utils';
import { Label } from "@/components/ui/label";
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { db } from '@/lib/firebase';
import { collection, getDocs, query as firebaseQuery } from 'firebase/firestore';

interface DistribucionEtapasSectionProps {
  selectedCondominioId: string | undefined;
  etapasLecturasFields: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasEtapas", "id">['fields'];
  appendEtapaLectura: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasEtapas", "id">['append'];
  removeEtapaLectura: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasEtapas", "id">['remove'];
  memoizedDropdownOptionsEtapas: { value: string; label: string; }[];
  isLoadingEtapas: boolean;
  precioM3CalculadoSuministro: number;
  isEditingExistingSuministro: boolean;
  // forceUnlockAllSubUnitAnteriores is no longer needed for this component's direct inputs
  isLocked: boolean;
  historialSuministrosAgua: SuministroAguaDataFirestore[];
  currentSuministroNumero: string | undefined;
}

const DistribucionEtapasSection: React.FC<DistribucionEtapasSectionProps> = ({
  selectedCondominioId,
  etapasLecturasFields,
  appendEtapaLectura,
  removeEtapaLectura,
  memoizedDropdownOptionsEtapas,
  isLoadingEtapas,
  precioM3CalculadoSuministro,
  isEditingExistingSuministro,
  isLocked,
  historialSuministrosAgua,
  currentSuministroNumero,
}) => {
  const { control, watch, getValues, setValue } = useFormContext<SuministroAguaFormValues>();
  const watchedAllLecturasEtapas = watch("lecturasEtapas");

  const [advertenciasEtapa, setAdvertenciasEtapa] = useState<Record<number, string | null>>({});
  const [loadingSumasEtapa, setLoadingSumasEtapa] = useState<Record<number, boolean>>({});

  const fetchAndSetSummedReadingsForEtapa = useCallback(async (etapaId: string, rowIndex: number) => {
    if (!selectedCondominioId) return;
    
    setLoadingSumasEtapa(prev => ({ ...prev, [rowIndex]: true }));

    let sumAnterior = 0;
    let sumActual = 0;

    try {
      const torresCollectionRef = collection(db, "condominios", selectedCondominioId, "etapas", etapaId, "torres");
      const torresSnapshot = await getDocs(torresCollectionRef);

      for (const torreDoc of torresSnapshot.docs) {
        const deptosCollectionRef = collection(db, "condominios", selectedCondominioId, "etapas", etapaId, "torres", torreDoc.id, "departamentos");
        const deptosSnapshot = await getDocs(deptosCollectionRef);
        deptosSnapshot.forEach((deptoDoc) => {
          const data = deptoDoc.data() as FirestoreDepartamentoData;
          if (typeof data.lectura_anterior_contometro === 'number' && !isNaN(data.lectura_anterior_contometro)) {
            sumAnterior += data.lectura_anterior_contometro;
          }
          if (typeof data.lectura_actual_contometro === 'number' && !isNaN(data.lectura_actual_contometro)) {
            sumActual += data.lectura_actual_contometro;
          }
        });
      }
      // Always set the calculated values since the fields are read-only
      setValue(`lecturasEtapas.${rowIndex}.lecturaAnterior`, parseFloat(sumAnterior.toFixed(3)), { shouldValidate: true });
      setValue(`lecturasEtapas.${rowIndex}.lecturaActual`, parseFloat(sumActual.toFixed(3)), { shouldValidate: true });

    } catch (error) {
      console.error("Error fetching summed readings for etapa:", error);
    } finally {
      setLoadingSumasEtapa(prev => ({ ...prev, [rowIndex]: false }));
    }
  }, [selectedCondominioId, setValue]);


  const checkEtapaWarning = useCallback((selectedEtapaId: string | null | undefined, rowIndex: number) => {
    let newWarning: string | null = null;
    if (selectedEtapaId && historialSuministrosAgua && currentSuministroNumero !== undefined) {
        const suministroConflictivo = historialSuministrosAgua.find(suministro => {
            if (isEditingExistingSuministro && suministro.numeroSuministroPrincipal === currentSuministroNumero) return false;
            if (!isEditingExistingSuministro && suministro.numeroSuministroPrincipal === currentSuministroNumero) return false;
            return suministro.lecturasEtapas?.some(et => et.etapaId === selectedEtapaId);
        });
        if (suministroConflictivo) {
            newWarning = `Advertencia: Etapa ya registrada en Suministro N° ${suministroConflictivo.numeroSuministroPrincipal}.`;
        }
    }
    setAdvertenciasEtapa(prev => {
        if (prev[rowIndex] !== newWarning) {
            const newAdvertenciasState = { ...prev };
            newAdvertenciasState[rowIndex] = newWarning;
            return newAdvertenciasState;
        }
        return prev;
    });
  }, [historialSuministrosAgua, currentSuministroNumero, isEditingExistingSuministro]);

  const watchedEtapaIdsString = JSON.stringify(watchedAllLecturasEtapas?.map(l => l.etapaId) || []);

  useEffect(() => {
    watchedAllLecturasEtapas?.forEach((lectura, index) => {
        checkEtapaWarning(lectura.etapaId, index);
    });
    setAdvertenciasEtapa(prev => {
        const newAdvertencias = { ...prev };
        let changed = false;
        Object.keys(newAdvertencias).forEach(keyStr => {
            const keyIndex = parseInt(keyStr, 10);
            if (keyIndex >= (watchedAllLecturasEtapas?.length || 0)) {
                delete newAdvertencias[keyIndex];
                changed = true;
            }
        });
        return changed ? newAdvertencias : prev;
    });
  }, [watchedEtapaIdsString, historialSuministrosAgua, currentSuministroNumero, checkEtapaWarning, watchedAllLecturasEtapas?.length]);


  return (
    <>
      <div className="space-y-3">
        <Label className="flex items-center gap-2 text-base font-semibold text-foreground">
          <Layers className="h-5 w-5 text-primary" />
          Lecturas de Medidores Generales de Etapas (Calculado)
        </Label>
        {etapasLecturasFields.map((item, index) => {
          const currentItemEtapaId = watchedAllLecturasEtapas?.[index]?.etapaId;
          const isEtapaSelected = !!currentItemEtapaId;
          const currentLecturaEtapa = watchedAllLecturasEtapas?.[index];
          let consumoEtapa_Num = 0;
          let costoEstimadoEtapa_Num = 0;

          if (isEtapaSelected && currentLecturaEtapa) {
              const lectAntEtapa = Number(currentLecturaEtapa.lecturaAnterior);
              const lectActEtapa = Number(currentLecturaEtapa.lecturaActual);
              if (!isNaN(lectActEtapa) && !isNaN(lectAntEtapa) && lectActEtapa >= lectAntEtapa) {
                  consumoEtapa_Num = lectActEtapa - lectAntEtapa;
                  if (precioM3CalculadoSuministro > 0) {
                      costoEstimadoEtapa_Num = consumoEtapa_Num * precioM3CalculadoSuministro;
                  }
              }
          }
          const displayConsumoEtapa = isEtapaSelected ? `${consumoEtapa_Num.toFixed(3)} m³` : 'N/A';
          const displayCostoEstimadoEtapa = isEtapaSelected ? `S/. ${costoEstimadoEtapa_Num.toFixed(2)}` : 'S/. 0.00';
          const availableEtapaOptions = memoizedDropdownOptionsEtapas.filter(
            option => (option.value === currentItemEtapaId) || !watchedAllLecturasEtapas?.some((otherItem, otherItemIndex) => otherItemIndex !== index && otherItem.etapaId === option.value)
          );

          return (
            <Card key={item.id} className="p-3 bg-muted/30 rounded-2xl">
              <div className="flex justify-between items-center mb-2">
                <FormField
                  control={control}
                  name={`lecturasEtapas.${index}.etapaId`}
                  render={({ field: etapaField }) => (
                    <FormItem className="flex-1 mr-2">
                      <Select
                        onValueChange={(value) => {
                          etapaField.onChange(value);
                          checkEtapaWarning(value, index);
                          // Clear values when changing etapa to prevent stale data
                          setValue(`lecturasEtapas.${index}.lecturaAnterior`, undefined, { shouldValidate: true });
                          setValue(`lecturasEtapas.${index}.lecturaActual`, undefined, { shouldValidate: true });
                        }}
                        value={etapaField.value || ""}
                        disabled={isLoadingEtapas || memoizedDropdownOptionsEtapas.length === 0 || isLocked}
                      >
                        <FormControl><SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Seleccionar Etapa" /></SelectTrigger></FormControl>
                        <SelectContent>
                          {availableEtapaOptions.map(opt => <SelectItem key={opt.value} value={opt.value} className="text-xs">{opt.label}</SelectItem>)}
                          {availableEtapaOptions.length === 0 && !currentItemEtapaId && (<div className="p-2 text-xs text-muted-foreground text-center">No hay más etapas.</div>)}
                        </SelectContent>
                      </Select>
                      {advertenciasEtapa[index] && (<p className="text-xs text-amber-600 dark:text-amber-500 mt-1 flex items-center gap-1"><AlertTriangle size={12} /> {advertenciasEtapa[index]}</p>)}
                      <FormMessage />
                    </FormItem>
                  )}
                />
                 <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 flex-shrink-0"
                  onClick={() => fetchAndSetSummedReadingsForEtapa(currentItemEtapaId || '', index)}
                  disabled={!isEtapaSelected || loadingSumasEtapa[index]}
                  title="Calcular/actualizar sumatoria de lecturas de esta etapa"
                >
                  {loadingSumasEtapa[index] ? <Loader2 className="h-4 w-4 animate-spin" /> : <Calculator className="h-4 w-4" />}
                </Button>
                <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => removeEtapaLectura(index)} disabled={isLocked}><Trash className="h-4 w-4 text-destructive" /></Button>
              </div>
              <fieldset disabled={true} className="opacity-70">
                <div className={cn("grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs")}>
                  <FormField control={control} name={`lecturasEtapas.${index}.lecturaAnterior`} render={({ field: laField }) => (
                      <FormItem>
                        <div className="text-[11px] flex items-center gap-1 py-1">Lect. Anterior Etapa (m³)</div>
                          <FormControl><Input type="number" step="0.001" placeholder="Calculado" {...laField} value={laField.value === undefined || laField.value === null ? "" : laField.value.toFixed(3)} readOnly disabled className="h-7 flex-grow bg-background/50"/></FormControl>
                          <FormMessage />
                      </FormItem>
                  )} />
                  <FormField control={control} name={`lecturasEtapas.${index}.fechaLecturaAnterior`} render={({ field: dateField }) => (
                      <FormItem className="flex flex-col"><div className="text-[11px] mt-1 mb-0.5">Fecha Lect. Anterior</div>
                        <Popover><PopoverTrigger asChild><FormControl><Button variant={"outline"} className={cn("h-7 w-full justify-start text-left font-normal text-xs", !dateField.value && "text-muted-foreground", "bg-background/50")} disabled={true}><CalendarDays className="mr-1 h-3 w-3" />{dateField.value ? format(dateField.value, "PPP", {locale: es}) : <span>N/A (Solo Visual)</span>}</Button></FormControl></PopoverTrigger>
                        </Popover><FormMessage /></FormItem>
                  )} />
                  <FormField control={control} name={`lecturasEtapas.${index}.lecturaActual`} render={({ field: lcField }) => (<FormItem>
                      <Label className="text-[11px] flex items-center gap-1">Lect. Actual Etapa (m³)</Label>
                      <FormControl><Input type="number" step="0.001" placeholder="Calculado" {...lcField} value={lcField.value === undefined || lcField.value === null ? "" : lcField.value.toFixed(3)} readOnly disabled className="h-7 bg-background/50"/></FormControl><FormMessage /></FormItem>)} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs mt-2">
                  <div><Label className="text-[11px]">Consumo Etapa (m³)</Label><Input type="text" value={displayConsumoEtapa} readOnly className={cn("h-7 bg-background/50 font-medium", !isEtapaSelected && "opacity-50")} /></div>
                  <div><Label className="text-[11px]">Costo Estimado Etapa (S/.)</Label><Input type="text" value={displayCostoEstimadoEtapa} readOnly className={cn("h-7 bg-background/50 font-bold text-primary", !isEtapaSelected && "opacity-50")} /></div>
                </div>
              </fieldset>
            </Card>
          );
        })}
        <Button type="button" variant="outline" size="sm" className="text-xs h-7 mt-2 rounded-xl" onClick={() => {
            appendEtapaLectura({ id: `etapa-${Date.now()}`, etapaId: '', nombreUnidad: '', tieneLecturaPropia: true, lecturaAnterior: undefined, fechaLecturaAnterior: undefined, lecturaActual: undefined });
        }} disabled={isLocked}>Añadir Lectura de Etapa</Button>
      </div>
    </>
  );
};
export default DistribucionEtapasSection;
