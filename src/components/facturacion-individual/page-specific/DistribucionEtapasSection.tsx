
"use client";

import type React from 'react';
import { useFormContext, type UseFieldArrayReturn, Controller } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Layers, Trash } from "lucide-react";
import type { SuministroAguaFormValues, EtapaConDetallesInfo } from '@/app/(authenticated)/facturacion-individual/page';
import { cn } from '@/lib/utils';
import { Label } from "@/components/ui/label"; // Added this line

interface DistribucionEtapasSectionProps {
  etapasLecturasFields: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasEtapas", "id">['fields'];
  appendEtapaLectura: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasEtapas", "id">['append'];
  removeEtapaLectura: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasEtapas", "id">['remove'];
  memoizedDropdownOptionsEtapas: { value: string; label: string; }[];
  isLoadingEtapas: boolean;
  precioM3CalculadoSuministro: number;
}

const DistribucionEtapasSection: React.FC<DistribucionEtapasSectionProps> = ({
  etapasLecturasFields,
  appendEtapaLectura,
  removeEtapaLectura,
  memoizedDropdownOptionsEtapas,
  isLoadingEtapas,
  precioM3CalculadoSuministro,
}) => {
  const { control, watch } = useFormContext<SuministroAguaFormValues>();
  const watchedIncluirEtapas = watch("incluirEtapasEnDistribucion");
  const watchedLecturasEtapas = watch("lecturasEtapas");

  return (
    <>
      <FormField
        control={control}
        name="incluirEtapasEnDistribucion"
        render={({ field }) => (
          <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
            <div className="space-y-0.5">
              <FormLabel className="flex items-center gap-2"><Layers className="h-4 w-4 text-primary" />Incluir Lecturas de Medidores Generales de Etapas</FormLabel>
            </div>
            <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
          </FormItem>
        )}
      />
      {watchedIncluirEtapas && (
        <div className="pl-4 border-l-2 ml-2 space-y-3">
          {etapasLecturasFields.map((item, index) => {
            const currentLecturaEtapa = watchedLecturasEtapas?.[index];
            const tieneLecturaPropiaEtapa = currentLecturaEtapa?.tieneLecturaPropia;
            const lectAntEtapa = Number(currentLecturaEtapa?.lecturaAnterior);
            const lectActEtapa = Number(currentLecturaEtapa?.lecturaActual);
            const consumoEtapa = (tieneLecturaPropiaEtapa && !isNaN(lectActEtapa) && !isNaN(lectAntEtapa) && lectActEtapa >= lectAntEtapa) ? (lectActEtapa - lectAntEtapa) : 0;
            const costoEstimadoEtapa = consumoEtapa * precioM3CalculadoSuministro;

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
                          <SelectContent>{memoizedDropdownOptionsEtapas.map(opt => <SelectItem key={opt.value} value={opt.value} className="text-xs">{opt.label}</SelectItem>)}</SelectContent>
                        </Select><FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => removeEtapaLectura(index)}><Trash className="h-4 w-4 text-destructive" /></Button>
                </div>
                <FormField
                  control={control}
                  name={`lecturasEtapas.${index}.tieneLecturaPropia`}
                  render={({ field: swField }) => (
                    <FormItem className="flex flex-row items-center justify-between rounded-lg border p-2 mb-2 bg-background/50">
                      <Label htmlFor={`etapa-lectura-${index}`} className="text-xs">Tiene Lectura Propia?</Label>
                      <FormControl><Switch id={`etapa-lectura-${index}`} checked={swField.value} onCheckedChange={swField.onChange} /></FormControl>
                    </FormItem>
                  )}
                />
                <div className={cn("grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs", !tieneLecturaPropiaEtapa && "opacity-60 pointer-events-none")}>
                  <FormField control={control} name={`lecturasEtapas.${index}.lecturaAnterior`} render={({ field: laField }) => (<FormItem><FormLabel className="text-[11px]">Lect. Anterior Etapa (m³)</FormLabel><FormControl><Input type="number" step="0.001" placeholder="0.000" {...laField} disabled={!tieneLecturaPropiaEtapa} onChange={e => laField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-7" /></FormControl><FormMessage /></FormItem>)} />
                  <FormField control={control} name={`lecturasEtapas.${index}.lecturaActual`} render={({ field: lcField }) => (<FormItem><FormLabel className="text-[11px]">Lect. Actual Etapa (m³)</FormLabel><FormControl><Input type="number" step="0.001" placeholder="0.000" {...lcField} disabled={!tieneLecturaPropiaEtapa} onChange={e => lcField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-7" /></FormControl><FormMessage /></FormItem>)} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs mt-2">
                  <div><Label className="text-[11px]">Consumo Etapa (m³)</Label><Input type="text" value={`${tieneLecturaPropiaEtapa ? consumoEtapa.toFixed(3) : '0.000'} m³`} readOnly className={cn("h-7 bg-background/50 font-medium", !tieneLecturaPropiaEtapa && "opacity-60")} /></div>
                  <div><Label className="text-[11px]">Costo Estimado Etapa (S/.)</Label><Input type="text" value={`S/. ${tieneLecturaPropiaEtapa ? costoEstimadoEtapa.toFixed(2) : '0.00'}`} readOnly className={cn("h-7 bg-background/50 font-bold text-primary", !tieneLecturaPropiaEtapa && "opacity-60")} /></div>
                </div>
              </Card>
            );
          })}
          <Button type="button" variant="outline" size="sm" className="text-xs h-7" onClick={() => appendEtapaLectura({ id: `etapa-${Date.now()}`, etapaId: '', nombreUnidad: '', tieneLecturaPropia: true, lecturaAnterior: undefined, lecturaActual: undefined, distribucionCosto: 'porcentaje', numeroUnidadesParaDistribucion: undefined })}>Añadir Lectura de Etapa</Button>
        </div>
      )}
    </>
  );
};

export default DistribucionEtapasSection;
