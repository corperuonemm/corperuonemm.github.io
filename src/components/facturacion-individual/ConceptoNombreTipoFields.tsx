
"use client";

import type React from 'react';
import { useFormContext } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { TextIcon, Package, Edit2 } from 'lucide-react'; 
import type { ConceptoGastoFormValues } from '@/app/(authenticated)/facturacion-individual/page';

const ConceptoNombreTipoFields: React.FC = () => {
  const { control, watch, setValue } = useFormContext<ConceptoGastoFormValues>();
  const watchedTipoConcepto = watch("tipoConcepto");

  return (
    <div className="space-y-6 p-4 border rounded-2xl shadow-sm bg-card">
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
                className="text-lg p-3 h-auto border-2 border-input focus:border-primary"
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
          <FormItem className="space-y-3">
            <FormLabel className="flex items-center gap-2 text-base font-semibold"><Package className="h-5 w-5 text-primary" />Tipo de Concepto</FormLabel>
            <FormControl>
              <RadioGroup
                onValueChange={(value) => {
                  field.onChange(value);
                  if (value !== 'otros') {
                    setValue('tipoConceptoPersonalizado', '', { shouldValidate: false });
                  }
                }}
                defaultValue={field.value}
                className="flex flex-col space-y-1 sm:flex-row sm:space-y-0 sm:space-x-4"
              >
                <FormItem className="flex items-center space-x-2 space-y-0">
                  <FormControl><RadioGroupItem value="suministro" id="tipo-suministro" /></FormControl>
                  <FormLabel htmlFor="tipo-suministro" className="font-normal">Suministro (Ej: Agua, Luz Común)</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-2 space-y-0">
                  <FormControl><RadioGroupItem value="cuota" id="tipo-cuota" /></FormControl>
                  <FormLabel htmlFor="tipo-cuota" className="font-normal">Cuota Fija (Ej: Mantenimiento Básico)</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-2 space-y-0">
                  <FormControl><RadioGroupItem value="otros" id="tipo-otros" /></FormControl>
                  <FormLabel htmlFor="tipo-otros" className="font-normal">Otros (Especificar)</FormLabel>
                </FormItem>
              </RadioGroup>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {watchedTipoConcepto === 'otros' && (
        <FormField
          control={control}
          name="tipoConceptoPersonalizado"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center gap-2 text-base font-semibold"><Edit2 className="h-5 w-5 text-primary" />Especificar Tipo de Concepto "Otros"</FormLabel>
              <FormControl>
                <Input placeholder="Ej: Cuota extraordinaria pintado, Reparación específica" {...field} />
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
