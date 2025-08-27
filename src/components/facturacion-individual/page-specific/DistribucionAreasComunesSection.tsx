
"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { useFormContext, type UseFieldArrayReturn } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { Dumbbell, Trash, CalendarDays, ShieldAlert, Edit3 as PencilIcon, Calculator } from "lucide-react"; 
import type { SuministroAguaFormValues } from '@/app/(authenticated)/facturacion-individual/page';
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

interface DistribucionAreasComunesSectionProps {
  areasComunesFields: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasAreasComunes", "id">['fields'];
  appendAreaComun: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasAreasComunes", "id">['append'];
  removeAreaComun: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasAreasComunes", "id">['remove'];
  memoizedDropdownOptionsAreasComunes: { value: string; label: string; }[];
  isLoadingEtapas: boolean;
  precioM3CalculadoSuministro: number;
  costoEstimadoPorUnidadSinLectura: number;
  isEditingExistingSuministro: boolean;
  forceUnlockAllSubUnitAnteriores: boolean; 
  isLocked: boolean;
  onForceRecalculate: () => void;
}

const DistribucionAreasComunesSection: React.FC<DistribucionAreasComunesSectionProps> = ({
  areasComunesFields,
  appendAreaComun,
  removeAreaComun,
  memoizedDropdownOptionsAreasComunes,
  isLoadingEtapas,
  precioM3CalculadoSuministro,
  costoEstimadoPorUnidadSinLectura,
  isEditingExistingSuministro,
  forceUnlockAllSubUnitAnteriores, 
  isLocked,
  onForceRecalculate,
}) => {
  const { control, watch, getValues, trigger } = useFormContext<SuministroAguaFormValues>();
  const watchedAllLecturasAreasComunes = watch("lecturasAreasComunes");

  const [editableAnteriorIndices, setEditableAnteriorIndices] = useState<Set<number>>(new Set());
  const [isConfirmEditAnteriorOpen, setIsConfirmEditAnteriorOpen] = useState(false);
  const [areaComunIndexToConfirmEdit, setAreaComunIndexToConfirmEdit] = useState<number | null>(null);


  useEffect(() => {
    const initialEditableSet = new Set<number>();
    const currentACValues = getValues("lecturasAreasComunes");

    if (isEditingExistingSuministro) {
      currentACValues?.forEach((ac, index) => {
        if (isLocked) { /* No añadir al set, campo deshabilitado */ }
        else if (ac.tieneLecturaPropia) {
            if (forceUnlockAllSubUnitAnteriores || ac.lecturaAnterior === undefined || ac.lecturaAnterior === null) {
                initialEditableSet.add(index);
            }
        } else { // Si no tiene lectura propia, los campos de lectura están deshabilitados, pero el item es editable conceptualmente.
            initialEditableSet.add(index); // Permite editar tipo de distribución, etc.
        }
      });
    } else {
      areasComunesFields.forEach((item, index) => {
          const ac = getValues(`lecturasAreasComunes.${index}`);
          if (ac?.tieneLecturaPropia) initialEditableSet.add(index);
          else initialEditableSet.add(index);
      });
    }
    setEditableAnteriorIndices(initialEditableSet);
  }, [isEditingExistingSuministro, areasComunesFields, getValues, forceUnlockAllSubUnitAnteriores, isLocked]);

  const handleEditAnteriorClick = (index: number) => {
    if (isLocked) return;
    const currentLecturaAC = watchedAllLecturasAreasComunes?.[index];
    if (currentLecturaAC?.tieneLecturaPropia &&
        (currentLecturaAC.lecturaAnterior !== undefined && currentLecturaAC.lecturaAnterior !== null) &&
        !editableAnteriorIndices.has(index)) {
        setAreaComunIndexToConfirmEdit(index);
        setIsConfirmEditAnteriorOpen(true);
    } else {
        setEditableAnteriorIndices(prev => new Set(prev).add(index));
    }
  };

  const confirmAndEnableAnteriorEdit = () => {
    if (areaComunIndexToConfirmEdit !== null) {
      setEditableAnteriorIndices(prev => new Set(prev).add(areaComunIndexToConfirmEdit));
    }
    setIsConfirmEditAnteriorOpen(false);
    setAreaComunIndexToConfirmEdit(null);
  };


  return (
    <>
      <div className="space-y-3">
          <Label className="flex items-center gap-2 text-base font-semibold text-foreground">
              <Dumbbell className="h-5 w-5 text-primary" />
              Lecturas de Medidores de Áreas Comunes (Opcional)
          </Label>
        {areasComunesFields.map((item, index) => {
          const currentLecturaAC = watchedAllLecturasAreasComunes?.[index];
          const currentItemACKey = currentLecturaAC?.areaComunSelectionKey;
          const isAreaComunSelected = !!currentItemACKey;
          const tieneLecturaPropiaAC = currentLecturaAC?.tieneLecturaPropia;

          let consumoAC_Num = 0;
          let costoEstimadoAC_Num = 0;

          if (isAreaComunSelected && currentLecturaAC) {
            if (tieneLecturaPropiaAC) {
              const lectAntAC = Number(currentLecturaAC.lecturaAnterior);
              const lectActAC = Number(currentLecturaAC.lecturaActual);
              if (!isNaN(lectAntAC) && !isNaN(lectActAC) && lectActAC >= lectAntAC) {
                consumoAC_Num = lectActAC - lectAntAC;
                if (precioM3CalculadoSuministro > 0) {
                  costoEstimadoAC_Num = consumoAC_Num * precioM3CalculadoSuministro;
                }
              }
            } else {
              consumoAC_Num = 0;
              costoEstimadoAC_Num = costoEstimadoPorUnidadSinLectura;
            }
          }

          const displayConsumoAC = isAreaComunSelected ? `${consumoAC_Num.toFixed(3)} m³` : 'N/A';
          const displayCostoEstimadoAC = isAreaComunSelected ? `S/. ${costoEstimadoAC_Num.toFixed(2)}` : 'S/. 0.00';

          const distribucionCostoAC = currentLecturaAC?.distribucionCosto;
          const numUnidadesAC = Number(currentLecturaAC?.numeroUnidadesParaDistribucion);
          let costoPorUnidadAC = 0;
          if (distribucionCostoAC === 'numero_unidades' && costoEstimadoAC_Num > 0 && !isNaN(numUnidadesAC) && numUnidadesAC > 0) {
            costoPorUnidadAC = costoEstimadoAC_Num / numUnidadesAC;
          }

          const availableACOptions = memoizedDropdownOptionsAreasComunes.filter(
            option => {
              if (option.value === currentItemACKey) return true;
              return !watchedAllLecturasAreasComunes?.some(
                (otherItem, otherItemIndex) => otherItemIndex !== index && otherItem.areaComunSelectionKey === option.value
              );
            }
          );
          
          const disableAnteriorFieldsCurrent = isLocked || !tieneLecturaPropiaAC || (isEditingExistingSuministro && !editableAnteriorIndices.has(index) && (currentLecturaAC?.lecturaAnterior !== undefined && currentLecturaAC?.lecturaAnterior !== null));
          const disableActualFieldsCurrent = isLocked || !tieneLecturaPropiaAC;
          const showPencilIcon = isEditingExistingSuministro && !isLocked && tieneLecturaPropiaAC && !editableAnteriorIndices.has(index) && (currentLecturaAC?.lecturaAnterior !== undefined && currentLecturaAC?.lecturaAnterior !== null);


          return (
            <Card key={item.id} className="p-3 bg-muted/30 rounded-2xl">
              <div className="flex justify-between items-center mb-2">
                <FormField
                  control={control}
                  name={`lecturasAreasComunes.${index}.areaComunSelectionKey`}
                  render={({ field: areaSelectField }) => (
                    <FormItem className="flex-1 mr-2">
                      <Select onValueChange={areaSelectField.onChange} value={areaSelectField.value || ""} disabled={isLoadingEtapas || memoizedDropdownOptionsAreasComunes.length === 0 || isLocked}>
                        <FormControl><SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Seleccionar Área Común" /></SelectTrigger></FormControl>
                        <SelectContent>
                          {availableACOptions.map(opt => <SelectItem key={opt.value} value={opt.value} className="text-xs">{opt.label}</SelectItem>)}
                          {availableACOptions.length === 0 && !currentItemACKey && (
                              <div className="p-2 text-xs text-muted-foreground text-center">No hay más áreas disponibles.</div>
                          )}
                        </SelectContent>
                      </Select><FormMessage />
                    </FormItem>
                  )}
                />
                <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 flex-shrink-0"
                    onClick={onForceRecalculate}
                    disabled={isLocked}
                    title="Calcular/actualizar costo para esta área"
                >
                    <Calculator className="h-4 w-4"/>
                </Button>
                <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => removeAreaComun(index)} disabled={isLocked}><Trash className="h-4 w-4 text-destructive" /></Button>
              </div>
              <fieldset disabled={!isAreaComunSelected || isLocked} className={cn((!isAreaComunSelected || isLocked) && "opacity-50 pointer-events-none")}>
                <FormField control={control} name={`lecturasAreasComunes.${index}.tieneLecturaPropia`} render={({ field }) => (<FormItem className="flex flex-row items-center justify-between rounded-xl border p-2 mb-2 bg-background/50"><Label htmlFor={`ac-lectura-${index}`} className="text-xs">Tiene Lectura Propia?</Label><FormControl><Switch id={`ac-lectura-${index}`} checked={field.value} onCheckedChange={field.onChange} disabled={isLocked} /></FormControl></FormItem>)} />
                <div className={cn("grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs", !tieneLecturaPropiaAC && "opacity-60 pointer-events-none")}>
                  <FormField control={control} name={`lecturasAreasComunes.${index}.lecturaAnterior`} render={({ field: laField }) => (
                      <FormItem>
                          <div className="text-[11px] flex items-center gap-1 py-1">
                            {showPencilIcon ? (
                              <Button type="button" variant="ghost" size="icon" className="h-5 w-5 p-0 -ml-1" onClick={() => handleEditAnteriorClick(index)} title="Editar lectura anterior de área común"><PencilIcon className="h-3.5 w-3.5 text-green-500" /></Button>
                            ) : ( <PencilIcon className="h-3.5 w-3.5 text-transparent flex-shrink-0" /> )}
                            Lect. Anterior Área (m³)
                          </div>
                          <FormControl><Input type="number" step="0.001" placeholder="0.000" {...laField}
                              value={laField.value === undefined || laField.value === null ? "" : laField.value}
                              onChange={e => laField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                              className="h-7 flex-grow"
                              disabled={disableAnteriorFieldsCurrent}
                          /></FormControl>
                          <FormMessage />
                      </FormItem>
                  )} />
                  <FormField
                    control={control}
                    name={`lecturasAreasComunes.${index}.fechaLecturaAnterior`}
                    render={({ field: dateField }) => (
                      <FormItem className="flex flex-col">
                        <Label className="text-[11px] mt-1 mb-0.5">Fecha Lect. Anterior</Label>
                        <Popover>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant={"outline"}
                                className={cn("h-7 w-full justify-start text-left font-normal text-xs", !dateField.value && "text-muted-foreground")}
                                disabled={disableAnteriorFieldsCurrent}
                              >
                                <CalendarDays className="mr-1 h-3 w-3" />
                                {dateField.value ? format(dateField.value, "PPP", {locale: es}) : <span>Seleccionar</span>}
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0">
                            <Calendar mode="single" selected={dateField.value} onSelect={dateField.onChange} disabled={(date) => date > new Date() || date < new Date("2000-01-01") || disableAnteriorFieldsCurrent} initialFocus />
                          </PopoverContent>
                        </Popover>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField control={control} name={`lecturasAreasComunes.${index}.lecturaActual`} render={({ field: lcField }) => (<FormItem><Label className="text-[11px]">Lect. Actual Área (m³)</Label><FormControl><Input type="number" step="0.001" placeholder="0.000" {...lcField} disabled={disableActualFieldsCurrent}
                    value={lcField.value === undefined || lcField.value === null ? "" : lcField.value}
                    onChange={e => lcField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                    className="h-7"
                  /></FormControl><FormMessage /></FormItem>)} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs mt-2">
                  <div><Label className="text-[11px]">Consumo Área (m³)</Label><Input type="text" value={displayConsumoAC} readOnly className={cn("h-7 bg-background/50 font-medium", !tieneLecturaPropiaAC && isAreaComunSelected && "opacity-60", !isAreaComunSelected && "opacity-50")} /></div>
                  <div><Label className="text-[11px]">Costo Estimado Área (S/.)</Label><Input type="text" value={displayCostoEstimadoAC} readOnly className="h-7 bg-background/50 font-bold text-primary" /></div>
                </div>
                {!tieneLecturaPropiaAC && isAreaComunSelected && <p className="text-[10px] text-blue-600 dark:text-blue-400 mt-1">Costo estimado basado en el remanente del recibo general distribuido equitativamente.</p>}
                <Separator className="my-2" />
                <FormField control={control} name={`lecturasAreasComunes.${index}.distribucionCosto`} render={({ field: distField }) => (<FormItem className="space-y-1"><Label className="text-[11px] font-semibold">Distribuir Costo por:</Label><FormControl><RadioGroup onValueChange={distField.onChange} value={distField.value || 'porcentaje'} className="flex flex-row gap-2"><FormItem className="flex items-center space-x-1"><FormControl><RadioGroupItem value="numero_unidades" /></FormControl><Label className="text-[11px] font-normal">N° Unidades</Label></FormItem><FormItem className="flex items-center space-x-1"><FormControl><RadioGroupItem value="porcentaje" /></FormControl><Label className="text-[11px] font-normal">% Participación</Label></FormItem></RadioGroup></FormControl><FormMessage className="text-[10px]" /></FormItem>)} />
                {getValues(`lecturasAreasComunes.${index}.distribucionCosto`) === 'numero_unidades' && (<><FormField control={control} name={`lecturasAreasComunes.${index}.numeroUnidadesParaDistribucion`} render={({ field: numUnidadesField }) => (<FormItem className="mt-1"><Label className="text-[11px]">N° Unidades para División</Label><FormControl><Input type="number" step="1" min="0" placeholder="0" {...numUnidadesField}
                    value={numUnidadesField.value === undefined || numUnidadesField.value === null ? "" : numUnidadesField.value}
                    onChange={e => numUnidadesField.onChange(e.target.value === '' ? undefined : parseInt(e.target.value, 10))}
                    className="h-7 text-xs"
                /></FormControl><FormMessage className="text-[10px]" /></FormItem>)} /><div className="mt-1"><Label className="text-[11px]">S/. por Unidad (Calculado)</Label><Input type="text" value={`S/. ${costoPorUnidadAC.toFixed(2)}`} readOnly className="h-7 text-xs bg-background/50 font-semibold" /></div></>)}
                <p className="text-[10px] text-muted-foreground mt-1">
                  Define cómo se distribuirá el costo de esta área (medido o asignado) a los departamentos.
                </p>
              </fieldset>
            </Card>
          );
        })}
        <Button type="button" variant="outline" size="sm" className="text-xs h-7 mt-2 rounded-xl" onClick={() => {
            appendAreaComun({ id: `ac-${Date.now()}`, areaComunSelectionKey: null, etapaId: '', nombreUnidad: '', tieneLecturaPropia: false, lecturaAnterior: undefined, fechaLecturaAnterior: undefined, lecturaActual: undefined, distribucionCosto: 'porcentaje', numeroUnidadesParaDistribucion: undefined });
            setEditableAnteriorIndices(prev => new Set(prev).add(areasComunesFields.length));
        }}
        disabled={isLocked}
        >Añadir Lectura de Área Común</Button>
      </div>

      <AlertDialog open={isConfirmEditAnteriorOpen} onOpenChange={setIsConfirmEditAnteriorOpen}>
        <AlertDialogPrimContent>
          <AlertDialogPrimHeader>
            <AlertDialogPrimTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-amber-500" />
              Confirmar Edición de Lectura Anterior (Área Común)
            </AlertDialogPrimTitle>
            <AlertDialogPrimDescription>
              Ya existe una lectura anterior registrada para el área común {watchedAllLecturasAreasComunes?.[areaComunIndexToConfirmEdit ?? -1]?.nombreUnidad || 'seleccionada'}
              (<strong>{watchedAllLecturasAreasComunes?.[areaComunIndexToConfirmEdit ?? -1]?.lecturaAnterior?.toFixed(3) ?? 'N/A'} m³</strong>).
              ¿Estás seguro de que deseas editarla?
            </AlertDialogPrimDescription>
          </AlertDialogPrimHeader>
          <AlertDialogPrimFooter>
            <AlertDialogCancel onClick={() => { setIsConfirmEditAnteriorOpen(false); setAreaComunIndexToConfirmEdit(null); }}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmAndEnableAnteriorEdit}>
              Sí, Editar Lectura Anterior
            </AlertDialogAction>
          </AlertDialogPrimFooter>
        </AlertDialogPrimContent>
      </AlertDialog>
    </>
  );
};

export default DistribucionAreasComunesSection;
    
