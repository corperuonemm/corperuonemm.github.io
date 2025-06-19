
"use client";

import React, { useEffect, useMemo } from 'react';
import { useFormContext, useFieldArray } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TextIcon, Package, Edit2, Hash, Droplets, Zap, Loader2, ListChecks, PlusCircle, Trash2, Info } from 'lucide-react';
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

interface ConceptoNombreTipoFieldsProps {
  suministrosAguaDisponibles: SuministroActivo[];
  isLoadingSuministrosAgua: boolean;
  etapasDisponibles: EtapaConDetallesInfo[];
  isLoadingEtapas: boolean;
}

const ConceptoNombreTipoFields: React.FC<ConceptoNombreTipoFieldsProps> = ({
  suministrosAguaDisponibles,
  isLoadingSuministrosAgua,
  etapasDisponibles,
  isLoadingEtapas,
}) => {
  const { control, watch, setValue } = useFormContext<ConceptoGastoFormValues>();
  const watchedTipoConcepto = watch("tipoConcepto");
  const watchedNumeroSuministro = watch("numeroSuministro");

  const { fields, append, remove } = useFieldArray({
    control,
    name: "lecturasDetalladasSuministro",
  });

  const selectedSuministroData = React.useMemo(() => {
    if (!watchedNumeroSuministro) return null;
    return suministrosAguaDisponibles.find(s => s.numeroSuministro === watchedNumeroSuministro) || null;
  }, [watchedNumeroSuministro, suministrosAguaDisponibles]);

  useEffect(() => {
    // Pre-cargar lecturas detalladas cuando cambia el suministro seleccionado
    setValue('lecturasDetalladasSuministro', []); // Limpiar lecturas anteriores
    if (selectedSuministroData) {
      const nuevasLecturas: LecturaDetalladaSuministroItem[] = [];
      (selectedSuministroData.lecturasAreasComunes || []).forEach(ac => {
        nuevasLecturas.push({
          id: `ac-${ac.etapaId}-${ac.nombreUnidad}-${Date.now()}`, // Crear un ID único para el form
          tipoUnidad: 'area_comun',
          unidadId: `area_comun:${ac.etapaId}:${ac.nombreUnidad}`,
          nombreUnidadDisplay: `${ac.nombreUnidad} (Etapa: ${ac.etapaNombre || ac.etapaId})`,
          consumoM3: ac.consumoCalculado ?? undefined,
          monto: ac.costoDirectoCalculado ?? undefined,
        });
      });
      (selectedSuministroData.lecturasGaritas || []).forEach(ga => {
        nuevasLecturas.push({
          id: `ga-${ga.etapaId}-${ga.nombreUnidad}-${Date.now()}`,
          tipoUnidad: 'garita',
          unidadId: `garita:${ga.etapaId}:${ga.nombreUnidad}`,
          nombreUnidadDisplay: `${ga.nombreUnidad} (Etapa: ${ga.etapaNombre || ga.etapaId})`,
          consumoM3: ga.consumoCalculado ?? undefined,
          monto: ga.costoDirectoCalculado ?? undefined,
        });
      });
      if (nuevasLecturas.length > 0) {
        setValue('lecturasDetalladasSuministro', nuevasLecturas);
      }
    }
  }, [selectedSuministroData, setValue]);


  const showLecturasDetalladasSection =
    (watchedTipoConcepto === 'suministro_agua' || watchedTipoConcepto === 'suministro_energia') &&
    watchedNumeroSuministro &&
    selectedSuministroData;

  const memoizedDropdownOptionsAreasComunes = React.useMemo(() => {
    if (isLoadingEtapas || !etapasDisponibles) return [];
    return etapasDisponibles.flatMap(etapa =>
        etapa.nombreAreaComun ? [{
            value: `area_comun:${etapa.id}:${etapa.nombreAreaComun}`,
            label: `${etapa.nombreAreaComun} (Etapa: ${etapa.nombre.replace(/^Etapa\s+/i, '').trim()})`
        }] : []
    );
  }, [isLoadingEtapas, etapasDisponibles]);

  const memoizedDropdownOptionsGaritas = React.useMemo(() => {
    if (isLoadingEtapas || !etapasDisponibles) return [];
    return etapasDisponibles.flatMap(etapa =>
        etapa.nombreGarita ? [{
            value: `garita:${etapa.id}:${etapa.nombreGarita}`,
            label: `${etapa.nombreGarita} (Etapa: ${etapa.nombre.replace(/^Etapa\s+/i, '').trim()})`
        }] : []
    );
  }, [isLoadingEtapas, etapasDisponibles]);

  const handleMontoDetalladoChange = (index: number) => {
    const lecturas = watch('lecturasDetalladasSuministro') || [];
    const consumo = lecturas[index]?.consumoM3;
    const precio = selectedSuministroData?.precioAguaM3Calculado;

    if (typeof consumo === 'number' && typeof precio === 'number' && precio > 0) {
      setValue(`lecturasDetalladasSuministro.${index}.monto`, parseFloat((consumo * precio).toFixed(2)), { shouldValidate: true });
    }
  };

  const montoTotalLecturasDetalladas = React.useMemo(() => {
    const lecturas = watch('lecturasDetalladasSuministro') || [];
    return lecturas.reduce((sum, item) => sum + (Number(item.monto) || 0), 0);
  }, [watch('lecturasDetalladasSuministro')]);


  return (
    <div className="space-y-2 p-3 border rounded-2xl shadow-sm bg-card">
      <FormField
        control={control}
        name="conceptoGeneral"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="flex items-center gap-2 text-base font-semibold"><TextIcon className="h-5 w-5 text-primary" />Nombre del Concepto General</FormLabel>
            <FormControl>
              <Input
                placeholder="Ej: Mantenimiento de Ascensores Mensual"
                {...field}
                className="text-base p-2 h-auto border-input focus:border-primary"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="tipoConcepto"
        render={({ field }) => (
          <FormItem className="space-y-1.5">
            <FormLabel className="flex items-center gap-2 text-base font-semibold"><Package className="h-5 w-5 text-primary" />Tipo de Concepto</FormLabel>
            <FormControl>
              <RadioGroup
                onValueChange={(value) => {
                  field.onChange(value);
                  if (value !== 'otros') {
                    setValue('tipoConceptoPersonalizado', '', { shouldValidate: false });
                  }
                  if (value !== 'suministro_energia' && value !== 'suministro_agua') {
                    setValue('numeroSuministro', '', { shouldValidate: true });
                    setValue('lecturasDetalladasSuministro', [], { shouldValidate: true });
                  }
                }}
                value={field.value}
                className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1"
              >
                <FormItem className="flex items-center space-x-1.5 space-y-0">
                  <FormControl><RadioGroupItem value="suministro_energia" id="tipo-suministro-energia" /></FormControl>
                  <FormLabel htmlFor="tipo-suministro-energia" className="font-normal text-sm flex items-center gap-1"><Zap className="h-4 w-4 text-yellow-500" />Suministro Energía</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-1.5 space-y-0">
                  <FormControl><RadioGroupItem value="suministro_agua" id="tipo-suministro-agua" /></FormControl>
                  <FormLabel htmlFor="tipo-suministro-agua" className="font-normal text-sm flex items-center gap-1"><Droplets className="h-4 w-4 text-blue-500" />Suministro Agua</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-1.5 space-y-0">
                  <FormControl><RadioGroupItem value="cuota" id="tipo-cuota" /></FormControl>
                  <FormLabel htmlFor="tipo-cuota" className="font-normal text-sm">Cuota Fija</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-1.5 space-y-0">
                  <FormControl><RadioGroupItem value="otros" id="tipo-otros" /></FormControl>
                  <FormLabel htmlFor="tipo-otros" className="font-normal text-sm">Otros</FormLabel>
                </FormItem>
              </RadioGroup>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {(watchedTipoConcepto === 'suministro_energia' || watchedTipoConcepto === 'suministro_agua') && (
        <FormField
          control={control}
          name="numeroSuministro"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center gap-2 text-sm font-semibold"><Hash className="h-4 w-4 text-primary" />Número de Suministro</FormLabel>
              <Select
                onValueChange={(value) => {
                  field.onChange(value);
                  // No limpiar lecturas aquí, se hace en el useEffect de selectedSuministroData
                }}
                value={field.value || ""}
                disabled={isLoadingSuministrosAgua}
              >
                <FormControl>
                  <SelectTrigger className="text-sm p-2 h-auto">
                    <SelectValue placeholder={isLoadingSuministrosAgua ? "Cargando suministros..." : "Seleccionar suministro"} />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {isLoadingSuministrosAgua ? (
                    <div className="flex items-center justify-center p-2">
                      <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                    </div>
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
                    <div className="p-2 text-xs text-muted-foreground text-center">No hay suministros registrados para este mes.</div>
                  )}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      )}

      {showLecturasDetalladasSection && (
        <Accordion type="single" collapsible className="w-full mt-3 pt-3 border-t">
          <AccordionItem value="item-1">
            <AccordionTrigger className="text-sm font-medium hover:no-underline py-2">
              <div className="flex items-center gap-2">
                <ListChecks className="h-4 w-4 text-primary"/>
                Ver/Añadir Lecturas Detalladas del Suministro: {watchedNumeroSuministro}
              </div>
            </AccordionTrigger>
            <AccordionContent className="pt-2 pb-1">
              {selectedSuministroData?.precioAguaM3Calculado !== undefined && selectedSuministroData?.precioAguaM3Calculado !== null ? (
                <div className="p-2 mb-2 text-xs bg-blue-50 dark:bg-blue-900/30 border border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300 rounded-md flex items-center gap-1.5">
                  <Info className="h-3.5 w-3.5 flex-shrink-0" />
                  Precio por m³ de este suministro: <strong className="text-blue-800 dark:text-blue-200">S/. {selectedSuministroData.precioAguaM3Calculado.toFixed(3)}</strong>. Se usará para calcular montos si ingresas consumo.
                </div>
              ) : (
                <div className="p-2 mb-2 text-xs bg-amber-50 dark:bg-amber-900/30 border border-amber-400 dark:border-amber-600 text-amber-700 dark:text-amber-400 rounded-md flex items-center gap-1.5">
                  <Info className="h-3.5 w-3.5 flex-shrink-0" />
                  Este suministro no tiene un precio por m³ definido. Deberás ingresar los montos manualmente.
                </div>
              )}
              <Card className="border-border shadow-sm">
                <CardContent className="p-2">
                  {fields.length > 0 && (
                    <div className="overflow-x-auto mb-2">
                      <Table className="min-w-[600px]">
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-[150px] text-xs">Tipo Unidad</TableHead>
                            <TableHead className="w-[200px] text-xs">Unidad Específica</TableHead>
                            <TableHead className="w-[100px] text-xs text-right">Consumo (m³)</TableHead>
                            <TableHead className="w-[100px] text-xs text-right">Monto (S/.)</TableHead>
                            <TableHead className="w-[50px] text-xs text-center">Acción</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {fields.map((field, index) => (
                            <TableRow key={field.id}>
                              <TableCell className="py-1 px-1.5">
                                <FormField
                                  control={control}
                                  name={`lecturasDetalladasSuministro.${index}.tipoUnidad`}
                                  render={({ field: tipoField }) => (
                                    <Select onValueChange={tipoField.onChange} value={tipoField.value || ""} disabled={isLoadingEtapas}>
                                      <FormControl><SelectTrigger className="h-7 text-xs"><SelectValue placeholder="Tipo" /></SelectTrigger></FormControl>
                                      <SelectContent><SelectItem value="area_comun">Área Común</SelectItem><SelectItem value="garita">Garita</SelectItem></SelectContent>
                                    </Select>
                                  )}
                                />
                              </TableCell>
                              <TableCell className="py-1 px-1.5">
                                <FormField
                                  control={control}
                                  name={`lecturasDetalladasSuministro.${index}.unidadId`}
                                  render={({ field: unidadField }) => (
                                    <Select
                                      onValueChange={(value) => {
                                        const selectedOption = (watch(`lecturasDetalladasSuministro.${index}.tipoUnidad`) === 'area_comun' ? memoizedDropdownOptionsAreasComunes : memoizedDropdownOptionsGaritas).find(opt => opt.value === value);
                                        setValue(`lecturasDetalladasSuministro.${index}.nombreUnidadDisplay`, selectedOption?.label || "");
                                        unidadField.onChange(value);
                                      }}
                                      value={unidadField.value || ""}
                                      disabled={isLoadingEtapas || !watch(`lecturasDetalladasSuministro.${index}.tipoUnidad`)}
                                    >
                                      <FormControl><SelectTrigger className="h-7 text-xs"><SelectValue placeholder="Unidad" /></SelectTrigger></FormControl>
                                      <SelectContent>
                                        {(watch(`lecturasDetalladasSuministro.${index}.tipoUnidad`) === 'area_comun' ? memoizedDropdownOptionsAreasComunes : memoizedDropdownOptionsGaritas).map(opt => (
                                          <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  )}
                                />
                              </TableCell>
                              <TableCell className="py-1 px-1.5">
                                <FormField
                                  control={control}
                                  name={`lecturasDetalladasSuministro.${index}.consumoM3`}
                                  render={({ field: consumoField }) => (
                                    <Input type="number" step="0.001" placeholder="0.000" {...consumoField}
                                      value={consumoField.value ?? ""}
                                      onChange={e => { consumoField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value)); handleMontoDetalladoChange(index); }}
                                      className="h-7 text-xs text-right" />
                                  )}
                                />
                              </TableCell>
                              <TableCell className="py-1 px-1.5">
                                <FormField
                                  control={control}
                                  name={`lecturasDetalladasSuministro.${index}.monto`}
                                  render={({ field: montoField }) => (
                                    <Input type="number" step="0.01" placeholder="0.00" {...montoField}
                                      value={montoField.value ?? ""}
                                      onChange={e => montoField.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                                      className="h-7 text-xs text-right" />
                                  )}
                                />
                              </TableCell>
                              <TableCell className="py-1 px-1.5 text-center">
                                <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => remove(index)}><Trash2 className="h-3.5 w-3.5 text-destructive" /></Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-xs h-7 mt-2"
                    onClick={() => append({ tipoUnidad: 'area_comun', unidadId: '', consumoM3: undefined, monto: undefined } as any)}
                  >
                    <PlusCircle className="mr-1.5 h-3.5 w-3.5" /> Añadir Ítem de Lectura
                  </Button>
                </CardContent>
                 {fields.length > 0 && (
                  <CardFooter className="p-2 border-t bg-muted/50">
                    <div className="flex justify-end w-full items-center">
                      <span className="text-xs font-semibold mr-2">Monto Total de Lecturas Detalladas:</span>
                      <span className="text-sm font-bold text-primary">S/. {montoTotalLecturasDetalladas.toFixed(2)}</span>
                    </div>
                  </CardFooter>
                )}
              </Card>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      )}

      {watchedTipoConcepto === 'otros' && (
        <FormField
          control={control}
          name="tipoConceptoPersonalizado"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center gap-2 text-sm font-semibold"><Edit2 className="h-4 w-4 text-primary" />Especificar Tipo "Otros"</FormLabel>
              <FormControl>
                <Input placeholder="Ej: Cuota pintado" {...field} className="text-sm p-2 h-auto"/>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
    </div>
  );
};

export default ConceptoNombreTipoFields;
    
