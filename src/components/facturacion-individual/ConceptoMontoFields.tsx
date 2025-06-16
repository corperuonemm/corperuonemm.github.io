
"use client";

import React from 'react'; // Added React import
import { useFormContext } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Coins, Users, DivideCircle, Percent, Tag } from "lucide-react";
import type { ConceptoGastoFormValues } from '@/app/(authenticated)/facturacion-individual/page';

const ConceptoMontoFields: React.FC = () => {
  const { control, watch, setValue } = useFormContext<ConceptoGastoFormValues>();
  
  const tipoCalculoMonto = watch("tipoCalculoMonto");
  const montoGasto = watch("montoGasto"); // This now holds either amount or percentage
  const numeroDepartamentos = watch("numeroDepartamentosParaDivision");

  // Effect to clear numeroDepartamentosParaDivision if tipoCalculoMonto changes to 'porcentaje'
  React.useEffect(() => {
    if (tipoCalculoMonto === 'porcentaje') {
      setValue('numeroDepartamentosParaDivision', undefined, { shouldValidate: true });
    }
  }, [tipoCalculoMonto, setValue]);

  let montoPorDepartamentoDisplay: string = "N/A";
  let montoGastoLabel = "Monto Total Gasto (S/.)";
  let montoGastoPlaceholder = "Ej: 500.00";
  let montoGastoIcon = <Coins className="h-4 w-4 text-primary" />;

  if (tipoCalculoMonto === 'porcentaje') {
    montoGastoLabel = "Porcentaje del Concepto (%)";
    montoGastoPlaceholder = "Ej: 15 (para 15%)";
    montoGastoIcon = <Percent className="h-4 w-4 text-primary" />;
    if (typeof montoGasto === 'number' && montoGasto >= 0) {
      montoPorDepartamentoDisplay = `${montoGasto}% del [Concepto Base no definido]`;
    } else {
      montoPorDepartamentoDisplay = "0% del [Concepto Base no definido]";
    }
  } else { // tipoCalculoMonto === 'division' or undefined (default)
    if (typeof montoGasto === 'number' && montoGasto >= 0) {
      if (typeof numeroDepartamentos === 'number' && numeroDepartamentos > 0) {
        montoPorDepartamentoDisplay = (montoGasto / numeroDepartamentos).toFixed(2);
      } else { // If 0 depts or undefined, it applies as the full amount
        montoPorDepartamentoDisplay = montoGasto.toFixed(2);
      }
    } else {
      montoPorDepartamentoDisplay = "0.00";
    }
  }


  return (
    <div className="space-y-2 p-3 border rounded-2xl shadow-sm bg-card">
      <h3 className="text-base font-semibold text-primary mb-1.5">Detalles del Monto del Gasto</h3>
      
      <FormField
        control={control}
        name="tipoCalculoMonto"
        render={({ field }) => (
          <FormItem className="space-y-1.5 pb-2">
            <FormLabel className="flex items-center gap-2 text-sm font-semibold">
                <Tag className="h-4 w-4 text-primary" />
                Tipo de Cálculo para el Monto
            </FormLabel>
            <FormControl>
              <RadioGroup
                onValueChange={field.onChange}
                value={field.value}
                className="flex flex-col space-y-0.5 sm:flex-row sm:space-y-0 sm:space-x-3"
              >
                <FormItem className="flex items-center space-x-1.5 space-y-0">
                  <FormControl><RadioGroupItem value="division" id="calc-division" /></FormControl>
                  <FormLabel htmlFor="calc-division" className="font-normal text-sm">División por N° Deptos.</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-1.5 space-y-0">
                  <FormControl><RadioGroupItem value="porcentaje" id="calc-porcentaje" /></FormControl>
                  <FormLabel htmlFor="calc-porcentaje" className="font-normal text-sm">Porcentaje del Gasto</FormLabel>
                </FormItem>
              </RadioGroup>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="montoGasto"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="flex items-center gap-2 text-sm font-semibold">
              {montoGastoIcon}
              {montoGastoLabel}
            </FormLabel>
            <FormControl>
              <Input
                type="number"
                step={tipoCalculoMonto === 'porcentaje' ? "0.01" : "0.01"}
                placeholder={montoGastoPlaceholder}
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
                disabled={tipoCalculoMonto === 'porcentaje'}
              />
            </FormControl>
             <FormMessage />
             {tipoCalculoMonto === 'porcentaje' && (
                <p className="text-xs text-muted-foreground pt-0.5">
                    Este campo se ignora cuando se selecciona "Porcentaje del Gasto".
                </p>
            )}
          </FormItem>
        )}
      />
      <div className="space-y-0.5">
        <FormLabel className="flex items-center gap-2 text-sm font-semibold">
          <DivideCircle className="h-4 w-4 text-primary" />
          {tipoCalculoMonto === 'porcentaje' ? 'Visualización del Porcentaje' : 'S/. por Depto. (Calculado)'}
        </FormLabel>
        <Input
          type="text"
          value={montoPorDepartamentoDisplay}
          readOnly
          className="text-sm h-9 font-bold bg-muted text-foreground"
        />
         <p className="text-xs text-muted-foreground pt-0.5">
            {tipoCalculoMonto === 'division' 
              ? "Calculado. Si N° Deptos. es 0/vacío, muestra monto total por unidad."
              : "El monto final por departamento dependerá de la base a la que se aplique este porcentaje."
            }
          </p>
      </div>
    </div>
  );
};

export default ConceptoMontoFields;
