
"use client";

import type React from 'react';
import { useFormContext } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormDescription, FormMessage } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Percent, Users, Square } from "lucide-react";
import type { CreateCondominioFormValues } from '@/app/(authenticated)/condominio/crear/page';

interface AdditionalOptionsFormSectionProps {}

const AdditionalOptionsFormSection: React.FC<AdditionalOptionsFormSectionProps> = () => {
  const { control, setValue, watch } = useFormContext<CreateCondominioFormValues>();
  const porcentajeIsActive = watch("porcentaje");

  return (
    <div className="space-y-6 border-t border-border pt-6 mt-6">
      <h3 className="text-lg font-medium text-foreground">Opciones Adicionales</h3>
      <FormField
        control={control}
        name="porcentaje"
        render={({ field }) => (
          <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4 shadow-sm hover:bg-muted/30 transition-colors">
            <div className="space-y-0.5">
              <FormLabel className="text-base flex items-center gap-2">
                <Percent className="h-5 w-5 text-primary" />
                Cálculo por Porcentaje
              </FormLabel>
              <FormDescription className="text-xs">
                Activar si los gastos comunes se calculan basados en porcentajes de participación de cada unidad.
              </FormDescription>
            </div>
            <FormControl>
              <Switch
                checked={field.value}
                onCheckedChange={(checked) => {
                  field.onChange(checked);
                  if (checked) {
                    setValue("mancomunado", false);
                  } else {
                    // Clear metraje if porcentaje is deactivated
                    setValue("metrajeCondominio", "", { shouldValidate: true }); 
                  }
                }}
                aria-label="Cálculo por porcentaje"
              />
            </FormControl>
          </FormItem>
        )}
      />

      {porcentajeIsActive && (
        <FormField
          control={control}
          name="metrajeCondominio"
          render={({ field }) => (
            <FormItem className="rounded-lg border p-4 shadow-sm hover:bg-muted/30 transition-colors">
              <FormLabel className="text-base flex items-center gap-2">
                <Square className="h-5 w-5 text-primary" />
                Metraje Total del Condominio (m²)
              </FormLabel>
              <FormControl>
                <Input
                  type="number"
                  placeholder="Ej: 1500.75"
                  {...field}
                  value={field.value || ""} // Ensure input value is not undefined/null for controlled component
                  onChange={e => field.onChange(e.target.value)} 
                  className="mt-1"
                />
              </FormControl>
              <FormDescription className="text-xs">
                Ingresa el área total construida o vendible del condominio (en metros cuadrados).
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
      )}

      <FormField
        control={control}
        name="mancomunado"
        render={({ field }) => (
          <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4 shadow-sm hover:bg-muted/30 transition-colors">
            <div className="space-y-0.5">
              <FormLabel className="text-base flex items-center gap-2">
                <Users className="h-5 w-5 text-primary" />
                Sistema Mancomunado
              </FormLabel>
              <FormDescription className="text-xs">
                Activar si el condominio opera bajo un sistema de servicios o gastos mancomunados.
              </FormDescription>
            </div>
            <FormControl>
              <Switch
                checked={field.value}
                onCheckedChange={(checked) => {
                  field.onChange(checked);
                  if (checked) {
                    setValue("porcentaje", false);
                    setValue("metrajeCondominio", "", { shouldValidate: true }); // Clear metraje if mancomunado activated
                  }
                }}
                aria-label="Sistema mancomunado"
              />
            </FormControl>
          </FormItem>
        )}
      />
    </div>
  );
};

export default AdditionalOptionsFormSection;
