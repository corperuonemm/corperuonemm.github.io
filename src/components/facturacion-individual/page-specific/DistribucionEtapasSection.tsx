
"use client";

import React, { useState, useEffect } from 'react';
import { useFormContext, type UseFieldArrayReturn } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Layers, Trash, CalendarDays, ShieldAlert, Edit3 as PencilIcon } from "lucide-react"; // Changed Edit3 to PencilIcon
import type { SuministroAguaFormValues } from '@/app/(authenticated)/facturacion-individual/page';
import { cn } from '@/lib/utils';
import { Label } from "@/components/ui/label"; // ShadCN Label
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

interface DistribucionEtapasSectionProps {
  etapasLecturasFields: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasEtapas", "id">['fields'];
  appendEtapaLectura: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasEtapas", "id">['append'];
  removeEtapaLectura: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasEtapas", "id">['remove'];
  memoizedDropdownOptionsEtapas: { value: string; label: string; }[];
  isLoadingEtapas: boolean;
  precioM3CalculadoSuministro: number;
  isEditingExistingSuministro: boolean;
  forceUnlockAllSubUnitAnteriores: boolean; // Nueva prop
}

const DistribucionEtapasSection: React.FC<DistribucionEtapasSectionProps> = ({
  etapasLecturasFields,
  appendEtapaLectura,
  removeEtapaLectura,
  memoizedDropdownOptionsEtapas,
  isLoadingEtapas,
  precioM3CalculadoSuministro,
  isEditingExistingSuministro,
  forceUnlockAllSubUnitAnteriores, // Destructurar nueva prop
}) => {
  const { control, watch, getValues } = useFormContext<SuministroAguaFormValues>();
  const watchedAllLecturasEtapas = watch("lecturasEtapas");

  const [editableAnteriorIndices, setEditableAnteriorIndices] = useState<Set<number>>(new Set());
  const [isConfirmEditAnteriorOpen, setIsConfirmEditAnteriorOpen] = useState(false);
  const [etapaIndexToConfirmEdit, setEtapaIndexToConfirmEdit] = useState<number | null>(null);

  useEffect(() => {
    const initialEditableSet = new Set<number>();
    const currentEtapaValues = getValues("lecturasEtapas");

    if (isEditingExistingSuministro) {
      currentEtapaValues?.forEach((etapa, index) => {
        if (forceUnlockAllSubUnitAnteriores || etapa.lecturaAnterior === undefined || etapa.lecturaAnterior === null) {
          initialEditableSet.add(index);
        }
      });
    } else {
      etapasLecturasFields.forEach((_, index) => initialEditableSet.add(index));
    }
    setEditableAnteriorIndices(initialEditableSet);
  }, [isEditingExistingSuministro, etapasLecturasFields, getValues, forceUnlockAllSubUnitAnteriores]);


  const handleEditAnteriorClick = (index: number) => {
    const currentLecturaEtapa = watchedAllLecturasEtapas?.[index];
    if (currentLecturaEtapa &&
        (currentLecturaEtapa.lecturaAnterior !== undefined && currentLecturaEtapa.lecturaAnterior !== null) &&
        !editableAnteriorIndices.has(index)) {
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
            option => {
              if (option.value === currentItemEtapaId) return true;
              return !watchedAllLecturasEtapas?.some(
                (otherItem, otherItemIndex) => otherItemIndex !== index && otherItem.etapaId === option.value
              );
            }
          );

          const hasActualReadingInFormForItem = currentLecturaEtapa?.lecturaActual !== undefined && currentLecturaEtapa?.lecturaActual !== null;

          const canClickToEditAnterior =
            isEditingExistingSuministro &&
            !editableAnteriorIndices.has(index) &&
            (currentLecturaEtapa?.lecturaAnterior !== undefined && currentLecturaEtapa?.lecturaAnterior !== null) &&
            !hasActualReadingInFormForItem;

          const disableAnteriorFields =
            hasActualReadingInFormForItem ||
            (isEditingExistingSuministro && !editableAnteriorIndices.has(index) && (currentLecturaEtapa?.lecturaAnterior !== undefined && currentLecturaEtapa?.lecturaAnterior !== null));

          const disableActualFields = isEditingExistingSuministro && hasActualReadingInFormForItem;

          return (
            <Card key={item.id} className="p-3 bg-muted/30">
              <div className="flex justify-between items-center mb-2">
                <FormField
                  control={control}
                  name={`lecturasEtapas.${index}.etapaId`}
                  render={({ field: etapaField }) => (
                    <FormItem className="flex-1 mr-2">
                      <Select onValueChange={etapaField.onChange} value={etapaField.value || ""} disabled={isLoadingEtapas || memoizedDropdownOptionsEtapas.length === 0}>
                        <FormControl><SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Seleccionar Etapa" /></SelectTrigger></FormControl>
                        <SelectContent>
                          {availableEtapaOptions.map(opt => <SelectItem key={opt.value} value={opt.value} className="text-xs">{opt.label}</SelectItem>)}
                          {availableEtapaOptions.length === 0 && !currentItemEtapaId && (
                              <div className="p-2 text-xs text-muted-foreground text-center">No hay más etapas disponibles.</div>
                          )}
                        </SelectContent>
                      </Select><FormMessage />
                    </FormItem>
                  )}
                />
                <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => removeEtapaLectura(index)}><Trash className="h-4 w-4 text-destructive" /></Button>
              </div>
              <fieldset disabled={!isEtapaSelected} className={cn(!isEtapaSelected && "opacity-50 pointer-events-none")}>
                <div className={cn("grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs")}>
                  <FormField control={control} name={`lecturasEtapas.${index}.lecturaAnterior`} render={({ field: laField }) => (
                      <FormItem>
                          <div
                            role={canClickToEditAnterior ? "button" : undefined}
                            tabIndex={canClickToEditAnterior ? 0 : -1}
                            className={cn(
                              "text-[11px] flex items-center gap-1 py-1",
                              canClickToEditAnterior && "cursor-pointer hover:text-primary rounded-md hover:bg-primary/5 -ml-1 pl-1"
                            )}
                            onClick={canClickToEditAnterior ? () => handleEditAnteriorClick(index) : undefined}
                            onKeyDown={canClickToEditAnterior ? (e) => { if (e.key === 'Enter' || e.key === ' ') handleEditAnteriorClick(index); } : undefined}
                            aria-label={canClickToEditAnterior ? "Editar lectura anterior de etapa" : "Lectura anterior de etapa"}
                          >
                            <PencilIcon className="h-3.5 w-3.5 text-green-500 flex-shrink-0" /> Lect. Anterior Etapa (m³)
                          </div>
                          <FormControl>
                            <Input
                              type="number" step="0.001" placeholder="0.000" {...laField}
                              value={laField.value === undefined || laField.value === null ? "" : laField.value}
                              onChange={e => laField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                              className="h-7 flex-grow"
                              disabled={disableAnteriorFields}
                            />
                          </FormControl>
                          <FormMessage />
                      </FormItem>
                  )} />
                  <FormField
                    control={control}
                    name={`lecturasEtapas.${index}.fechaLecturaAnterior`}
                    render={({ field: dateField }) => (
                      <FormItem className="flex flex-col">
                        {/* The Label component from ShadCN is designed for form inputs, not generic text.
                            Using a simple div or span for the text label, styled appropriately.
                            The interactive div above now serves as the main "label" for the anterior reading group.
                        */}
                        <div className="text-[11px] mt-1 mb-0.5">Fecha Lect. Anterior</div> {/* Adjusted: Was Label comp */}
                        <Popover>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant={"outline"}
                                className={cn("h-7 w-full justify-start text-left font-normal text-xs", !dateField.value && "text-muted-foreground")}
                                disabled={disableAnteriorFields}
                              >
                                <CalendarDays className="mr-1 h-3 w-3" />
                                {dateField.value ? format(dateField.value, "PPP", {locale: es}) : <span>Seleccionar</span>}
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0">
                            <Calendar mode="single" selected={dateField.value} onSelect={dateField.onChange} disabled={(date) => date > new Date() || date < new Date("2000-01-01") || disableAnteriorFields} initialFocus />
                          </PopoverContent>
                        </Popover>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField control={control} name={`lecturasEtapas.${index}.lecturaActual`} render={({ field: lcField }) => (<FormItem><Label className="text-[11px]">Lect. Actual Etapa (m³)</Label><FormControl><Input type="number" step="0.001" placeholder="0.000" {...lcField}
                    value={lcField.value === undefined || lcField.value === null ? "" : lcField.value}
                    onChange={e => lcField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                    className="h-7"
                    disabled={disableActualFields}
                  /></FormControl><FormMessage /></FormItem>)} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs mt-2">
                  <div><Label className="text-[11px]">Consumo Etapa (m³)</Label><Input type="text" value={displayConsumoEtapa} readOnly className={cn("h-7 bg-background/50 font-medium", !isEtapaSelected && "opacity-50")} /></div>
                  <div><Label className="text-[11px]">Costo Estimado Etapa (S/.)</Label><Input type="text" value={displayCostoEstimadoEtapa} readOnly className={cn("h-7 bg-background/50 font-bold text-primary", !isEtapaSelected && "opacity-50")} /></div>
                </div>
              </fieldset>
            </Card>
          );
        })}
        <Button type="button" variant="outline" size="sm" className="text-xs h-7 mt-2" onClick={() => {
            appendEtapaLectura({ id: `etapa-${Date.now()}`, etapaId: '', nombreUnidad: '', tieneLecturaPropia: true, lecturaAnterior: undefined, fechaLecturaAnterior: undefined, lecturaActual: undefined });
            setEditableAnteriorIndices(prev => new Set(prev).add(etapasLecturasFields.length));
        }}>Añadir Lectura de Etapa</Button>
      </div>

      <AlertDialog open={isConfirmEditAnteriorOpen} onOpenChange={setIsConfirmEditAnteriorOpen}>
        <AlertDialogPrimContent>
          <AlertDialogPrimHeader>
            <AlertDialogPrimTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-amber-500" />
              Confirmar Edición de Lectura Anterior (Etapa)
            </AlertDialogPrimTitle>
            <AlertDialogPrimDescription>
              Ya existe una lectura anterior registrada para la etapa {watchedAllLecturasEtapas?.[etapaIndexToConfirmEdit ?? -1]?.nombreUnidad || 'seleccionada'}
              (<strong>{watchedAllLecturasEtapas?.[etapaIndexToConfirmEdit ?? -1]?.lecturaAnterior?.toFixed(3) ?? 'N/A'} m³</strong>).
              ¿Estás seguro de que deseas editarla?
            </AlertDialogPrimDescription>
          </AlertDialogPrimHeader>
          <AlertDialogPrimFooter>
            <AlertDialogCancel onClick={() => { setIsConfirmEditAnteriorOpen(false); setEtapaIndexToConfirmEdit(null); }}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmAndEnableAnteriorEdit}>
              Sí, Editar Lectura Anterior
            </AlertDialogAction>
          </AlertDialogPrimFooter>
        </AlertDialogPrimContent>
      </AlertDialog>
    </>
  );
};

export default DistribucionEtapasSection;
    
