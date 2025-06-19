
"use client";

import type React from 'react';
import { useFormContext } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { TextIcon, Package, Edit2, Hash } from 'lucide-react';
import type { ConceptoGastoFormValues } from '@/app/(authenticated)/facturacion-individual/page';

const ConceptoNombreTipoFields: React.FC = () => {
  const { control, watch, setValue } = useFormContext<ConceptoGastoFormValues>();
  const watchedTipoConcepto = watch("tipoConcepto");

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
                    setValue('numeroSuministro', '', { shouldValidate: false });
                  }
                }}
                value={field.value}
                className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1"
              >
                <FormItem className="flex items-center space-x-1.5 space-y-0">
                  <FormControl><RadioGroupItem value="suministro_energia" id="tipo-suministro-energia" /></FormControl>
                  <FormLabel htmlFor="tipo-suministro-energia" className="font-normal text-sm">Suministro Energía</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-1.5 space-y-0">
                  <FormControl><RadioGroupItem value="suministro_agua" id="tipo-suministro-agua" /></FormControl>
                  <FormLabel htmlFor="tipo-suministro-agua" className="font-normal text-sm">Suministro Agua</FormLabel>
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
              <FormControl>
                <Input placeholder="Ej: 1234567" {...field} className="text-sm p-2 h-auto"/>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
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
