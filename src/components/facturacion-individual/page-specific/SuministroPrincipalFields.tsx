"use client";

import React, { useState, useEffect } from 'react';
import { useFormContext } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Hash, TrendingUp, AlertTriangle, Loader2, CalendarDays, Edit3, Coins, ShieldAlert } from "lucide-react";
import type { SuministroAguaFormValues } from '@/app/(authenticated)/facturacion-individual/page';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription as AlertDialogPrimDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
  isEditingExistingSuministro: boolean;
  initialAnteriorShouldBeLocked: boolean;
}

const SuministroPrincipalFields: React.FC<SuministroPrincipalFieldsProps> = ({
  consumoCalculadoSuministro,
  precioM3CalculadoSuministro,
  onNumeroSuministroBlur,
  suministroPrincipalExistsError,
  isLoadingSuministroCheck,
  isSuministroPrincipalCerrado,
  isEditingExistingSuministro,
  initialAnteriorShouldBeLocked,
}) => {
  const { control, getValues, watch } = useFormContext<SuministroAguaFormValues>();
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [isConfirmEditAnteriorOpen, setIsConfirmEditAnteriorOpen] = useState(false);

  // Local state to control editability of anterior fields, independent of form submission state.
  // It's initialized based on whether we are editing an existing record and if that record had anterior data.
  const [isEditingAnteriorLocal, setIsEditingAnteriorLocal] = useState(!initialAnteriorShouldBeLocked);

  const watchedLecturaAnterior = watch("lecturaAnterior");
  const watchedLecturaActual = watch("lecturaActual");

  useEffect(() => {
    // When switching between new and existing suministros, or when initial lock status changes.
    if (isEditingExistingSuministro) {
      setIsEditingAnteriorLocal(!initialAnteriorShouldBeLocked);
    } else {
      setIsEditingAnteriorLocal(true); // Always editable for new suministros
    }
  }, [isEditingExistingSuministro, initialAnteriorShouldBeLocked]);


  const handleEditAnteriorClick = () => {
    // If an anterior reading already exists (meaning we are likely editing a saved value)
    // and the fields are currently locked by the UI, then prompt for confirmation.
    if (watchedLecturaAnterior !== undefined && watchedLecturaAnterior !== null && !isEditingAnteriorLocal) {
      setIsConfirmEditAnteriorOpen(true);
    } else {
      // If no anterior reading exists yet, or if it's a new form, just enable editing.
      setIsEditingAnteriorLocal(true);
    }
  };

  const confirmAndEnableAnteriorEdit = () => {
    setIsEditingAnteriorLocal(true);
    setIsConfirmEditAnteriorOpen(false);
  };

  // Button to enable editing of anterior fields should only show if:
  // 1. We are editing an existing Suministro.
  // 2. The anterior fields are currently NOT locally editable (UI lock).
  // 3. The Suministro is NOT "cerrado" (no actual reading in DB).
  // 4. An anterior value actually exists from the DB.
  // 5. No "actual" reading has been entered in the current form session.
  const showEditAnteriorButton =
    isEditingExistingSuministro &&
    !isEditingAnteriorLocal &&
    !isSuministroPrincipalCerrado &&
    (watchedLecturaAnterior !== undefined && watchedLecturaAnterior !== null) &&
    (watchedLecturaActual === null || watchedLecturaActual === undefined);

  // Anterior fields are disabled if:
  // 1. The Suministro is "cerrado" in the DB.
  // 2. OR, if we are editing an existing record AND the local UI state says anterior fields are locked.
  // 3. OR, if an "actual" reading has been entered in the current form session.
  const disableAnteriorFields =
    isSuministroPrincipalCerrado ||
    (isEditingExistingSuministro && !isEditingAnteriorLocal) ||
    (watchedLecturaActual !== null && watchedLecturaActual !== undefined);

  const disableActualAndMontoFields = isSuministroPrincipalCerrado;

  return (
    <>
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
                <p className={cn("text-xs mt-1 flex items-center gap-1", isSuministroPrincipalCerrado ? "text-orange-600" : "text-blue-600")}>
                  <AlertTriangle className="h-3 w-3" /> {suministroPrincipalExistsError}
                </p>
              )}
              <FormMessage />
            </FormItem>
          )}
        />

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
                      value={field.value === undefined || field.value === null ? "" : field.value}
                      onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                      disabled={disableAnteriorFields}
                    />
                  </FormControl>
                  {showEditAnteriorButton && (
                    <Button type="button" variant="outline" size="icon" className="h-9 w-9 flex-shrink-0" onClick={handleEditAnteriorClick} title="Editar Lectura Anterior y Fecha">
                      <Edit3 className="h-4 w-4" />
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
                        disabled={disableAnteriorFields}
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
                      onSelect={(date) => { field.onChange(date); setIsDatePickerOpen(false); }}
                      disabled={(date) => date > new Date() || date < new Date("2000-01-01") || disableAnteriorFields}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 items-start">
          <FormField
            control={control}
            name="lecturaActual"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Lect. Actual Medidor General (m³)</FormLabel>
                <FormControl>
                  <Input type="number" step="0.001" placeholder="Ej: 15120.500" {...field}
                    value={field.value === undefined || field.value === null ? "" : field.value}
                    onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                    disabled={disableActualAndMontoFields}
                  />
                </FormControl>
                {disableActualAndMontoFields && <p className="text-xs text-orange-600 mt-1">Lectura actual ya registrada y cerrada para este mes.</p>}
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
                      value={field.value === undefined || field.value === null ? "" : field.value}
                      onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                      disabled={disableActualAndMontoFields}
                      className="pl-10"
                    />
                  </FormControl>
                </div>
                {disableActualAndMontoFields && <p className="text-xs text-orange-600 mt-1">Monto ya registrado y cerrado para este mes.</p>}
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 pt-2">
          <div>
            <Label className="text-sm flex items-center gap-1"><Hash className="h-4 w-4 text-muted-foreground" />Consumo Total (m³)</Label>
            <Input type="text" value={`${consumoCalculadoSuministro.toFixed(3)} m³`} readOnly className="bg-muted font-medium" />
          </div>
          <div>
            <Label className="text-sm flex items-center gap-1"><TrendingUp className="h-4 w-4 text-muted-foreground" />Precio Calculado por m³ (S/.)</Label>
            <Input type="text" value={`S/. ${precioM3CalculadoSuministro.toFixed(3)} / m³`} readOnly className="bg-muted font-bold text-primary" />
            {consumoCalculadoSuministro <= 0 && (Number(getValues("montoTotalRecibo")) || 0) > 0 && (
              <p className="text-xs text-destructive mt-1">El consumo debe ser &gt; 0 para calcular precio.</p>
            )}
          </div>
        </div>
      </div>

      <AlertDialog open={isConfirmEditAnteriorOpen} onOpenChange={setIsConfirmEditAnteriorOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-amber-500" />
              Confirmar Edición de Lectura Anterior
            </AlertDialogTitle>
            <AlertDialogPrimDescription>
              Ya existe una lectura anterior registrada para este suministro (<strong>{watchedLecturaAnterior?.toFixed(3) ?? 'N/A'} m³</strong>
              {getValues("fechaLecturaMedidorGeneralAnterior") ? ` el ${format(getValues("fechaLecturaMedidorGeneralAnterior") as Date, "PPP", {locale: es})}` : ''}).
              ¿Estás seguro de que deseas editar estos datos? Esto podría afectar cálculos previos si ya se generaron recibos con esta lectura.
            </AlertDialogPrimDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setIsConfirmEditAnteriorOpen(false)}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmAndEnableAnteriorEdit}>
              Sí, Editar Lectura Anterior
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default SuministroPrincipalFields;
