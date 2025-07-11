
"use client";

import type React from 'react';
import { useFormContext } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormDescription, FormMessage } from "@/components/ui/form";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Repeat, Trash2, CalendarClock, Loader2, Divide } from 'lucide-react'; 
import type { ConceptoGastoFormValues } from '@/app/(authenticated)/facturacion-individual/page';
import { cn } from '@/lib/utils';
import { Input } from '../ui/input';

interface ConceptoFrecuenciaFieldsProps {
  proximaFechaEmisionEstimada: string | null;
  isLoadingBillingDayConfig: boolean;
}

const mesesFraccionamientoOptions = Array.from({ length: 24 }, (_, i) => ({
  value: (i + 1).toString(),
  label: `${i + 1} mes${i + 1 > 1 ? 'es' : ''}`,
}));

const ConceptoFrecuenciaFields: React.FC<ConceptoFrecuenciaFieldsProps> = ({ proximaFechaEmisionEstimada, isLoadingBillingDayConfig }) => {
  const { control, watch } = useFormContext<ConceptoGastoFormValues>();
  const watchedFrecuencia = watch("frecuencia");
  const watchedMontoGasto = watch("montoGasto");
  const watchedNumeroMeses = watch("numeroMesesFraccionamiento");
  const watchedTipoCalculo = watch("tipoCalculoMonto");
  const watchedNumDeptos = watch("numeroDepartamentosParaDivision");

  const montoCuotaMensual = (typeof watchedMontoGasto === 'number' && typeof watchedNumeroMeses === 'number' && watchedNumeroMeses > 0)
    ? (watchedMontoGasto / watchedNumeroMeses).toFixed(2)
    : "0.00";
    
  const montoCuotaMensualPorDepto = (
    watchedTipoCalculo === 'division' &&
    parseFloat(montoCuotaMensual) > 0 &&
    typeof watchedNumDeptos === 'number' &&
    watchedNumDeptos > 0
  ) ? (parseFloat(montoCuotaMensual) / watchedNumDeptos).toFixed(2) : null;

  const renderFechaEstimada = (accionTexto: string) => {
    return (
      <div className="mt-1 p-1.5 bg-muted/50 rounded-lg border border-border text-xs"> 
        <div className="flex items-center gap-1 text-muted-foreground">
          <CalendarClock className="h-3.5 w-3.5 text-primary flex-shrink-0" />
          {isLoadingBillingDayConfig ? (
            <span className="italic flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> Calculando fecha...</span>
          ) : proximaFechaEmisionEstimada ? (
            <span>Se {accionTexto} el: <strong className="text-foreground">{proximaFechaEmisionEstimada}</strong>.</span>
          ) : (
            <span className="italic">Fecha de {accionTexto.split(' ')[0]} no disponible (configurar emisión).</span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-1.5 p-3 border rounded-2xl shadow-sm bg-card">
      <FormField
        control={control}
        name="frecuencia"
        render={({ field }) => (
          <FormItem className="space-y-1"> 
            <FormLabel className="flex items-center gap-2 text-base font-semibold"><Repeat className="h-5 w-5 text-primary" />Frecuencia del Concepto</FormLabel>
            <FormControl>
              <RadioGroup
                onValueChange={(value) => field.onChange(value as ConceptoGastoFormValues['frecuencia'])}
                value={field.value}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2"
              >
                <FormItem className="flex items-center space-x-1.5 space-y-0 p-2 border rounded-md has-[:checked]:bg-primary/10 has-[:checked]:border-primary transition-colors">
                  <FormControl><RadioGroupItem value="eliminar_al_facturar" id="freq-eliminar" /></FormControl>
                  <FormLabel htmlFor="freq-eliminar" className="font-normal text-sm flex items-center gap-1 cursor-pointer"><Trash2 className="h-3.5 w-3.5 text-destructive"/>Eliminar al Facturar</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-1.5 space-y-0 p-2 border rounded-md has-[:checked]:bg-primary/10 has-[:checked]:border-primary transition-colors">
                  <FormControl><RadioGroupItem value="renovar_mensual" id="freq-renovar" /></FormControl>
                  <FormLabel htmlFor="freq-renovar" className="font-normal text-sm flex items-center gap-1 cursor-pointer"><Repeat className="h-3.5 w-3.5 text-green-600"/>Renovar Mensual</FormLabel>
                </FormItem>
                 <FormItem className="flex items-center space-x-1.5 space-y-0 p-2 border rounded-md has-[:checked]:bg-primary/10 has-[:checked]:border-primary transition-colors">
                  <FormControl><RadioGroupItem value="fraccionado" id="freq-fraccionado" /></FormControl>
                  <FormLabel htmlFor="freq-fraccionado" className="font-normal text-sm flex items-center gap-1 cursor-pointer"><Divide className="h-3.5 w-3.5 text-blue-600"/>Fraccionado</FormLabel>
                </FormItem>
              </RadioGroup>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      {watchedFrecuencia === 'eliminar_al_facturar' && renderFechaEstimada("procesará y eliminará")}
      {watchedFrecuencia === 'renovar_mensual' && renderFechaEstimada("renovará")}
      {watchedFrecuencia === 'fraccionado' && (
        <div className="pt-2 space-y-3">
          <FormField
            control={control}
            name="numeroMesesFraccionamiento"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-sm">Número de Meses</FormLabel>
                 <Select onValueChange={(value) => field.onChange(parseInt(value, 10))} value={field.value?.toString()}>
                  <FormControl>
                    <SelectTrigger className="h-9 text-sm">
                      <SelectValue placeholder="Seleccionar meses..." />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {mesesFraccionamientoOptions.map(opt => (
                      <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          {typeof watchedMontoGasto === 'number' && typeof watchedNumeroMeses === 'number' && watchedNumeroMeses > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <FormLabel>Cuota Mensual Total</FormLabel>
                <Input value={`S/. ${montoCuotaMensual}`} readOnly className="h-8 font-semibold bg-muted"/>
              </div>
              {montoCuotaMensualPorDepto !== null && (
                <div className="space-y-1">
                  <FormLabel>Cuota Mensual por Depto.</FormLabel>
                  <Input value={`S/. ${montoCuotaMensualPorDepto}`} readOnly className="h-8 font-semibold bg-muted"/>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ConceptoFrecuenciaFields;
