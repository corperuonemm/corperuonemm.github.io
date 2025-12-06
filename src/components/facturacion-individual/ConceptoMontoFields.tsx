"use client";

import React, { useEffect, useMemo } from 'react';
import { useFormContext } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Coins, Users, DivideCircle, Tag } from "lucide-react";
import type { ConceptoGastoFormValues } from '@/app/(authenticated)/facturacion-individual/page';
import { cn } from '@/lib/utils';

const ConceptoMontoFields: React.FC = () => {
  const { control, watch, setValue, getValues } = useFormContext<ConceptoGastoFormValues>();

  const tipoConcepto = watch("tipoConcepto");
  const tipoCalculoMonto = watch("tipoCalculoMonto");
  const montoGasto = watch("montoGasto");
  const numeroDepartamentosParaDivision = watch("numeroDepartamentosParaDivision");
  const suministrosParaConcepto = watch("suministrosParaConcepto");
  const suministroAguaMontoFijo = watch("suministroAguaMontoFijo");
  const suministroAguaTieneMontoFijo = watch("suministroAguaTieneMontoFijo");

  const isSuministroConLecturasDetalladas =
    tipoConcepto === 'suministro_agua' &&
    Array.isArray(suministrosParaConcepto) &&
    suministrosParaConcepto.length > 0;

  // Recalculate montoGasto whenever detailed amounts or the fixed amount changes
  useEffect(() => {
    if (isSuministroConLecturasDetalladas) {
      let totalMontoDesdeSuministros = 0;
      (suministrosParaConcepto || []).forEach(suministro => {
        const sumOfLecturas = (suministro.lecturasDetalladasParaEsteConcepto || []).reduce((subSum, lectura) => subSum + (Number(lectura.monto) || 0), 0);
        totalMontoDesdeSuministros += sumOfLecturas;
      });

      const montoFijo = suministroAguaTieneMontoFijo === 'si' ? (Number(suministroAguaMontoFijo) || 0) : 0;
      const finalMonto = totalMontoDesdeSuministros + montoFijo;
      
      // Update montoGasto only if it's different to avoid re-renders
      if (getValues('montoGasto') !== finalMonto) {
        setValue('montoGasto', parseFloat(finalMonto.toFixed(2)), { shouldValidate: true, shouldDirty: true });
      }
    }
  }, [suministrosParaConcepto, suministroAguaMontoFijo, suministroAguaTieneMontoFijo, isSuministroConLecturasDetalladas, setValue, getValues]);


  React.useEffect(() => {
    if (tipoCalculoMonto === 'porcentaje' && !isSuministroConLecturasDetalladas) {
      setValue('numeroDepartamentosParaDivision', undefined, { shouldValidate: true });
    }
  }, [tipoCalculoMonto, setValue, isSuministroConLecturasDetalladas]);

  let montoPorDepartamentoDisplay: string = "0.00";
  let montoGastoPlaceholder = "Ej: 500.00";

  if (tipoCalculoMonto === 'division') {
    if (typeof montoGasto === 'number' && !isNaN(montoGasto) && montoGasto >= 0) {
      if (typeof numeroDepartamentosParaDivision === 'number' && !isNaN(numeroDepartamentosParaDivision) && numeroDepartamentosParaDivision > 0) {
        const divisionResult = montoGasto / numeroDepartamentosParaDivision;
        montoPorDepartamentoDisplay = (Math.round(divisionResult * 100) / 100).toFixed(2);
      } else {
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
                Aplicar Monto Total Como:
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
                  <FormLabel htmlFor="calc-porcentaje" className="font-normal text-sm">Distribución por % Participación</FormLabel>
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
              <Coins className="h-4 w-4 text-primary" />
              Monto Total Gasto (S/.)
            </FormLabel>
            <FormControl>
              <Input
                type="text" 
                placeholder={isSuministroConLecturasDetalladas ? "Calculado de suministros detallados" : montoGastoPlaceholder}
                {...field}
                value={field.value ?? ""}
                onChange={(e) => {
                  const value = e.target.value;
                  if (value === '') {
                    field.onChange(undefined);
                    return;
                  }
                  const normalizedValue = value.replace(/,/g, '.');
                  const parsedValue = parseFloat(normalizedValue);
                  // Only update if it's a valid number or the start of one (e.g. "123.")
                  // Allow the raw string value if it ends with a dot but is otherwise numeric
                  if (!isNaN(parsedValue) || /^\d+\.$/.test(normalizedValue)) {
                    field.onChange(normalizedValue); // Pass the string to be re-evaluated
                  } else if (/^\d*\.?\d*$/.test(normalizedValue)) {
                     // Still allow partial inputs
                     field.onChange(normalizedValue);
                  }
                }}
                onBlur={(e) => {
                    const value = e.target.value;
                    const parsed = parseFloat(value);
                    if (!isNaN(parsed)) {
                        field.onChange(parsed);
                    } else {
                        field.onChange(undefined);
                    }
                }}
                className={cn("text-sm h-9", isSuministroConLecturasDetalladas && "bg-muted/70 text-muted-foreground")}
                readOnly={isSuministroConLecturasDetalladas}
              />
            </FormControl>
            {isSuministroConLecturasDetalladas && (
              <p className="text-xs text-muted-foreground">
                Este monto se calcula sumando los montos de las lecturas detalladas y el monto fijo adicional (si existe).
              </p>
            )}
            <FormMessage />
          </FormItem>
        )}
      />

      {tipoCalculoMonto === 'porcentaje' && (
        <p className="text-xs text-muted-foreground pt-0.5">
          Este monto total se cobrará a los propietarios según su % de participación definido en el condominio.
        </p>
      )}

      {tipoCalculoMonto === 'division' && (
        <>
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
                    value={field.value ?? ""}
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
              value={montoPorDepartamentoDisplay}
              readOnly
              className="text-sm h-9 font-bold bg-muted text-foreground"
            />
            <p className="text-xs text-muted-foreground pt-0.5">
              Calculado. Si N° Deptos. es 0 o vacío, el monto total aplica por unidad (si el alcance es una unidad).
            </p>
          </div>
        </>
      )}
    </div>
  );
};

export default ConceptoMontoFields;
