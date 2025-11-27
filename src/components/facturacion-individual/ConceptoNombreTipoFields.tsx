"use client";

import React from 'react';
import { useFormContext, useFieldArray } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator"; // Corrected import
import { TextIcon, Package, Edit2, Hash, Droplets, Zap, Loader2, ListChecks, PlusCircle, Trash2, Info, Coins } from 'lucide-react';
import type { ConceptoGastoFormValues, SuministroActivo, EtapaConDetallesInfo, LecturaDetalladaSuministroItem, SuministroSeleccionadoParaConcepto } from '@/app/(authenticated)/facturacion-individual/page';
import SuministroItemDetalles from './page-specific/SuministroItemDetalles';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';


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
  const { control, watch, setValue, getValues } = useFormContext<ConceptoGastoFormValues>();
  const watchedTipoConcepto = watch("tipoConcepto");
  const watchedTieneMontoFijo = watch("suministroAguaTieneMontoFijo"); 

  const { fields: suministrosFields, append: appendSuministro, remove: removeSuministro, replace: replaceSuministros } = useFieldArray({
    control,
    name: "suministrosParaConcepto",
  });

  const handleAddSuministro = () => {
    appendSuministro({
      id: `suministro-${Date.now()}`,
      numeroSuministro: undefined,
      precioAguaM3CalculadoDelSuministro: null,
      lecturasDetalladasParaEsteConcepto: [],
    });
  };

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

  const handleTipoConceptoChange = (value: string | undefined) => {
    setValue('tipoConcepto', value as ConceptoGastoFormValues['tipoConcepto'], { shouldValidate: true });
    if (value !== 'otros') {
      setValue('tipoConceptoPersonalizado', '', { shouldValidate: false });
    }
    if (value !== 'suministro_agua') {
      replaceSuministros([]);
      setValue('suministrosParaConcepto', [], { shouldValidate: true });
      setValue('suministroAguaTieneMontoFijo', undefined); 
      setValue('suministroAguaMontoFijo', undefined); 
    } else if (getValues('suministrosParaConcepto')?.length === 0) {
      handleAddSuministro();
    }
    if (value !== 'suministro_energia') {
      setValue('numeroSuministro', '', { shouldValidate: true });
    }
  };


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
                onValueChange={handleTipoConceptoChange}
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
      
      {watchedTipoConcepto === 'suministro_energia' && (
        <FormField
          control={control}
          name="numeroSuministro"
          render={({ field }) => (
            <FormItem className="pt-2">
              <FormLabel className="flex items-center gap-2 text-sm font-semibold"><Hash className="h-4 w-4 text-primary" />Número de Suministro (Energía)</FormLabel>
              <FormControl>
                <Input placeholder="Ingresa N° de suministro de energía" {...field} className="text-sm p-2 h-auto"/>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}

      {watchedTipoConcepto === 'suministro_agua' && (
        <div className="space-y-4 pt-3">
          {suministrosFields.map((suministroItem, suministroIndex) => (
            <React.Fragment key={suministroItem.id}>
              <SuministroItemDetalles
                control={control}
                suministroIndex={suministroIndex}
                suministroItem={suministroItem}
                removeSuministro={removeSuministro}
                suministrosAguaDisponibles={suministrosAguaDisponibles}
                isLoadingSuministrosAgua={isLoadingSuministrosAgua}
                etapasDisponibles={etapasDisponibles} 
                isLoadingEtapas={isLoadingEtapas}
                memoizedDropdownOptionsAreasComunes={memoizedDropdownOptionsAreasComunes}
                memoizedDropdownOptionsGaritas={memoizedDropdownOptionsGaritas}
                watch={watch}
                setValue={setValue}
                getValues={getValues}
                isLastSuministro={suministroIndex === suministrosFields.length - 1}
              />
            </React.Fragment>
          ))}
          <Button type="button" variant="link" size="sm" onClick={handleAddSuministro} className="text-xs h-auto p-1 mt-2">
            <PlusCircle className="mr-1.5 h-3.5 w-3.5" /> Añadir Otro Suministro al Concepto
          </Button>

          <Separator />
          
          <div className="space-y-3 pt-2">
            <FormField
              control={control}
              name="suministroAguaTieneMontoFijo"
              render={({ field }) => (
                <FormItem className="space-y-2">
                    <FormLabel className="text-sm font-medium">¿Deseas agregar o restar un monto fijo?</FormLabel>
                    <FormControl>
                        <RadioGroup
                            onValueChange={field.onChange}
                            value={field.value}
                            className="flex items-center space-x-4"
                        >
                            <FormItem className="flex items-center space-x-2">
                                <FormControl><RadioGroupItem value="si" id="monto-fijo-si" /></FormControl>
                                <FormLabel htmlFor="monto-fijo-si" className="font-normal">Sí</FormLabel>
                            </FormItem>
                            <FormItem className="flex items-center space-x-2">
                                <FormControl><RadioGroupItem value="no" id="monto-fijo-no" /></FormControl>
                                <FormLabel htmlFor="monto-fijo-no" className="font-normal">No</FormLabel>
                            </FormItem>
                        </RadioGroup>
                    </FormControl>
                    <FormMessage />
                </FormItem>
              )}
            />
            {watchedTieneMontoFijo === 'si' && (
              <FormField
                control={control}
                name="suministroAguaMontoFijo"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-sm font-semibold">Monto Fijo (S/.)</FormLabel>
                    <div className="relative">
                      <Coins className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <FormControl>
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="Ej: 50.00 o -20.00"
                          {...field}
                          value={field.value ?? ""}
                          onChange={(e) => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                          className="pl-10 text-sm h-9"
                        />
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
          </div>

        </div>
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
