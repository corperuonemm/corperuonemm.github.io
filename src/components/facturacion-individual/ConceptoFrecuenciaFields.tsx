
"use client";

import type React from 'react';
import { useFormContext } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Repeat, Trash2 } from 'lucide-react'; 
import type { ConceptoGastoFormValues } from '@/app/(authenticated)/facturacion-individual/page';

const ConceptoFrecuenciaFields: React.FC = () => {
  const { control } = useFormContext<ConceptoGastoFormValues>();

  return (
    <div className="space-y-6 p-4 border rounded-2xl shadow-sm bg-card">
      <FormField
        control={control}
        name="frecuencia"
        render={({ field }) => (
          <FormItem className="space-y-3">
            <FormLabel className="flex items-center gap-2 text-base font-semibold"><Repeat className="h-5 w-5 text-primary" />Frecuencia del Concepto</FormLabel>
            <FormControl>
              <RadioGroup
                onValueChange={field.onChange}
                defaultValue={field.value}
                className="flex flex-col space-y-1"
              >
                <FormItem className="flex items-center space-x-2 space-y-0">
                  <FormControl><RadioGroupItem value="eliminar_al_facturar" id="freq-eliminar" /></FormControl>
                  <FormLabel htmlFor="freq-eliminar" className="font-normal flex items-center gap-1"><Trash2 className="h-4 w-4 text-destructive"/>Se elimina después de facturar (única vez este ciclo)</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-2 space-y-0">
                  <FormControl><RadioGroupItem value="renovar_mensual" id="freq-renovar" /></FormControl>
                  <FormLabel htmlFor="freq-renovar" className="font-normal flex items-center gap-1"><Repeat className="h-4 w-4 text-green-600"/>Se renueva automáticamente cada mes</FormLabel>
                </FormItem>
              </RadioGroup>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
};

export default ConceptoFrecuenciaFields;
