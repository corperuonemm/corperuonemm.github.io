
"use client";

import React, { useState } from 'react';
import { useFormContext } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Hash, TrendingUp, AlertTriangle, Loader2, CalendarDays, Edit3, Coins } from "lucide-react"; // Added Coins
import type { SuministroAguaFormValues } from '@/app/(authenticated)/facturacion-individual/page';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

interface SuministroPrincipalFieldsProps {
  consumoCalculadoSuministro: number;
  precioM3CalculadoSuministro: number;
  onNumeroSuministroBlur: (numero: string) => void;
  suministroPrincipalExistsError: string | null;
  isLoadingSuministroCheck: boolean;
  isSuministroPrincipalCerrado: boolean;
}

const SuministroPrincipalFields: React.FC<SuministroPrincipalFieldsProps> = ({
  consumoCalculadoSuministro,
  precioM3CalculadoSuministro,
  onNumeroSuministroBlur,
  suministroPrincipalExistsError,
  isLoadingSuministroCheck,
  isSuministroPrincipalCerrado,
}) => {
  const { control, getValues, formState: { defaultValues } } = useFormContext<SuministroAguaFormValues>();
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [isEditingAnteriorGeneral, setIsEditingAnteriorGeneral] = useState(() => {
    // If form is reset with new defaults (e.g. loading existing supply data),
    // and that data has an anterior reading, keep it locked initially.
    // If it's a brand new form or a supply without anterior data, allow editing.
    return !(defaultValues?.lecturaAnterior !== undefined && defaultValues.lecturaAnterior !== null);
  });

  React.useEffect(() => {
    const currentNumero = getValues("numeroSuministro");
    const hasLoadedExistingData = suministroPrincipalExistsError?.includes("Datos cargados");
    const hasAnteriorDataInForm = getValues("lecturaAnterior") !== undefined && getValues("lecturaAnterior") !== null;

    if (!currentNumero || !hasLoadedExistingData) {
      // If no supply number or not loading existing data (i.e., it's a new entry attempt)
      setIsEditingAnteriorGeneral(true);
    } else if (hasLoadedExistingData && hasAnteriorDataInForm) {
      // If existing data was loaded AND it included an anterior reading
      setIsEditingAnteriorGeneral(false);
    } else if (hasLoadedExistingData && !hasAnteriorDataInForm) {
      // If existing data was loaded but it DID NOT include an anterior reading
      setIsEditingAnteriorGeneral(true);
    }
  }, [getValues("numeroSuministro"), suministroPrincipalExistsError, defaultValues?.lecturaAnterior]);


  const hasInitialAnteriorGeneral = getValues("lecturaAnterior") !== undefined && getValues("lecturaAnterior") !== null;
  const showEditAnteriorButton = hasInitialAnteriorGeneral && !isEditingAnteriorGeneral && !isSuministroPrincipalCerrado;
  const isAnteriorGeneralDisabled = isSuministroPrincipalCerrado || (hasInitialAnteriorGeneral && !isEditingAnteriorGeneral);


  return (
    <div className="space-y-4">
      <FormField
        control={control}
        name="numeroSuministro"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Número de Suministro Principal</FormLabel>
            <FormControl>
              <Input
                placeholder="Ej: 9876543"
                {...field}
                onBlur={(e) => {
                  field.onBlur();
                  onNumeroSuministroBlur(e.target.value);
                }}
              />
            </FormControl>
            {isLoadingSuministroCheck && <p className="text-xs text-muted-foreground flex items-center mt-1"><Loader2 className="h-3 w-3 mr-1 animate-spin" /> Verificando...</p>}
            {suministroPrincipalExistsError && !isLoadingSuministroCheck && (
                <p className={cn("text-xs mt-1 flex items-center gap-1", isSuministroPrincipalCerrado ? "text-orange-600" : "text-destructive")}>
                    <AlertTriangle className="h-3 w-3" /> {suministroPrincipalExistsError}
                </p>
            )}
            <FormMessage />
          </FormItem>
        )}
      />
      
      {/* Fila para Lectura Anterior y su Fecha */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 items-end">
        <FormField
          control={control}
          name="lecturaAnterior"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Lect. Anterior Medidor General (m³)</FormLabel>
              <div className="flex items-center gap-2">
                <FormControl>
                  <Input type="number" step="0.001" placeholder="Ej: 15000.000" {...field}
                    onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                    disabled={isAnteriorGeneralDisabled}
                  />
                </FormControl>
                {showEditAnteriorButton && (
                    <Button type="button" variant="outline" size="icon" className="h-9 w-9 flex-shrink-0" onClick={() => setIsEditingAnteriorGeneral(true)} title="Editar Lectura Anterior">
                        <Edit3 className="h-4 w-4"/>
                    </Button>
                )}
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name="fechaLecturaMedidorGeneralAnterior"
          render={({ field }) => (
            <FormItem className="flex flex-col">
              <FormLabel>Fecha Lect. Anterior General</FormLabel>
              <Popover open={isDatePickerOpen} onOpenChange={setIsDatePickerOpen}>
                <PopoverTrigger asChild>
                  <FormControl>
                    <Button
                      variant={"outline"}
                      className={cn("w-full justify-start text-left font-normal h-9", !field.value && "text-muted-foreground")}
                      disabled={isAnteriorGeneralDisabled}
                    >
                      <CalendarDays className="mr-2 h-4 w-4" />
                      {field.value ? format(field.value, "PPP", { locale: es }) : <span>Seleccionar fecha</span>}
                    </Button>
                  </FormControl>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar
                    mode="single"
                    selected={field.value}
                    onSelect={(date) => {field.onChange(date); setIsDatePickerOpen(false);}}
                    disabled={(date) =>date > new Date() || date < new Date("2000-01-01") || isAnteriorGeneralDisabled}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      {/* Fila para Lectura Actual y Monto */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 items-start">
        <FormField
          control={control}
          name="lecturaActual"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Lect. Actual Medidor General (m³)</FormLabel>
              <FormControl>
                <Input type="number" step="0.001" placeholder="Ej: 15120.500" {...field}
                  onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                  disabled={isSuministroPrincipalCerrado}
                />
              </FormControl>
              {isSuministroPrincipalCerrado && <p className="text-xs text-orange-600 mt-1">Lectura actual ya registrada.</p>}
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name="montoTotalRecibo"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Monto Total del Recibo (S/.)</FormLabel>
              <div className="relative">
                <Coins className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <FormControl>
                  <Input type="number" step="0.01" placeholder="Ej: 850.75" {...field}
                    onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                    disabled={isSuministroPrincipalCerrado}
                    className="pl-10"
                  />
                </FormControl>
              </div>
              {isSuministroPrincipalCerrado && <p className="text-xs text-orange-600 mt-1">Monto ya registrado.</p>}
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      
      {/* Fila para Cálculos: Consumo y Precio m3 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 pt-2">
        <div>
          <Label className="text-sm flex items-center gap-1"><Hash className="h-4 w-4 text-muted-foreground" />Consumo Total (m³)</Label>
          <Input type="text" value={`${consumoCalculadoSuministro.toFixed(3)} m³`} readOnly className="bg-muted font-medium" />
        </div>
        <div>
          <Label className="text-sm flex items-center gap-1"><TrendingUp className="h-4 w-4 text-muted-foreground" />Precio Calculado por m³ (S/.)</Label>
          <Input type="text" value={`S/. ${precioM3CalculadoSuministro.toFixed(3)} / m³`} readOnly className="bg-muted font-bold text-primary" />
          {consumoCalculadoSuministro <= 0 && (Number(getValues("montoTotalRecibo")) || 0) > 0 && (
            <p className="text-xs text-destructive mt-1">El consumo debe ser > 0 para calcular precio.</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default SuministroPrincipalFields;
