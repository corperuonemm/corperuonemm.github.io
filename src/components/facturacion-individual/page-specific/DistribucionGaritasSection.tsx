
"use client";

import React, { useState, useEffect } from 'react';
import { useFormContext, type UseFieldArrayReturn } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { Aperture, Trash, CalendarDays, ShieldAlert, Edit3 as PencilIcon, Calculator } from "lucide-react"; 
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

interface DistribucionGaritasSectionProps {
  garitasFields: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasGaritas", "id">['fields'];
  appendGarita: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasGaritas", "id">['append'];
  removeGarita: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasGaritas", "id">['remove'];
  memoizedDropdownOptionsGaritas: { value: string; label: string; }[];
  isLoadingEtapas: boolean;
  precioM3CalculadoSuministro: number;
  costoEstimadoPorUnidadSinLectura: number;
  isEditingExistingSuministro: boolean;
  forceUnlockAllSubUnitAnteriores: boolean; 
  isLocked: boolean;
  onForceRecalculate: () => void;
}

const DistribucionGaritasSection: React.FC<DistribucionGaritasSectionProps> = ({
  garitasFields,
  appendGarita,
  removeGarita,
  memoizedDropdownOptionsGaritas,
  isLoadingEtapas,
  precioM3CalculadoSuministro,
  costoEstimadoPorUnidadSinLectura,
  isEditingExistingSuministro,
  forceUnlockAllSubUnitAnteriores, 
  isLocked,
  onForceRecalculate,
}) => {
  const { control, watch, getValues, trigger } = useFormContext<SuministroAguaFormValues>();
  const watchedAllLecturasGaritas = watch("lecturasGaritas");

  const [editableAnteriorIndices, setEditableAnteriorIndices] = useState<Set<number>>(new Set());
  const [isConfirmEditAnteriorOpen, setIsConfirmEditAnteriorOpen] = useState(false);
  const [garitaIndexToConfirmEdit, setGaritaIndexToConfirmEdit] = useState<number | null>(null);

  useEffect(() => {
    const initialEditableSet = new Set<number>();
    const currentGaritaValues = getValues("lecturasGaritas");

    if (isEditingExistingSuministro) {
      currentGaritaValues?.forEach((ga, index) => {
        if (isLocked) { /* No añadir al set, campo deshabilitado */ }
        else if (ga.tieneLecturaPropia) {
            if (forceUnlockAllSubUnitAnteriores || ga.lecturaAnterior === undefined || ga.lecturaAnterior === null) {
                initialEditableSet.add(index);
            }
        } else {
             initialEditableSet.add(index);
        }
      });
    } else {
      garitasFields.forEach((item, index) => {
          const ga = getValues(`lecturasGaritas.${index}`);
          if (ga?.tieneLecturaPropia) initialEditableSet.add(index);
          else initialEditableSet.add(index);
      });
    }
    setEditableAnteriorIndices(initialEditableSet);
  }, [isEditingExistingSuministro, garitasFields, getValues, forceUnlockAllSubUnitAnteriores, isLocked]);

  const handleEditAnteriorClick = (index: number) => {
    if (isLocked) return;
    const currentLecturaGA = watchedAllLecturasGaritas?.[index];
    if (currentLecturaGA?.tieneLecturaPropia &&
        (currentLecturaGA.lecturaAnterior !== undefined && currentLecturaGA.lecturaAnterior !== null) &&
        !editableAnteriorIndices.has(index)) {
        setGaritaIndexToConfirmEdit(index);
        setIsConfirmEditAnteriorOpen(true);
    } else {
        setEditableAnteriorIndices(prev => new Set(prev).add(index));
    }
  };

  const confirmAndEnableAnteriorEdit = () => {
    if (garitaIndexToConfirmEdit !== null) {
      setEditableAnteriorIndices(prev => new Set(prev).add(garitaIndexToConfirmEdit));
    }
    setIsConfirmEditAnteriorOpen(false);
    setGaritaIndexToConfirmEdit(null);
  };

  return (
    <>
      <div className="space-y-3">
          <Label className="flex items-center gap-2 text-base font-semibold text-foreground">
              <Aperture className="h-5 w-5 text-primary" />
              Lecturas de Medidores de Garitas (Opcional)
          </Label>
        {garitasFields.map((item, index) => {
          const currentLecturaGA = watchedAllLecturasGaritas?.[index];
          const currentItemGaritaKey = currentLecturaGA?.garitaSelectionKey;
          const isGaritaSelected = !!currentItemGaritaKey;
          const tieneLecturaPropiaGA = currentLecturaGA?.tieneLecturaPropia;

          let consumoGA_Num = 0;
          let costoEstimadoGA_Num = 0;

          if (isGaritaSelected && currentLecturaGA) {
            if (tieneLecturaPropiaGA) {
              const lectAntGA = Number(currentLecturaGA.lecturaAnterior);
              const lectActGA = Number(currentLecturaGA.lecturaActual);
              if (!isNaN(lectAntGA) && !isNaN(lectActGA) && lectActGA >= lectAntGA) {
                consumoGA_Num = lectActGA - lectAntGA;
                if (precioM3CalculadoSuministro > 0) {
                  costoEstimadoGA_Num = consumoGA_Num * precioM3CalculadoSuministro;
                }
              }
            } else {
              consumoGA_Num = 0;
              costoEstimadoGA_Num = costoEstimadoPorUnidadSinLectura;
            }
          }

          const displayConsumoGA = isGaritaSelected ? `${consumoGA_Num.toFixed(3)} m³` : 'N/A';
          const displayCostoEstimadoGA = isGaritaSelected ? `S/. ${costoEstimadoGA_Num.toFixed(2)}` : 'S/. 0.00';

          const distribucionCostoGA = currentLecturaGA?.distribucionCosto;
          const numUnidadesGA = Number(currentLecturaGA?.numeroUnidadesParaDistribucion);
          let costoPorUnidadGA = 0;
          if (distribucionCostoGA === 'numero_unidades' && costoEstimadoGA_Num > 0 && !isNaN(numUnidadesGA) && numUnidadesGA > 0) {
            costoPorUnidadGA = costoEstimadoGA_Num / numUnidadesGA;
          }

          const availableGaritaOptions = memoizedDropdownOptionsGaritas.filter(
            option => {
              if (option.value === currentItemGaritaKey) return true;
              return !watchedAllLecturasGaritas?.some(
                (otherItem, otherItemIndex) => otherItemIndex !== index && otherItem.garitaSelectionKey === option.value
              );
            }
          );

          const disableAnteriorFieldsCurrent = isLocked || !tieneLecturaPropiaGA || (isEditingExistingSuministro && !editableAnteriorIndices.has(index) && (currentLecturaGA?.lecturaAnterior !== undefined && currentLecturaGA?.lecturaAnterior !== null));
          const disableActualFieldsCurrent = isLocked || !tieneLecturaPropiaGA;
          const showPencilIcon = isEditingExistingSuministro && !isLocked && tieneLecturaPropiaGA && !editableAnteriorIndices.has(index) && (currentLecturaGA?.lecturaAnterior !== undefined && currentLecturaGA?.lecturaAnterior !== null);


          return (
            <Card key={item.id} className="p-3 bg-muted/30 rounded-2xl">
              <div className="flex justify-between items-center mb-2">
                <FormField
                  control={control}
                  name={`lecturasGaritas.${index}.garitaSelectionKey`}
                  render={({ field: garitaSelectField }) => (
                    <FormItem className="flex-1 mr-2">
                      <Select onValueChange={garitaSelectField.onChange} value={garitaSelectField.value || ""} disabled={isLoadingEtapas || memoizedDropdownOptionsGaritas.length === 0 || isLocked}>
                        <FormControl><SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Seleccionar Garita" /></SelectTrigger></FormControl>
                        <SelectContent>
                          {availableGaritaOptions.map(opt => <SelectItem key={opt.value} value={opt.value} className="text-xs">{opt.label}</SelectItem>)}
                          {availableGaritaOptions.length === 0 && !currentItemGaritaKey && (
                              <div className="p-2 text-xs text-muted-foreground text-center">No hay más garitas disponibles.</div>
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
                    title="Calcular/actualizar costo para esta garita"
                >
                    <Calculator className="h-4 w-4"/>
                </Button>
                <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => removeGarita(index)} disabled={isLocked}><Trash className="h-4 w-4 text-destructive" /></Button>
              </div>
              <fieldset disabled={!isGaritaSelected || isLocked} className={cn((!isGaritaSelected || isLocked) && "opacity-50 pointer-events-none")}>
                <FormField control={control} name={`lecturasGaritas.${index}.tieneLecturaPropia`} render={({ field }) => (<FormItem className="flex flex-row items-center justify-between rounded-xl border p-2 mb-2 bg-background/50"><Label htmlFor={`ga-lectura-${index}`} className="text-xs">Tiene Lectura Propia?</Label><FormControl><Switch id={`ga-lectura-${index}`} checked={field.value} onCheckedChange={field.onChange} disabled={isLocked} /></FormControl></FormItem>)} />
                <div className={cn("grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs", !tieneLecturaPropiaGA && "opacity-60 pointer-events-none")}>
                  <FormField control={control} name={`lecturasGaritas.${index}.lecturaAnterior`} render={({ field: laField }) => (
                      <FormItem>
                           <div className="text-[11px] flex items-center gap-1 py-1">
                            {showPencilIcon ? (
                              <Button type="button" variant="ghost" size="icon" className="h-5 w-5 p-0 -ml-1" onClick={() => handleEditAnteriorClick(index)} title="Editar lectura anterior de garita"><PencilIcon className="h-3.5 w-3.5 text-green-500" /></Button>
                            ) : ( <PencilIcon className="h-3.5 w-3.5 text-transparent flex-shrink-0" /> )}
                             Lect. Anterior Garita (m³)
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
                    name={`lecturasGaritas.${index}.fechaLecturaAnterior`}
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
                  <FormField control={control} name={`lecturasGaritas.${index}.lecturaActual`} render={({ field: lcField }) => (<FormItem><Label className="text-[11px]">Lect. Actual Garita (m³)</Label><FormControl><Input type="number" step="0.001" placeholder="0.000" {...lcField} disabled={disableActualFieldsCurrent}
                    value={lcField.value === undefined || lcField.value === null ? "" : lcField.value}
                    onChange={e => lcField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                    className="h-7"
                  /></FormControl><FormMessage /></FormItem>)} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs mt-2">
                  <div><Label className="text-[11px]">Consumo Garita (m³)</Label><Input type="text" value={displayConsumoGA} readOnly className={cn("h-7 bg-background/50 font-medium", !tieneLecturaPropiaGA && isGaritaSelected && "opacity-60", !isGaritaSelected && "opacity-50")} /></div>
                  <div><Label className="text-[11px]">Costo Estimado Garita (S/.)</Label><Input type="text" value={displayCostoEstimadoGA} readOnly className="h-7 bg-background/50 font-bold text-primary" /></div>
                </div>
                {!tieneLecturaPropiaGA && isGaritaSelected && <p className="text-[10px] text-blue-600 dark:text-blue-400 mt-1">Costo estimado basado en el remanente del recibo general distribuido equitativamente.</p>}
                <Separator className="my-2" />
                <FormField control={control} name={`lecturasGaritas.${index}.distribucionCosto`} render={({ field: distField }) => (<FormItem className="space-y-1"><Label className="text-[11px] font-semibold">Distribuir Costo por:</Label><FormControl><RadioGroup onValueChange={distField.onChange} value={distField.value || 'porcentaje'} className="flex flex-row gap-2"><FormItem className="flex items-center space-x-1"><FormControl><RadioGroupItem value="numero_unidades" /></FormControl><Label className="text-[11px] font-normal">N° Unidades</Label></FormItem><FormItem className="flex items-center space-x-1"><FormControl><RadioGroupItem value="porcentaje" /></FormControl><Label className="text-[11px] font-normal">% Participación</Label></FormItem></RadioGroup></FormControl><FormMessage className="text-[10px]" /></FormItem>)} />
                {getValues(`lecturasGaritas.${index}.distribucionCosto`) === 'numero_unidades' && (<><FormField control={control} name={`lecturasGaritas.${index}.numeroUnidadesParaDistribucion`} render={({ field: numUnidadesField }) => (<FormItem className="mt-1"><Label className="text-[11px]">N° Unidades para División</Label><FormControl><Input type="number" step="1" min="0" placeholder="0" {...numUnidadesField}
                    value={numUnidadesField.value === undefined || numUnidadesField.value === null ? "" : numUnidadesField.value}
                    onChange={e => numUnidadesField.onChange(e.target.value === '' ? undefined : parseInt(e.target.value, 10))}
                    className="h-7 text-xs"
                /></FormControl><FormMessage className="text-[10px]" /></FormItem>)} /><div className="mt-1"><Label className="text-[11px]">S/. por Unidad (Calculado)</Label><Input type="text" value={`S/. ${costoPorUnidadGA.toFixed(2)}`} readOnly className="h-7 text-xs bg-background/50 font-semibold" /></div></>)}
                <p className="text-[10px] text-muted-foreground mt-1">
                  Define cómo se distribuirá el costo de esta garita (medido o asignado) a los departamentos.
                </p>
              </fieldset>
            </Card>
          );
        })}
        <Button type="button" variant="outline" size="sm" className="text-xs h-7 mt-2 rounded-xl" onClick={() => {
            appendGarita({ id: `ga-${Date.now()}`, garitaSelectionKey: null, etapaId: '', nombreUnidad: '', tieneLecturaPropia: false, lecturaAnterior: undefined, fechaLecturaAnterior: undefined, lecturaActual: undefined, distribucionCosto: 'porcentaje', numeroUnidadesParaDistribucion: undefined });
            setEditableAnteriorIndices(prev => new Set(prev).add(garitasFields.length));
        }}
        disabled={isLocked}
        >Añadir Lectura de Garita</Button>
      </div>

      <AlertDialog open={isConfirmEditAnteriorOpen} onOpenChange={setIsConfirmEditAnteriorOpen}>
        <AlertDialogPrimContent>
          <AlertDialogPrimHeader>
            <AlertDialogPrimTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-amber-500" />
              Confirmar Edición de Lectura Anterior (Garita)
            </AlertDialogPrimTitle>
            <AlertDialogPrimDescription>
              Ya existe una lectura anterior registrada para la garita {watchedAllLecturasGaritas?.[garitaIndexToConfirmEdit ?? -1]?.nombreUnidad || 'seleccionada'}
              (<strong>{watchedAllLecturasGaritas?.[garitaIndexToConfirmEdit ?? -1]?.lecturaAnterior?.toFixed(3) ?? 'N/A'} m³</strong>).
              ¿Estás seguro de que deseas editarla?
            </AlertDialogPrimDescription>
          </AlertDialogPrimHeader>
          <AlertDialogPrimFooter>
            <AlertDialogCancel onClick={() => { setIsConfirmEditAnteriorOpen(false); setGaritaIndexToConfirmEdit(null); }}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmAndEnableAnteriorEdit}>
              Sí, Editar Lectura Anterior
            </AlertDialogAction>
          </AlertDialogPrimFooter>
        </AlertDialogPrimContent>
      </AlertDialog>
    </>
  );
};

export default DistribucionGaritasSection;
    
