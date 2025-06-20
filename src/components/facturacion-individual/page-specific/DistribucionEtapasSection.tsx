
"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { useFormContext, type UseFieldArrayReturn } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Layers, Trash, CalendarDays, ShieldAlert, Edit3 as PencilIcon, AlertTriangle, Loader2 } from "lucide-react";
import type { SuministroAguaFormValues, SuministroAguaDataFirestore, EtapaConDetallesInfo } from '@/app/(authenticated)/facturacion-individual/page';
import type { DepartamentoData as FirestoreDepartamentoData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";

import { cn } from '@/lib/utils';
import { Label } from "@/components/ui/label";
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent as AlertDialogPrimContent,
  AlertDialogDescription as AlertDialogPrimDescription,
  AlertDialogFooter as AlertDialogPrimFooter,
  AlertDialogHeader as AlertDialogPrimHeader,
  AlertDialogTitle as AlertDialogPrimTitle,
} from "@/components/ui/alert-dialog";
import { db } from '@/lib/firebase';
import { collection, getDocs, query as firebaseQuery } from 'firebase/firestore';

interface DistribucionEtapasSectionProps {
  selectedCondominioId: string | undefined; // Nueva prop
  etapasLecturasFields: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasEtapas", "id">['fields'];
  appendEtapaLectura: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasEtapas", "id">['append'];
  removeEtapaLectura: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasEtapas", "id">['remove'];
  memoizedDropdownOptionsEtapas: { value: string; label: string; }[];
  isLoadingEtapas: boolean;
  precioM3CalculadoSuministro: number;
  isEditingExistingSuministro: boolean;
  forceUnlockAllSubUnitAnteriores: boolean;
  isLocked: boolean;
  historialSuministrosAgua: SuministroAguaDataFirestore[];
  currentSuministroNumero: string | undefined;
}

