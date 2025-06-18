
"use client";

import type React from 'react';
import { useFormContext, type UseFieldArrayReturn } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { Dumbbell, Trash } from "lucide-react";
import type { SuministroAguaFormValues, EtapaConDetallesInfo } from '@/app/(authenticated)/facturacion-individual/page';
import { cn } from '@/lib/utils';
import { Label } from "@/components/ui/label"; // Added this line

interface DistribucionAreasComunesSectionProps {
  areasComunesFields: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasAreasComunes", "id">['fields'];
  appendAreaComun: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasAreasComunes", "id">['append'];
  removeAreaComun: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasAreasComunes", "id">['remove'];
  memoizedDropdownOptionsAreasComunes: { value: string; label: string; }[];
  isLoadingEtapas: boolean;
  precioM3CalculadoSuministro: number;
  costoEstimadoPorUnidadSinLectura: number;
}

const DistribucionAreasComunesSection: React.FC<DistribucionAreasComunesSectionProps> = ({
  areasComunesFields,
  appendAreaComun,
  removeAreaComun,
  memoizedDropdownOptionsAreasComunes,
  isLoadingEtapas,
  precioM3CalculadoSuministro,
  costoEstimadoPorUnidadSinLectura,
}) => {
  const { control, watch, getValues } = useFormContext<SuministroAguaFormValues>();
  const watchedIncluirAreasComunes = watch("incluirAreasComunesEnDistribucion");
  const watchedLecturasAreasComunes = watch("lecturasAreasComunes");

  return (
    <>
      <FormField
        control={control}
        name="incluirAreasComunesEnDistribucion"
        render={({ field }) => (
          <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 mt-3">
            <div className="space-y-0.5">
              <FormLabel className="flex items-center gap-2"><Dumbbell className="h-4 w-4 text-primary" />Incluir Lecturas de Medidores de Áreas Comunes</FormLabel>
            </div>
            <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
          </FormItem>
        )}
      />
      {watchedIncluirAreasComunes && (
        <div className="pl-4 border-l-2 ml-2 space-y-3">
          {areasComunesFields.map((item, index) => {
            const currentLecturaAC = watchedLecturasAreasComunes?.[index];
            const tieneLecturaPropiaAC = currentLecturaAC?.tieneLecturaPropia;
            let costoEstimadoAC_Display = 0;
            let consumoAC = 0;

            if (tieneLecturaPropiaAC) {
              const lectAntAC = Number(currentLecturaAC?.lecturaAnterior);
              const lectActAC = Number(currentLecturaAC?.lecturaActual);
              if (!isNaN(lectAntAC) && !isNaN(lectActAC) && lectActAC >= lectAntAC && precioM3CalculadoSuministro > 0) {
                consumoAC = lectActAC - lectAntAC;
                costoEstimadoAC_Display = consumoAC * precioM3CalculadoSuministro;
              }
            } else {
              costoEstimadoAC_Display = costoEstimadoPorUnidadSinLectura;
            }

            const distribucionCostoAC = currentLecturaAC?.distribucionCosto;
            const numUnidadesAC = Number(currentLecturaAC?.numeroUnidadesParaDistribucion);
            let costoPorUnidadAC = 0;
            if (distribucionCostoAC === 'numero_unidades' && costoEstimadoAC_Display > 0 && !isNaN(numUnidadesAC) && numUnidadesAC > 0) {
              costoPorUnidadAC = costoEstimadoAC_Display / numUnidadesAC;
            }

            return (
              <Card key={item.id} className="p-3 bg-muted/30">
                <div className="flex justify-between items-center mb-2">
                  <FormField
                    control={control}
                    name={`lecturasAreasComunes.${index}.areaComunSelectionKey`}
                    render={({ field: areaSelectField }) => (
                      <FormItem className="flex-1 mr-2">
                        <Select onValueChange={areaSelectField.onChange} value={areaSelectField.value || ""} disabled={isLoadingEtapas || memoizedDropdownOptionsAreasComunes.length === 0}>
                          <FormControl><SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Seleccionar Área Común" /></SelectTrigger></FormControl>
                          <SelectContent>{memoizedDropdownOptionsAreasComunes.map(opt => <SelectItem key={opt.value} value={opt.value} className="text-xs">{opt.label}</SelectItem>)}</SelectContent>
                        </Select><FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => removeAreaComun(index)}><Trash className="h-4 w-4 text-destructive" /></Button>
                </div>
                <FormField control={control} name={`lecturasAreasComunes.${index}.tieneLecturaPropia`} render={({ field }) => (<FormItem className="flex flex-row items-center justify-between rounded-lg border p-2 mb-2 bg-background/50"><Label htmlFor={`ac-lectura-${index}`} className="text-xs">Tiene Lectura Propia?</Label><FormControl><Switch id={`ac-lectura-${index}`} checked={field.value} onCheckedChange={field.onChange} /></FormControl></FormItem>)} />
                <div className={cn("grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs", !tieneLecturaPropiaAC && "opacity-60 pointer-events-none")}>
                  <FormField control={control} name={`lecturasAreasComunes.${index}.lecturaAnterior`} render={({ field: laField }) => (<FormItem><FormLabel className="text-[11px]">Lect. Anterior Área (m³)</FormLabel><FormControl><Input type="number" step="0.001" placeholder="0.000" {...laField} disabled={!tieneLecturaPropiaAC} onChange={e => laField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-7" /></FormControl><FormMessage /></FormItem>)} />
                  <FormField control={control} name={`lecturasAreasComunes.${index}.lecturaActual`} render={({ field: lcField }) => (<FormItem><FormLabel className="text-[11px]">Lect. Actual Área (m³)</FormLabel><FormControl><Input type="number" step="0.001" placeholder="0.000" {...lcField} disabled={!tieneLecturaPropiaAC} onChange={e => lcField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-7" /></FormControl><FormMessage /></FormItem>)} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs mt-2">
                  <div><Label className="text-[11px]">Consumo Área (m³)</Label><Input type="text" value={`${tieneLecturaPropiaAC ? consumoAC.toFixed(3) : '0.000'} m³`} readOnly className={cn("h-7 bg-background/50 font-medium", !tieneLecturaPropiaAC && "opacity-60")} /></div>
                  <div><Label className="text-[11px]">Costo Estimado Área (S/.)</Label><Input type="text" value={`S/. ${costoEstimadoAC_Display.toFixed(2)}`} readOnly className="h-7 bg-background/50 font-bold text-primary" /></div>
                </div>
                {!tieneLecturaPropiaAC && <p className="text-[10px] text-blue-600 dark:text-blue-400 mt-1">Costo estimado basado en el remanente del recibo general distribuido equitativamente.</p>}
                <Separator className="my-2" />
                <FormField control={control} name={`lecturasAreasComunes.${index}.distribucionCosto`} render={({ field: distField }) => (<FormItem className="space-y-1"><FormLabel className="text-[11px] font-semibold">Distribuir Costo por:</FormLabel><FormControl><RadioGroup onValueChange={distField.onChange} value={distField.value} className="flex flex-row gap-2"><FormItem className="flex items-center space-x-1"><FormControl><RadioGroupItem value="numero_unidades" /></FormControl><FormLabel className="text-[11px] font-normal">N° Unidades</FormLabel></FormItem><FormItem className="flex items-center space-x-1"><FormControl><RadioGroupItem value="porcentaje" /></FormControl><FormLabel className="text-[11px] font-normal">% Participación</FormLabel></FormItem></RadioGroup></FormControl><FormMessage className="text-[10px]" /></FormItem>)} />
                {getValues(`lecturasAreasComunes.${index}.distribucionCosto`) === 'numero_unidades' && (<><FormField control={control} name={`lecturasAreasComunes.${index}.numeroUnidadesParaDistribucion`} render={({ field: numUnidadesField }) => (<FormItem className="mt-1"><FormLabel className="text-[11px]">N° Unidades para División</FormLabel><FormControl><Input type="number" step="1" min="0" placeholder="0" {...numUnidadesField} onChange={e => numUnidadesField.onChange(e.target.value === '' ? undefined : parseInt(e.target.value, 10))} className="h-7 text-xs" /></FormControl><FormMessage className="text-[10px]" /></FormItem>)} /><div className="mt-1"><Label className="text-[11px]">S/. por Unidad (Calculado)</Label><Input type="text" value={`S/. ${costoPorUnidadAC.toFixed(2)}`} readOnly className="h-7 text-xs bg-background/50 font-semibold" /></div></>)}
                <p className="text-[10px] text-muted-foreground mt-1">
                  Define cómo se distribuirá el costo de esta área (medido o asignado) a los departamentos.
                </p>
              </Card>
            );
          })}
          <Button type="button" variant="outline" size="sm" className="text-xs h-7" onClick={() => appendAreaComun({ id: `ac-${Date.now()}`, areaComunSelectionKey: null, etapaId: '', nombreUnidad: '', tieneLecturaPropia: false, lecturaAnterior: undefined, lecturaActual: undefined, distribucionCosto: 'porcentaje', numeroUnidadesParaDistribucion: undefined })}>Añadir Lectura de Área Común</Button>
        </div>
      )}
    </>
  );
};

export default DistribucionAreasComunesSection;

