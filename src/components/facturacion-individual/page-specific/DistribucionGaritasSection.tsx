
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
import { Aperture, Trash } from "lucide-react"; // Using Aperture as a generic icon for Garita
import type { SuministroAguaFormValues, EtapaConDetallesInfo } from '@/app/(authenticated)/facturacion-individual/page';
import { cn } from '@/lib/utils';
import { Label } from "@/components/ui/label"; // Added this line

interface DistribucionGaritasSectionProps {
  garitasFields: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasGaritas", "id">['fields'];
  appendGarita: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasGaritas", "id">['append'];
  removeGarita: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasGaritas", "id">['remove'];
  memoizedDropdownOptionsGaritas: { value: string; label: string; }[];
  isLoadingEtapas: boolean; // Assuming Garitas might also depend on Etapas loading for options
  precioM3CalculadoSuministro: number;
  costoEstimadoPorUnidadSinLectura: number;
}

const DistribucionGaritasSection: React.FC<DistribucionGaritasSectionProps> = ({
  garitasFields,
  appendGarita,
  removeGarita,
  memoizedDropdownOptionsGaritas,
  isLoadingEtapas,
  precioM3CalculadoSuministro,
  costoEstimadoPorUnidadSinLectura,
}) => {
  const { control, watch, getValues } = useFormContext<SuministroAguaFormValues>();
  const watchedIncluirGaritas = watch("incluirGaritasEnDistribucion");
  const watchedLecturasGaritas = watch("lecturasGaritas");

  return (
    <>
      <FormField
        control={control}
        name="incluirGaritasEnDistribucion"
        render={({ field }) => (
          <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 mt-3">
            <div className="space-y-0.5">
              <FormLabel className="flex items-center gap-2"><Aperture className="h-4 w-4 text-primary" />Incluir Lecturas de Medidores de Garitas</FormLabel>
            </div>
            <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
          </FormItem>
        )}
      />
      {watchedIncluirGaritas && (
        <div className="pl-4 border-l-2 ml-2 space-y-3">
          {garitasFields.map((item, index) => {
            const currentLecturaGA = watchedLecturasGaritas?.[index];
            const tieneLecturaPropiaGA = currentLecturaGA?.tieneLecturaPropia;
            let costoEstimadoGA_Display = 0;
            let consumoGA = 0;

            if (tieneLecturaPropiaGA) {
              const lectAntGA = Number(currentLecturaGA?.lecturaAnterior);
              const lectActGA = Number(currentLecturaGA?.lecturaActual);
              if (!isNaN(lectAntGA) && !isNaN(lectActGA) && lectActGA >= lectAntGA && precioM3CalculadoSuministro > 0) {
                consumoGA = lectActGA - lectAntGA;
                costoEstimadoGA_Display = consumoGA * precioM3CalculadoSuministro;
              }
            } else {
              costoEstimadoGA_Display = costoEstimadoPorUnidadSinLectura;
            }

            const distribucionCostoGA = currentLecturaGA?.distribucionCosto;
            const numUnidadesGA = Number(currentLecturaGA?.numeroUnidadesParaDistribucion);
            let costoPorUnidadGA = 0;
            if (distribucionCostoGA === 'numero_unidades' && costoEstimadoGA_Display > 0 && !isNaN(numUnidadesGA) && numUnidadesGA > 0) {
              costoPorUnidadGA = costoEstimadoGA_Display / numUnidadesGA;
            }

            return (
              <Card key={item.id} className="p-3 bg-muted/30">
                <div className="flex justify-between items-center mb-2">
                  <FormField
                    control={control}
                    name={`lecturasGaritas.${index}.garitaSelectionKey`}
                    render={({ field: garitaSelectField }) => (
                      <FormItem className="flex-1 mr-2">
                        <Select onValueChange={garitaSelectField.onChange} value={garitaSelectField.value || ""} disabled={isLoadingEtapas || memoizedDropdownOptionsGaritas.length === 0}>
                          <FormControl><SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Seleccionar Garita" /></SelectTrigger></FormControl>
                          <SelectContent>{memoizedDropdownOptionsGaritas.map(opt => <SelectItem key={opt.value} value={opt.value} className="text-xs">{opt.label}</SelectItem>)}</SelectContent>
                        </Select><FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => removeGarita(index)}><Trash className="h-4 w-4 text-destructive" /></Button>
                </div>
                <FormField control={control} name={`lecturasGaritas.${index}.tieneLecturaPropia`} render={({ field }) => (<FormItem className="flex flex-row items-center justify-between rounded-lg border p-2 mb-2 bg-background/50"><Label htmlFor={`ga-lectura-${index}`} className="text-xs">Tiene Lectura Propia?</Label><FormControl><Switch id={`ga-lectura-${index}`} checked={field.value} onCheckedChange={field.onChange} /></FormControl></FormItem>)} />
                <div className={cn("grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs", !tieneLecturaPropiaGA && "opacity-60 pointer-events-none")}>
                  <FormField control={control} name={`lecturasGaritas.${index}.lecturaAnterior`} render={({ field: laField }) => (<FormItem><FormLabel className="text-[11px]">Lect. Anterior Garita (m³)</FormLabel><FormControl><Input type="number" step="0.001" placeholder="0.000" {...laField} disabled={!tieneLecturaPropiaGA} onChange={e => laField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-7" /></FormControl><FormMessage /></FormItem>)} />
                  <FormField control={control} name={`lecturasGaritas.${index}.lecturaActual`} render={({ field: lcField }) => (<FormItem><FormLabel className="text-[11px]">Lect. Actual Garita (m³)</FormLabel><FormControl><Input type="number" step="0.001" placeholder="0.000" {...lcField} disabled={!tieneLecturaPropiaGA} onChange={e => lcField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-7" /></FormControl><FormMessage /></FormItem>)} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs mt-2">
                  <div><Label className="text-[11px]">Consumo Garita (m³)</Label><Input type="text" value={`${tieneLecturaPropiaGA ? consumoGA.toFixed(3) : '0.000'} m³`} readOnly className={cn("h-7 bg-background/50 font-medium", !tieneLecturaPropiaGA && "opacity-60")} /></div>
                  <div><Label className="text-[11px]">Costo Estimado Garita (S/.)</Label><Input type="text" value={`S/. ${costoEstimadoGA_Display.toFixed(2)}`} readOnly className="h-7 bg-background/50 font-bold text-primary" /></div>
                </div>
                {!tieneLecturaPropiaGA && <p className="text-[10px] text-blue-600 dark:text-blue-400 mt-1">Costo estimado basado en el remanente del recibo general distribuido equitativamente.</p>}
                <Separator className="my-2" />
                <FormField control={control} name={`lecturasGaritas.${index}.distribucionCosto`} render={({ field: distField }) => (<FormItem className="space-y-1"><FormLabel className="text-[11px] font-semibold">Distribuir Costo por:</FormLabel><FormControl><RadioGroup onValueChange={distField.onChange} value={distField.value} className="flex flex-row gap-2"><FormItem className="flex items-center space-x-1"><FormControl><RadioGroupItem value="numero_unidades" /></FormControl><FormLabel className="text-[11px] font-normal">N° Unidades</FormLabel></FormItem><FormItem className="flex items-center space-x-1"><FormControl><RadioGroupItem value="porcentaje" /></FormControl><FormLabel className="text-[11px] font-normal">% Participación</FormLabel></FormItem></RadioGroup></FormControl><FormMessage className="text-[10px]" /></FormItem>)} />
                {getValues(`lecturasGaritas.${index}.distribucionCosto`) === 'numero_unidades' && (<><FormField control={control} name={`lecturasGaritas.${index}.numeroUnidadesParaDistribucion`} render={({ field: numUnidadesField }) => (<FormItem className="mt-1"><FormLabel className="text-[11px]">N° Unidades para División</FormLabel><FormControl><Input type="number" step="1" min="0" placeholder="0" {...numUnidadesField} onChange={e => numUnidadesField.onChange(e.target.value === '' ? undefined : parseInt(e.target.value, 10))} className="h-7 text-xs" /></FormControl><FormMessage className="text-[10px]" /></FormItem>)} /><div className="mt-1"><Label className="text-[11px]">S/. por Unidad (Calculado)</Label><Input type="text" value={`S/. ${costoPorUnidadGA.toFixed(2)}`} readOnly className="h-7 text-xs bg-background/50 font-semibold" /></div></>)}
                <p className="text-[10px] text-muted-foreground mt-1">
                  Define cómo se distribuirá el costo de esta garita (medido o asignado) a los departamentos.
                </p>
              </Card>
            );
          })}
          <Button type="button" variant="outline" size="sm" className="text-xs h-7" onClick={() => appendGarita({ id: `ga-${Date.now()}`, garitaSelectionKey: null, etapaId: '', nombreUnidad: '', tieneLecturaPropia: false, lecturaAnterior: undefined, lecturaActual: undefined, distribucionCosto: 'porcentaje', numeroUnidadesParaDistribucion: undefined })}>Añadir Lectura de Garita</Button>
        </div>
      )}
    </>
  );
};

export default DistribucionGaritasSection;
