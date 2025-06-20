
"use client";

import React from 'react';
import { useFormContext, useFieldArray, type Control, type UseFormReturn, type FieldValues, type FieldPath } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { ListChecks, PlusCircle, Trash2, Info, Loader2 } from 'lucide-react';
import type { ConceptoGastoFormValues, SuministroActivo, EtapaConDetallesInfo, LecturaDetalladaSuministroItem } from '@/app/(authenticated)/facturacion-individual/page';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface SuministroItemDetallesProps {
  control: Control<ConceptoGastoFormValues>;
  suministroIndex: number;
  suministroItem: Record<"id", string>; // From parent useFieldArray
  removeSuministro: (index: number) => void;
  suministrosAguaDisponibles: SuministroActivo[];
  isLoadingSuministrosAgua: boolean;
  etapasDisponibles: EtapaConDetallesInfo[];
  isLoadingEtapas: boolean;
  memoizedDropdownOptionsAreasComunes: { value: string; label: string; }[];
  memoizedDropdownOptionsGaritas: { value: string; label: string; }[];
  // Pass watch, setValue, getValues from the parent form
  watch: UseFormReturn<ConceptoGastoFormValues>['watch'];
  setValue: UseFormReturn<ConceptoGastoFormValues>['setValue'];
  getValues: UseFormReturn<ConceptoGastoFormValues>['getValues'];
  isLastSuministro: boolean;
}