const DistribucionEtapasSection: React.FC<DistribucionEtapasSectionProps> = ({
  selectedCondominioId, // Nueva prop
  etapasLecturasFields,
  appendEtapaLectura,
  removeEtapaLectura,
  memoizedDropdownOptionsEtapas,
  isLoadingEtapas,
  precioM3CalculadoSuministro,
  isEditingExistingSuministro,
  forceUnlockAllSubUnitAnteriores,
  isLocked,
  historialSuministrosAgua,
  currentSuministroNumero,
}) => {
  const { control, watch, getValues, setValue } = useFormContext<SuministroAguaFormValues>();
  const watchedAllLecturasEtapas = watch("lecturasEtapas");

  const [editableAnteriorIndices, setEditableAnteriorIndices] = useState<Set<number>>(new Set());
  const [isConfirmEditAnteriorOpen, setIsConfirmEditAnteriorOpen] = useState(false);
  const [etapaIndexToConfirmEdit, setEtapaIndexToConfirmEdit] = useState<number | null>(null);
  const [advertenciasEtapa, setAdvertenciasEtapa] = useState<Record<number, string | null>>({});
  const [loadingSumasEtapa, setLoadingSumasEtapa] = useState<Record<number, boolean>>({});


  const fetchAndSetSummedReadingsForEtapa = useCallback(async (etapaId: string, rowIndex: number) => {
    if (!selectedCondominioId) return;
    
    const currentLecturaAnterior = getValues(`lecturasEtapas.${rowIndex}.lecturaAnterior`);
    const currentLecturaActual = getValues(`lecturasEtapas.${rowIndex}.lecturaActual`);

    // Solo calcular si los campos están vacíos
    if (currentLecturaAnterior !== undefined && currentLecturaAnterior !== null && currentLecturaActual !== undefined && currentLecturaActual !== null) {
        return; 
    }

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
          const data = deptoDoc.data() as FirestoreDepartamentoData; // Using the correct type
          if (typeof data.lectura_anterior_contometro === 'number' && !isNaN(data.lectura_anterior_contometro)) {
            sumAnterior += data.lectura_anterior_contometro;
          }
          if (typeof data.lectura_actual_contometro === 'number' && !isNaN(data.lectura_actual_contometro)) {
            sumActual += data.lectura_actual_contometro;
          }
        });
      }

      if (currentLecturaAnterior === undefined || currentLecturaAnterior === null) {
        setValue(`lecturasEtapas.${rowIndex}.lecturaAnterior`, parseFloat(sumAnterior.toFixed(3)), { shouldValidate: true });
      }
      if (currentLecturaActual === undefined || currentLecturaActual === null) {
        setValue(`lecturasEtapas.${rowIndex}.lecturaActual`, parseFloat(sumActual.toFixed(3)), { shouldValidate: true });
      }

    } catch (error) {
      console.error("Error fetching summed readings for etapa:", error);
      // Consider a toast notification here if needed
    } finally {
      setLoadingSumasEtapa(prev => ({ ...prev, [rowIndex]: false }));
    }
  }, [selectedCondominioId, getValues, setValue]);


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

  useEffect(() => {
    const initialEditableSet = new Set<number>();
    const currentEtapaValues = getValues("lecturasEtapas");
    if (isEditingExistingSuministro) {
      currentEtapaValues?.forEach((etapa, index) => {
        if (isLocked) {}
        else if (forceUnlockAllSubUnitAnteriores || etapa.lecturaAnterior === undefined || etapa.lecturaAnterior === null) {
          initialEditableSet.add(index);
        }
      });
    } else {
      etapasLecturasFields.forEach((_, index) => initialEditableSet.add(index));
    }
    setEditableAnteriorIndices(initialEditableSet);
  }, [isEditingExistingSuministro, etapasLecturasFields, getValues, forceUnlockAllSubUnitAnteriores, isLocked]);

  const handleEditAnteriorClick = (index: number) => {
    if (isLocked) return;
    const currentLecturaEtapa = watchedAllLecturasEtapas?.[index];
    if (currentLecturaEtapa && (currentLecturaEtapa.lecturaAnterior !== undefined && currentLecturaEtapa.lecturaAnterior !== null) && !editableAnteriorIndices.has(index)) {
        setEtapaIndexToConfirmEdit(index);
        setIsConfirmEditAnteriorOpen(true);
    } else {
        setEditableAnteriorIndices(prev => new Set(prev).add(index));
    }
  };

  const confirmAndEnableAnteriorEdit = () => {
    if (etapaIndexToConfirmEdit !== null) {
      setEditableAnteriorIndices(prev => new Set(prev).add(etapaIndexToConfirmEdit));
    }
    setIsConfirmEditAnteriorOpen(false);
    setEtapaIndexToConfirmEdit(null);
  };

  return (
    <>
      <div className="space-y-3">
        <Label className="flex items-center gap-2 text-base font-semibold text-foreground">
          <Layers className="h-5 w-5 text-primary" />
          Lecturas de Medidores Generales de Etapas (Opcional)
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
          const disableAnteriorFieldsCurrent = isLocked || (isEditingExistingSuministro && !editableAnteriorIndices.has(index) && (currentLecturaEtapa?.lecturaAnterior !== undefined && currentLecturaEtapa?.lecturaAnterior !== null));
          const disableActualFieldsCurrent = isLocked;
          const showPencilIcon = isEditingExistingSuministro && !isLocked && !editableAnteriorIndices.has(index) && (currentLecturaEtapa?.lecturaAnterior !== undefined && currentLecturaEtapa?.lecturaAnterior !== null);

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
                          if (value) {
                            const lectAntVal = getValues(`lecturasEtapas.${index}.lecturaAnterior`);
                            const lectActVal = getValues(`lecturasEtapas.${index}.lecturaActual`);
                            if ((lectAntVal === undefined || lectAntVal === null) && (lectActVal === undefined || lectActVal === null) ) {
                                fetchAndSetSummedReadingsForEtapa(value, index);
                            }
                          } else {
                            setValue(`lecturasEtapas.${index}.lecturaAnterior`, undefined);
                            setValue(`lecturasEtapas.${index}.lecturaActual`, undefined);
                          }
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
                <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => removeEtapaLectura(index)} disabled={isLocked}><Trash className="h-4 w-4 text-destructive" /></Button>
              </div>
              <fieldset disabled={!isEtapaSelected || isLocked} className={cn((!isEtapaSelected || isLocked) && "opacity-50 pointer-events-none")}>
                <div className={cn("grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs")}>
                  <FormField control={control} name={`lecturasEtapas.${index}.lecturaAnterior`} render={({ field: laField }) => (
                      <FormItem>
                        <div className="text-[11px] flex items-center gap-1 py-1">
                          {showPencilIcon ? (<Button type="button" variant="ghost" size="icon" className="h-5 w-5 p-0 -ml-1" onClick={() => handleEditAnteriorClick(index)} title="Editar lectura anterior de etapa"><PencilIcon className="h-3.5 w-3.5 text-green-500" /></Button>) : ( <PencilIcon className="h-3.5 w-3.5 text-transparent flex-shrink-0" /> )}
                          Lect. Anterior Etapa (m³)
                          {loadingSumasEtapa[index] && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
                        </div>
                          <FormControl><Input type="number" step="0.001" placeholder="0.000" {...laField} value={laField.value === undefined || laField.value === null ? "" : laField.value} onChange={e => laField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-7 flex-grow" disabled={disableAnteriorFieldsCurrent}/></FormControl>
                          <FormMessage />
                      </FormItem>
                  )} />
                  <FormField control={control} name={`lecturasEtapas.${index}.fechaLecturaAnterior`} render={({ field: dateField }) => (
                      <FormItem className="flex flex-col"><div className="text-[11px] mt-1 mb-0.5">Fecha Lect. Anterior</div>
                        <Popover><PopoverTrigger asChild><FormControl><Button variant={"outline"} className={cn("h-7 w-full justify-start text-left font-normal text-xs", !dateField.value && "text-muted-foreground")} disabled={disableAnteriorFieldsCurrent}><CalendarDays className="mr-1 h-3 w-3" />{dateField.value ? format(dateField.value, "PPP", {locale: es}) : <span>Seleccionar</span>}</Button></FormControl></PopoverTrigger>
                          <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={dateField.value} onSelect={dateField.onChange} disabled={(date) => date > new Date() || date < new Date("2000-01-01") || disableAnteriorFieldsCurrent} initialFocus /></PopoverContent>
                        </Popover><FormMessage /></FormItem>
                  )} />
                  <FormField control={control} name={`lecturasEtapas.${index}.lecturaActual`} render={({ field: lcField }) => (<FormItem>
                      <Label className="text-[11px] flex items-center gap-1">
                        Lect. Actual Etapa (m³)
                        {loadingSumasEtapa[index] && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground ml-1" />}
                      </Label>
                      <FormControl><Input type="number" step="0.001" placeholder="0.000" {...lcField} value={lcField.value === undefined || lcField.value === null ? "" : lcField.value} onChange={e => lcField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-7" disabled={disableActualFieldsCurrent}/></FormControl><FormMessage /></FormItem>)} />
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
            setEditableAnteriorIndices(prev => new Set(prev).add(etapasLecturasFields.length));
        }} disabled={isLocked}>Añadir Lectura de Etapa</Button>
      </div>
      <AlertDialog open={isConfirmEditAnteriorOpen} onOpenChange={setIsConfirmEditAnteriorOpen}>
        <AlertDialogPrimContent><AlertDialogPrimHeader><AlertDialogPrimTitle className="flex items-center gap-2"><ShieldAlert className="h-5 w-5 text-amber-500" />Confirmar Edición de Lectura Anterior (Etapa)</AlertDialogPrimTitle><AlertDialogPrimDescription>Ya existe una lectura anterior registrada para la etapa {watchedAllLecturasEtapas?.[etapaIndexToConfirmEdit ?? -1]?.nombreUnidad || 'seleccionada'} (<strong>{watchedAllLecturasEtapas?.[etapaIndexToConfirmEdit ?? -1]?.lecturaAnterior?.toFixed(3) ?? 'N/A'} m³</strong>). ¿Estás seguro de que deseas editarla?</AlertDialogPrimDescription></AlertDialogPrimHeader><AlertDialogPrimFooter><AlertDialogCancel onClick={() => { setIsConfirmEditAnteriorOpen(false); setEtapaIndexToConfirmEdit(null); }}>Cancelar</AlertDialogCancel><AlertDialogAction onClick={confirmAndEnableAnteriorEdit}>Sí, Editar Lectura Anterior</AlertDialogAction></AlertDialogPrimFooter></AlertDialogPrimContent>
      </AlertDialog>
    </>
  );
};
export default DistribucionEtapasSection;
