
"use client";

import type React from 'react';
import { useFormContext } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Coins, Users, DivideCircle } from "lucide-react";
import type { ConceptoGastoFormValues } from '@/app/(authenticated)/facturacion-individual/page';

const ConceptoMontoFields: React.FC = () => {
  const { control, watch } = useFormContext<ConceptoGastoFormValues>();
  const montoGasto = watch("montoGasto");
  const numeroDepartamentos = watch("numeroDepartamentosParaDivision");

  let montoPorDepartamentoCalculado: string = "0.00";
  if (typeof montoGasto === 'number' && montoGasto > 0 && typeof numeroDepartamentos === 'number' && numeroDepartamentos > 0) {
    montoPorDepartamentoCalculado = (montoGasto / numeroDepartamentos).toFixed(2);
  } else if (typeof montoGasto === 'number' && montoGasto > 0 && (!numeroDepartamentos || numeroDepartamentos === 0) ) {
    montoPorDepartamentoCalculado = montoGasto.toFixed(2);
  } else if (typeof montoGasto === 'number' && montoGasto === 0) {
    montoPorDepartamentoCalculado = "0.00";
  }


  return (
    <div className="space-y-2 p-3 border rounded-2xl shadow-sm bg-card">
      <h3 className="text-base font-semibold text-primary mb-1.5">Detalles del Monto del Gasto</h3>
      <FormField
        control={control}
        name="montoGasto"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="flex items-center gap-2 text-sm font-semibold">
              <Coins className="h-4 w-4 text-primary" />
              Monto Total Gasto (S/.)
            </FormLabel>
            <FormControl>
              <Input
                type="number"
                step="0.01"
                placeholder="Ej: 500.00"
                {...field}
                value={field.value === undefined || field.value === null ? '' : field.value} 
                onChange={(e) => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                className="text-sm h-9" 
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="numeroDepartamentosParaDivision"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="flex items-center gap-2 text-sm font-semibold">
              <Users className="h-4 w-4 text-primary" />
              N° Deptos. para División
            </FormLabel>
            <FormControl>
              <Input
                type="number"
                step="1"
                placeholder="Ej: 10 (0 o vacío si no aplica)"
                {...field}
                value={field.value === undefined || field.value === null ? '' : field.value} 
                onChange={(e) => field.onChange(e.target.value === '' ? undefined : parseInt(e.target.value, 10))}
                className="text-sm h-9"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <div className="space-y-0.5">
        <FormLabel className="flex items-center gap-2 text-sm font-semibold">
          <DivideCircle className="h-4 w-4 text-primary" />
          S/. por Depto. (Calculado)
        </FormLabel>
        <Input
          type="text"
          value={montoPorDepartamentoCalculado}
          readOnly
          className="text-sm h-9 font-bold bg-muted text-foreground"
        />
         <p className="text-xs text-muted-foreground pt-0.5">
            Calculado. Si N° Deptos. es 0/vacío, muestra monto total.
          </p>
      </div>
    </div>
  );
};

export default ConceptoMontoFields;
