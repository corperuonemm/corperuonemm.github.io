
"use client";

import React, { useEffect, useMemo } from 'react';
import { useFormContext } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage, FormDescription } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Coins, Users, DivideCircle, Tag, AlertTriangle, Building, Layers, Building2, Calculator, Loader2, RefreshCw } from "lucide-react";
import type { ConceptoGastoFormValues } from '@/app/(authenticated)/facturacion-individual/page';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

interface ConceptoMontoFieldsProps {
  isCalculatingSuma?: boolean;
  onCalculateSuma?: () => void;
}

const ConceptoMontoFields: React.FC<ConceptoMontoFieldsProps> = ({ isCalculatingSuma, onCalculateSuma }) => {
  const { control, watch, setValue, getValues } = useFormContext<ConceptoGastoFormValues>();

  const tipoConcepto = watch("tipoConcepto");
  const tipoCalculoMonto = watch("tipoCalculoMonto");
  const nivelParticipacion = watch("nivelParticipacion");
  const montoGasto = watch("montoGasto");
  const numeroDepartamentosParaDivision = watch("numeroDepartamentosParaDivision");
  const suministrosParaConcepto = watch("suministrosParaConcepto");
  const suministroAguaMontoFijo = watch("suministroAguaMontoFijo");
  const suministroAguaTieneMontoFijo = watch("suministroAguaTieneMontoFijo");
  const sumaParticipacionesScope = watch("sumaParticipacionesScope");

  const isSuministroConLecturasDetalladas =
    tipoConcepto === 'suministro_agua' &&
    Array.isArray(suministrosParaConcepto) &&
    suministrosParaConcepto.length > 0;

  useEffect(() => {
    if (isSuministroConLecturasDetalladas) {
      let totalMontoDesdeSuministros = 0;
      (suministrosParaConcepto || []).forEach(suministro => {
        const sumOfLecturas = (suministro.lecturasDetalladasParaEsteConcepto || []).reduce((subSum, lectura) => subSum + (Number(lectura.monto) || 0), 0);
        totalMontoDesdeSuministros += sumOfLecturas;
      });

      const montoFijo = suministroAguaTieneMontoFijo === 'si' ? (Number(suministroAguaMontoFijo) || 0) : 0;
      const finalMonto = totalMontoDesdeSuministros + montoFijo;
      
      if (getValues('montoGasto') !== finalMonto) {
        setValue('montoGasto', parseFloat(finalMonto.toFixed(2)), { shouldValidate: true, shouldDirty: true });
      }
    }
  }, [suministrosParaConcepto, suministroAguaMontoFijo, suministroAguaTieneMontoFijo, isSuministroConLecturasDetalladas, setValue, getValues]);


  React.useEffect(() => {
    if (tipoCalculoMonto === 'porcentaje' || tipoCalculoMonto === 'porcentaje_proporcional') {
      setValue('numeroDepartamentosParaDivision', undefined, { shouldValidate: true });
    } else {
      setValue('nivelParticipacion', undefined, { shouldValidate: true });
      setValue('sumaParticipacionesScope', null, { shouldValidate: true });
    }
  }, [tipoCalculoMonto, setValue]);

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
                  <FormLabel htmlFor="calc-porcentaje" className="font-normal text-sm">Porcentaje (Individual)</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-1.5 space-y-0">
                  <FormControl><RadioGroupItem value="porcentaje_proporcional" id="calc-porcentaje-prop" /></FormControl>
                  <FormLabel htmlFor="calc-porcentaje-prop" className="font-normal text-sm">% Participación Proporcional</FormLabel>
                </FormItem>
              </RadioGroup>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {(tipoCalculoMonto === 'porcentaje' || tipoCalculoMonto === 'porcentaje_proporcional') && (
        <div className="space-y-3 pb-3 pt-1 border-b mb-3 animate-in fade-in slide-in-from-top-1">
          <FormField
            control={control}
            name="nivelParticipacion"
            render={({ field }) => (
              <FormItem className="space-y-2">
                <FormLabel className="text-xs font-bold text-muted-foreground uppercase">Seleccionar Nivel de Participación:</FormLabel>
                <FormControl>
                  <RadioGroup
                    onValueChange={field.onChange}
                    value={field.value}
                    className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                  >
                    <FormItem className="flex items-center space-x-2 space-y-0 p-2 border rounded-md has-[:checked]:bg-primary/10 transition-colors">
                      <FormControl><RadioGroupItem value="condominio" /></FormControl>
                      <FormLabel className="font-normal text-xs flex items-center gap-1"><Building className="h-3 w-3" /> Condominio</FormLabel>
                    </FormItem>
                    <FormItem className="flex items-center space-x-2 space-y-0 p-2 border rounded-md has-[:checked]:bg-primary/10 transition-colors">
                      <FormControl><RadioGroupItem value="etapa" /></FormControl>
                      <FormLabel className="font-normal text-xs flex items-center gap-1"><Layers className="h-3 w-3" /> Etapa</FormLabel>
                    </FormItem>
                    <FormItem className="flex items-center space-x-2 space-y-0 p-2 border rounded-md has-[:checked]:bg-primary/10 transition-colors">
                      <FormControl><RadioGroupItem value="torre" /></FormControl>
                      <FormLabel className="font-normal text-xs flex items-center gap-1"><Building2 className="h-3 w-3" /> Torre</FormLabel>
                    </FormItem>
                  </RadioGroup>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {tipoCalculoMonto === 'porcentaje_proporcional' && (
            <div className="pt-2">
                <Label className="text-xs font-semibold flex items-center gap-1.5 mb-1.5">
                    <Calculator className="h-3.5 w-3.5 text-primary" />
                    Suma de Participaciones en el Alcance Seleccionado:
                </Label>
                <div className="flex items-center gap-2">
                    <div className="relative flex-grow">
                        <Input
                            type="text"
                            value={isCalculatingSuma ? "Calculando..." : (sumaParticipacionesScope ? `${sumaParticipacionesScope.toFixed(4)}%` : "-")}
                            readOnly
                            className={cn("h-8 text-sm font-bold bg-muted/50", isCalculatingSuma && "animate-pulse")}
                        />
                        {isCalculatingSuma && (
                            <div className="absolute right-2 top-1/2 -translate-y-1/2">
                                <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
                            </div>
                        )}
                    </div>
                    <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-8 w-8"
                        onClick={onCalculateSuma}
                        disabled={isCalculatingSuma}
                        title="Recalcular suma de participaciones"
                    >
                        <RefreshCw className={cn("h-3 w-3", isCalculatingSuma && "animate-spin")} />
                    </Button>
                </div>
                <p className="text-[10px] text-muted-foreground mt-1 italic">
                    Este valor se usa como denominador para el prorrateo proporcional.
                </p>
            </div>
          )}
          <div className="p-2 border border-amber-500/50 bg-amber-50 dark:bg-amber-900/20 rounded-md flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
            <p className="text-[10px] text-amber-800 dark:text-amber-300 leading-tight">
              <strong>ADVERTENCIA:</strong> Los cálculos se realizarán respecto a los porcentajes registrados en los campos de los departamentos. Si no se ingresó el porcentaje correspondiente al nivel marcado, el cálculo fallará o resultará en S/. 0.00.
            </p>
          </div>
        </div>
      )}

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
                  if (!isNaN(parsedValue) || /^\d+\.$/.test(normalizedValue)) {
                    field.onChange(normalizedValue); 
                  } else if (/^\d*\.?\d*$/.test(normalizedValue)) {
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
            <FormMessage />
          </FormItem>
        )}
      />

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
            </Label>
            <Input
              type="text"
              value={montoPorDepartamentoDisplay}
              readOnly
              className="text-sm h-9 font-bold bg-muted text-foreground"
            />
            <p className="text-[10px] text-muted-foreground pt-0.5 italic">
              Si N° Deptos. es 0 o vacío, el monto total aplica directamente a cada unidad facturada.
            </p>
          </div>
        </>
      )}
    </div>
  );
};

export default ConceptoMontoFields;
