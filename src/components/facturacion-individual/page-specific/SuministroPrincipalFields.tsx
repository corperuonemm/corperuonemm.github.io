"use client";

import React, { useState, useEffect } from 'react';
import { useFormContext } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Hash, TrendingUp, AlertTriangle, Loader2, Coins, ShieldAlert } from "lucide-react";
import type { SuministroAguaFormValues } from '@/app/(authenticated)/facturacion-individual/page';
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


interface SuministroPrincipalFieldsProps {
  consumoCalculadoSuministro: number;
  precioM3CalculadoSuministro: number;
  onNumeroSuministroBlur: (numero: string) => void;
  suministroPrincipalExistsError: string | null;
  isLoadingSuministroCheck: boolean;
  isSuministroPrincipalCerrado: boolean;
  isEditingExistingSuministro: boolean;
  initialAnteriorShouldBeLocked: boolean; // No longer used but kept for prop compatibility
}

const SuministroPrincipalFields: React.FC<SuministroPrincipalFieldsProps> = ({
  consumoCalculadoSuministro,
  precioM3CalculadoSuministro,
  onNumeroSuministroBlur,
  suministroPrincipalExistsError,
  isLoadingSuministroCheck,
  isSuministroPrincipalCerrado,
  isEditingExistingSuministro,
  initialAnteriorShouldBeLocked, // No longer used here
}) => {
  const { control, getValues, watch } = useFormContext<SuministroAguaFormValues>();
  
  const disableFields = isSuministroPrincipalCerrado;
  const lockedFieldStyle = "bg-orange-50 dark:bg-orange-900/30 border-orange-300 dark:border-orange-700/30";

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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 items-start">
          <FormField
            control={control}
            name="consumoMedidorGeneral"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Consumo Total del Condominio (m³)</FormLabel>
                <FormControl>
                  <Input type="number" step="0.001" placeholder="Ej: 1520.500" {...field}
                    value={field.value === undefined || field.value === null ? "" : field.value}
                    onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                    disabled={disableFields}
                    className={cn(
                      (isEditingExistingSuministro && disableFields && (field.value !== undefined && field.value !== null)) && lockedFieldStyle
                    )}
                  />
                </FormControl>
                {disableFields && <p className="text-xs text-orange-600 mt-1">Consumo ya registrado y cerrado para este mes.</p>}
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
                      disabled={disableFields}
                      className={cn(
                        "pl-10",
                        (isEditingExistingSuministro && disableFields && (field.value !== undefined && field.value !== null)) && lockedFieldStyle
                      )}
                    />
                  </FormControl>
                </div>
                {disableFields && <p className="text-xs text-orange-600 mt-1">Monto ya registrado y cerrado para este mes.</p>}
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="pt-2">
            <Label className="text-sm flex items-center gap-1"><TrendingUp className="h-4 w-4 text-muted-foreground" />Precio Calculado por m³ (S/.)</Label>
            <Input type="text" value={`S/. ${precioM3CalculadoSuministro.toFixed(3)} / m³`} readOnly className="bg-muted font-bold text-primary" />
            {consumoCalculadoSuministro <= 0 && (Number(getValues("montoTotalRecibo")) || 0) > 0 && (
              <p className="text-xs text-destructive mt-1">El consumo debe ser &gt; 0 para calcular precio.</p>
            )}
        </div>
      </div>
    </>
  );
};

export default SuministroPrincipalFields;
