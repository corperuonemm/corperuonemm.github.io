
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
    // If monto is set but no division (or division by zero), the per-department amount is the total.
    montoPorDepartamentoCalculado = montoGasto.toFixed(2);
  } else if (typeof montoGasto === 'number' && montoGasto === 0) {
    montoPorDepartamentoCalculado = "0.00";
  }


  return (
    <div className="space-y-4 p-3 border rounded-2xl shadow-sm bg-card">
      <h3 className="text-lg font-semibold text-primary mb-2">Detalles del Monto del Gasto</h3>
      <FormField
        control={control}
        name="montoGasto"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="flex items-center gap-2 text-base font-semibold">
              <Coins className="h-5 w-5 text-primary" />
              Monto Total del Gasto (S/.)
            </FormLabel>
            <FormControl>
              <Input
                type="number"
                step="0.01"
                placeholder="Ej: 500.00"
                {...field}
                value={field.value === undefined || field.value === null ? '' : field.value} // Handle undefined/null for input
                onChange={(e) => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                className="text-base"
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
            <FormLabel className="flex items-center gap-2 text-base font-semibold">
              <Users className="h-5 w-5 text-primary" />
              N° de Departamentos para División
            </FormLabel>
            <FormControl>
              <Input
                type="number"
                step="1"
                placeholder="Ej: 10 (0 o vacío si no aplica)"
                {...field}
                value={field.value === undefined || field.value === null ? '' : field.value} // Handle undefined/null for input
                onChange={(e) => field.onChange(e.target.value === '' ? undefined : parseInt(e.target.value, 10))}
                className="text-base"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <div className="space-y-1">
        <FormLabel className="flex items-center gap-2 text-base font-semibold">
          <DivideCircle className="h-5 w-5 text-primary" />
          Monto por Departamento (Calculado S/.)
        </FormLabel>
        <Input
          type="text"
          value={montoPorDepartamentoCalculado}
          readOnly
          className="text-base font-bold bg-muted text-foreground"
        />
         <p className="text-xs text-muted-foreground pt-1">
            Este monto es calculado. Si el N° de Departamentos es 0 o vacío, se muestra el monto total del gasto.
          </p>
      </div>
    </div>
  );
};

export default ConceptoMontoFields;
