
"use client";

import React, { useState, useEffect } from 'react'; // Added useEffect
import { useFormContext, type UseFieldArrayReturn } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Layers, Trash, CalendarDays, Edit3 } from "lucide-react"; 
import type { SuministroAguaFormValues } from '@/app/(authenticated)/facturacion-individual/page';
import { cn } from '@/lib/utils';
import { Label } from "@/components/ui/label";
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

interface DistribucionEtapasSectionProps {
  etapasLecturasFields: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasEtapas", "id">['fields'];
  appendEtapaLectura: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasEtapas", "id">['append'];
  removeEtapaLectura: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasEtapas", "id">['remove'];
  memoizedDropdownOptionsEtapas: { value: string; label: string; }[];
  isLoadingEtapas: boolean;
  precioM3CalculadoSuministro: number;
  isEditingExistingSuministro: boolean; // New prop
}

const DistribucionEtapasSection: React.FC<DistribucionEtapasSectionProps> = ({
  etapasLecturasFields,
  appendEtapaLectura,
  removeEtapaLectura,
  memoizedDropdownOptionsEtapas,
  isLoadingEtapas,
  precioM3CalculadoSuministro,
  isEditingExistingSuministro, // Destructure
}) => {
  const { control, watch } = useFormContext<SuministroAguaFormValues>();
  const watchedAllLecturasEtapas = watch("lecturasEtapas");
  
  // State to manage which item's anterior fields are editable
  const [editableAnteriorIndices, setEditableAnteriorIndices] = useState<Set<number>>(new Set());

  useEffect(() => {
    // Initialize editable state based on whether existing data is being loaded
    const initialEditableSet = new Set<number>();
    if (isEditingExistingSuministro) {
      watchedAllLecturasEtapas?.forEach((etapa, index) => {
        // If it's an existing suministro and this etapa has a saved anterior reading, it's initially locked.
        if (etapa.lecturaAnterior === undefined || etapa.lecturaAnterior === null) {
          initialEditableSet.add(index);
        }
      });
    } else {
      // If it's a new suministro, all anterior fields are editable by default.
      watchedAllLecturasEtapas?.forEach((_, index) => initialEditableSet.add(index));
    }
    setEditableAnteriorIndices(initialEditableSet);
  }, [isEditingExistingSuministro, etapasLecturasFields.length]); // Re-run if isEditingExistingSuministro or number of fields change

  const toggleAnteriorEditable = (index: number) => {
    setEditableAnteriorIndices(prev => {
      const newSet = new Set(prev);
      if (newSet.has(index)) {
        newSet.delete(index);
      } else {
        newSet.add(index);
      }
      return newSet;
    });
  };

  return (
    <div className="space-y-3">
      <FormLabel className="flex items-center gap-2 text-base font-semibold text-foreground">
        <Layers className="h-5 w-5 text-primary" />
        Lecturas de Medidores Generales de Etapas (Opcional)
      </FormLabel>
      {etapasLecturasFields.map((item, index) => {
        const currentItemEtapaId = watchedAllLecturasEtapas?.[index]?.etapaId;
        const isEtapaSelected = !!currentItemEtapaId;
        const currentLecturaEtapa = watchedAllLecturasEtapas?.[index];
        
        let consumoEtapa_Num = 0;
        let costoEstimadoEtapa_Num = 0;

        if (isEtapaSelected) {
            const lectAntEtapa = Number(currentLecturaEtapa?.lecturaAnterior);
            const lectActEtapa = Number(currentLecturaEtapa?.lecturaActual);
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
        
        const isAnteriorCurrentlyEditable = editableAnteriorIndices.has(index);
        const hasActualReadingForItem = currentLecturaEtapa?.lecturaActual !== undefined && currentLecturaEtapa?.lecturaActual !== null;
        const disableAnteriorFields = hasActualReadingForItem || (!isAnteriorCurrentlyEditable && (currentLecturaEtapa?.lecturaAnterior !== undefined && currentLecturaEtapa?.lecturaAnterior !== null));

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
                        <FormLabel className="text-[11px]">Lect. Anterior Etapa (m³)</FormLabel>
                        <div className="flex items-center gap-2">
                            <FormControl><Input type="number" step="0.001" placeholder="0.000" {...laField} 
                                onChange={e => laField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} 
                                className="h-7" 
                                disabled={disableAnteriorFields}
                            /></FormControl>
                            {isEditingExistingSuministro && (currentLecturaEtapa?.lecturaAnterior !== undefined && currentLecturaEtapa?.lecturaAnterior !== null) && !hasActualReadingForItem && (
                                <Button type="button" variant="outline" size="icon" className="h-7 w-7 flex-shrink-0" onClick={() => toggleAnteriorEditable(index)} title={isAnteriorCurrentlyEditable ? "Bloquear Lectura Anterior" : "Editar Lectura Anterior"}>
                                    <Edit3 className="h-3.5 w-3.5"/>
                                </Button>
                            )}
                        </div>
                        <FormMessage />
                    </FormItem>
                )} />
                <FormField
                  control={control}
                  name={`lecturasEtapas.${index}.fechaLecturaAnterior`}
                  render={({ field: dateField }) => (
                    <FormItem className="flex flex-col">
                      <FormLabel className="text-[11px]">Fecha Lect. Anterior</FormLabel>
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
                <FormField control={control} name={`lecturasEtapas.${index}.lecturaActual`} render={({ field: lcField }) => (<FormItem><FormLabel className="text-[11px]">Lect. Actual Etapa (m³)</FormLabel><FormControl><Input type="number" step="0.001" placeholder="0.000" {...lcField} onChange={e => lcField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-7" /></FormControl><FormMessage /></FormItem>)} />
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
          setEditableAnteriorIndices(prev => new Set(prev).add(etapasLecturasFields.length)); // New item's anterior is editable
      }}>Añadir Lectura de Etapa</Button>
    </div>
  );
};

export default DistribucionEtapasSection;