const SuministroItemDetalles: React.FC<SuministroItemDetallesProps> = ({
  control,
  suministroIndex,
  suministroItem,
  removeSuministro,
  suministrosAguaDisponibles,
  isLoadingSuministrosAgua,
  etapasDisponibles,
  isLoadingEtapas,
  memoizedDropdownOptionsAreasComunes,
  memoizedDropdownOptionsGaritas,
  watch,
  setValue,
  getValues
}) => {
  const { fields: lecturasDetalladasFields, append: appendLecturaDetallada, remove: removeLecturaDetallada } = useFieldArray({
    control,
    name: `suministrosParaConcepto.${suministroIndex}.lecturasDetalladasParaEsteConcepto`,
  });

  const currentNumeroSuministro = watch(`suministrosParaConcepto.${suministroIndex}.numeroSuministro`);
  const selectedSuministroData = suministrosAguaDisponibles.find(s => s.numeroSuministro === currentNumeroSuministro);
  const precioAguaM3DelSuministro = selectedSuministroData?.precioAguaM3CalculadoDelSuministro;

  const handleMontoDetalladoChange = (lecturaIndex: number) => {
    const lecturas = getValues(`suministrosParaConcepto.${suministroIndex}.lecturasDetalladasParaEsteConcepto`);
    const consumo = lecturas?.[lecturaIndex]?.consumoM3;
    const precio = getValues(`suministrosParaConcepto.${suministroIndex}.precioAguaM3CalculadoDelSuministro`);

    if (typeof consumo === 'number' && typeof precio === 'number' && precio > 0) {
      setValue(`suministrosParaConcepto.${suministroIndex}.lecturasDetalladasParaEsteConcepto.${lecturaIndex}.monto`, parseFloat((consumo * precio).toFixed(2)), { shouldValidate: true });
    } else if (typeof consumo === 'number' && (precio === undefined || precio === null || precio <= 0) ) {
      // If price is not available, but consumo is, we keep monto as is (user might input manually)
      // Or, if we want to clear monto if no price, uncomment below:
      // setValue(`suministrosParaConcepto.${suministroIndex}.lecturasDetalladasParaEsteConcepto.${lecturaIndex}.monto`, undefined, { shouldValidate: true });
    }
  };

  const montoTotalLecturasDetalladasSuministro = (getValues(`suministrosParaConcepto.${suministroIndex}.lecturasDetalladasParaEsteConcepto`) || []).reduce((sum, item) => sum + (Number(item.monto) || 0), 0);

  return (
    <Card key={suministroItem.id} className="p-3 border-border shadow-sm bg-muted/20">
      <div className="flex justify-between items-center mb-2">
        <FormField
          control={control}
          name={`suministrosParaConcepto.${suministroIndex}.numeroSuministro`}
          render={({ field }) => (
            <FormItem className="flex-1 mr-2">
              <FormLabel className="text-xs font-semibold">Suministro N° {suministroIndex + 1}</FormLabel>
              <Select
                onValueChange={(value) => {
                  field.onChange(value);
                  const supplyData = suministrosAguaDisponibles.find(s => s.numeroSuministro === value);
                  setValue(`suministrosParaConcepto.${suministroIndex}.precioAguaM3CalculadoDelSuministro`, supplyData?.precioAguaM3Calculado || null);
                  // Reset lecturas detalladas if supply changes for simplicity or add more complex logic
                  setValue(`suministrosParaConcepto.${suministroIndex}.lecturasDetalladasParaEsteConcepto`, []);
                }}
                value={field.value || ""}
                disabled={isLoadingSuministrosAgua}
              >
                <FormControl>
                  <SelectTrigger className="text-xs p-1.5 h-8">
                    <SelectValue placeholder={isLoadingSuministrosAgua ? "Cargando..." : "Seleccionar N° de Suministro"} />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {isLoadingSuministrosAgua ? (
                    <div className="flex items-center justify-center p-2"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></div>
                  ) : suministrosAguaDisponibles.length > 0 ? (
                    suministrosAguaDisponibles.map(s => (
                      <SelectItem key={s.numeroSuministro} value={s.numeroSuministro}>
                        {s.numeroSuministro}
                        {s.precioAguaM3Calculado !== undefined && s.precioAguaM3Calculado !== null && (
                          <span className="text-xs text-muted-foreground ml-2">(S/. {s.precioAguaM3Calculado.toFixed(3)}/m³)</span>
                        )}
                      </SelectItem>
                    ))
                  ) : (
                    <div className="p-2 text-xs text-muted-foreground text-center">No hay suministros activos.</div>
                  )}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="button" variant="ghost" size="icon" className="h-7 w-7 mt-5" onClick={() => removeSuministro(suministroIndex)}><Trash2 className="h-3.5 w-3.5 text-destructive" /></Button>
      </div>

      {currentNumeroSuministro && (
        <Accordion type="single" collapsible className="w-full mt-1 mb-2">
          <AccordionItem value={`detalles-suministro-${suministroIndex}`}>
            <AccordionTrigger className="text-xs font-medium hover:no-underline py-1.5">
              <div className="flex items-center gap-1.5">
                <ListChecks className="h-3.5 w-3.5 text-primary"/>
                Añadir Lecturas Detalladas para Suministro: {currentNumeroSuministro}
              </div>
            </AccordionTrigger>
            <AccordionContent className="pt-1 pb-0">
              {precioAguaM3DelSuministro !== undefined && precioAguaM3DelSuministro !== null ? (
                  <div className="p-1.5 mb-1.5 text-[10px] bg-blue-50 dark:bg-blue-900/30 border border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300 rounded-md flex items-center gap-1">
                      <Info className="h-3 w-3 flex-shrink-0" />
                      Precio/m³ para este suministro: <strong className="text-blue-800 dark:text-blue-200">S/. {precioAguaM3DelSuministro.toFixed(3)}</strong>. Se usará para calcular montos si ingresas consumo.
                  </div>
              ) : (
                    <div className="p-1.5 mb-1.5 text-[10px] bg-amber-50 dark:bg-amber-900/30 border border-amber-400 dark:border-amber-600 text-amber-700 dark:text-amber-400 rounded-md flex items-center gap-1">
                      <Info className="h-3 w-3 flex-shrink-0" />
                      Suministro seleccionado no tiene precio/m³ definido. Deberás ingresar montos manualmente.
                  </div>
              )}
              <Card className="border-border shadow-none">
                  <CardContent className="p-1.5">
                      {lecturasDetalladasFields.length > 0 && (
                          <div className="overflow-x-auto mb-1.5">
                          <Table className="min-w-[550px]">
                              <TableHeader><TableRow><TableHead className="w-[140px] text-[10px] h-6 px-1">Tipo Unidad</TableHead><TableHead className="w-[180px] text-[10px] h-6 px-1">Unidad Específica</TableHead><TableHead className="w-[90px] text-[10px] h-6 px-1 text-right">Consumo (m³)</TableHead><TableHead className="w-[90px] text-[10px] h-6 px-1 text-right">Monto (S/.)</TableHead><TableHead className="w-[40px] text-[10px] h-6 px-1 text-center">Acc.</TableHead></TableRow></TableHeader>
                              <TableBody>
                              {lecturasDetalladasFields.map((lecturaField, lecturaIndex) => (
                                  <TableRow key={lecturaField.id}>
                                  <TableCell className="py-0.5 px-1"><FormField control={control} name={`suministrosParaConcepto.${suministroIndex}.lecturasDetalladasParaEsteConcepto.${lecturaIndex}.tipoUnidad`} render={({ field: tipoField }) => (<Select onValueChange={tipoField.onChange} value={tipoField.value || ""} disabled={isLoadingEtapas}><FormControl><SelectTrigger className="h-6 text-[10px]"><SelectValue placeholder="Tipo" /></SelectTrigger></FormControl><SelectContent><SelectItem value="area_comun">Área Común</SelectItem><SelectItem value="garita">Garita</SelectItem></SelectContent></Select>)} /></TableCell>
                                  <TableCell className="py-0.5 px-1"><FormField control={control} name={`suministrosParaConcepto.${suministroIndex}.lecturasDetalladasParaEsteConcepto.${lecturaIndex}.unidadId`} render={({ field: unidadField }) => (<Select onValueChange={(value) => { const selectedOption = (watch(`suministrosParaConcepto.${suministroIndex}.lecturasDetalladasParaEsteConcepto.${lecturaIndex}.tipoUnidad`) === 'area_comun' ? memoizedDropdownOptionsAreasComunes : memoizedDropdownOptionsGaritas).find(opt => opt.value === value); setValue(`suministrosParaConcepto.${suministroIndex}.lecturasDetalladasParaEsteConcepto.${lecturaIndex}.nombreUnidadDisplay`, selectedOption?.label || ""); unidadField.onChange(value); }} value={unidadField.value || ""} disabled={isLoadingEtapas || !watch(`suministrosParaConcepto.${suministroIndex}.lecturasDetalladasParaEsteConcepto.${lecturaIndex}.tipoUnidad`)}><FormControl><SelectTrigger className="h-6 text-[10px]"><SelectValue placeholder="Unidad" /></SelectTrigger></FormControl><SelectContent>{(watch(`suministrosParaConcepto.${suministroIndex}.lecturasDetalladasParaEsteConcepto.${lecturaIndex}.tipoUnidad`) === 'area_comun' ? memoizedDropdownOptionsAreasComunes : memoizedDropdownOptionsGaritas).map(opt => (<SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>))}</SelectContent></Select>)} /></TableCell>
                                  <TableCell className="py-0.5 px-1"><FormField control={control} name={`suministrosParaConcepto.${suministroIndex}.lecturasDetalladasParaEsteConcepto.${lecturaIndex}.consumoM3`} render={({ field: consumoField }) => (<Input type="number" step="0.001" placeholder="0.000" {...consumoField} value={consumoField.value ?? ""} onChange={e => { consumoField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value)); handleMontoDetalladoChange(lecturaIndex); }} className="h-6 text-[10px] text-right" />)} /></TableCell>
                                  <TableCell className="py-0.5 px-1"><FormField control={control} name={`suministrosParaConcepto.${suministroIndex}.lecturasDetalladasParaEsteConcepto.${lecturaIndex}.monto`} render={({ field: montoField }) => (<Input type="number" step="0.01" placeholder="0.00" {...montoField} value={montoField.value ?? ""} onChange={e => montoField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))} className="h-6 text-[10px] text-right" />)} /></TableCell>
                                  <TableCell className="py-0.5 px-1 text-center"><Button type="button" variant="ghost" size="icon" className="h-6 w-6" onClick={() => removeLecturaDetallada(lecturaIndex)}><Trash2 className="h-3 w-3 text-destructive" /></Button></TableCell>
                                  </TableRow>
                              ))}
                              </TableBody>
                          </Table>
                          </div>
                      )}
                      <Button type="button" variant="outline" size="sm" className="text-[10px] h-6 mt-1.5" onClick={() => appendLecturaDetallada({ tipoUnidad: 'area_comun', unidadId: '', consumoM3: undefined, monto: undefined } as any)}><PlusCircle className="mr-1 h-3 w-3" /> Añadir Lectura Detallada</Button>
                  </CardContent>
                    {lecturasDetalladasFields.length > 0 && (
                      <CardFooter className="p-1.5 border-t bg-muted/50">
                          <div className="flex justify-end w-full items-center"><span className="text-[10px] font-semibold mr-1.5">Monto Total (Suministro {currentNumeroSuministro || 'N/A'}):</span><span className="text-xs font-bold text-primary">S/. {montoTotalLecturasDetalladasSuministro.toFixed(2)}</span></div>
                      </CardFooter>
                  )}
              </Card>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      )}
    </Card>
  );
};

export default SuministroItemDetalles;
