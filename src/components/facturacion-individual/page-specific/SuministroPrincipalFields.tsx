
"use client";

import type React from 'react';
import { useFormContext } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Hash, TrendingUp, AlertTriangle, Loader2 } from "lucide-react"; // Added AlertTriangle, Loader2
import type { SuministroAguaFormValues } from '@/app/(authenticated)/facturacion-individual/page';

interface SuministroPrincipalFieldsProps {
  consumoCalculadoSuministro: number;
  precioM3CalculadoSuministro: number;
  onNumeroSuministroBlur: (numero: string) => void; // New prop
  suministroPrincipalExistsError: string | null; // New prop
  isLoadingSuministroCheck: boolean; // New prop
}

const SuministroPrincipalFields: React.FC<SuministroPrincipalFieldsProps> = ({
  consumoCalculadoSuministro,
  precioM3CalculadoSuministro,
  onNumeroSuministroBlur, // Destructure
  suministroPrincipalExistsError, // Destructure
  isLoadingSuministroCheck, // Destructure
}) => {
  const { control, getValues } = useFormContext<SuministroAguaFormValues>();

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
                  field.onBlur(); // Call original onBlur
                  onNumeroSuministroBlur(e.target.value); // Call our custom handler
                }}
              />
            </FormControl>
            {isLoadingSuministroCheck && <p className="text-xs text-muted-foreground flex items-center mt-1"><Loader2 className="h-3 w-3 mr-1 animate-spin" /> Verificando...</p>}
            {suministroPrincipalExistsError && !isLoadingSuministroCheck && (
                <p className="text-xs text-destructive mt-1 flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3" /> {suministroPrincipalExistsError}
                </p>
            )}
            <FormMessage />
          </FormItem>
        )}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <FormField
          control={control}
          name="lecturaAnterior"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Lect. Anterior Medidor General (m³)</FormLabel>
              <FormControl>
                <Input type="number" step="0.001" placeholder="Ej: 15000.000" {...field}
                  onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name="lecturaActual"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Lect. Actual Medidor General (m³)</FormLabel>
              <FormControl>
                <Input type="number" step="0.001" placeholder="Ej: 15120.500" {...field}
                  onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <FormField
        control={control}
        name="montoTotalRecibo"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Monto Total del Recibo de Agua (S/.)</FormLabel>
            <FormControl>
              <Input type="number" step="0.01" placeholder="Ej: 850.75" {...field}
                onChange={e => field.onChange(e.target.value === '' ? undefined : parseFloat(e.target.value))}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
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
