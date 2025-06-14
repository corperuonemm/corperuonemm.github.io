
"use client";

import type React from 'react';
import { useFormContext } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2 } from "lucide-react";
import type { PlantillaGastoFormValues } from '@/app/(authenticated)/facturacion-individual/page'; // Assuming this path is correct

interface EtapaInfo { id: string; nombre: string; }
interface TorreInfo { id: string; nombre: string; }

interface ConceptoAplicabilidadFormProps {
  etapasDisponibles: EtapaInfo[];
  torresDisponibles: TorreInfo[];
  isLoadingEtapas: boolean;
  isLoadingTorres: boolean;
  watchedAplicableA: "condominio" | "etapa" | "torre";
  watchedEtapaSeleccionadaId: string | undefined;
}

const ConceptoAplicabilidadForm: React.FC<ConceptoAplicabilidadFormProps> = ({
  etapasDisponibles,
  torresDisponibles,
  isLoadingEtapas,
  isLoadingTorres,
  watchedAplicableA,
  watchedEtapaSeleccionadaId,
}) => {
  const { control, setValue } = useFormContext<PlantillaGastoFormValues>();

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <FormField
        control={control}
        name="conceptoGeneral"
        render={({ field }) => (
          <FormItem className="md:col-span-2">
            <FormLabel className="text-base font-semibold">Concepto General del Gasto</FormLabel>
            <FormControl>
              <Input 
                placeholder="Ej: Mantenimiento General Mensual" 
                {...field} 
                className="text-lg p-3 h-auto border-2 border-input focus:border-primary"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="aplicableA"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Aplicar Recibo A</FormLabel>
            <Select onValueChange={(value) => {
                field.onChange(value);
                setValue("etapaSeleccionadaId", undefined);
                setValue("torreSeleccionadaId", undefined);
                // Resetting torresDisponibles should be handled in parent if necessary or by effect
            }} defaultValue={field.value}>
              <FormControl><SelectTrigger><SelectValue placeholder="Seleccionar alcance" /></SelectTrigger></FormControl>
              <SelectContent>
                <SelectItem value="condominio">Todo el Condominio</SelectItem>
                <SelectItem value="etapa">Etapa Específica</SelectItem>
                <SelectItem value="torre">Torre Específica</SelectItem>
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />
      
      {(watchedAplicableA === 'etapa' || watchedAplicableA === 'torre') && (
        <FormField
          control={control}
          name="etapaSeleccionadaId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Seleccionar Etapa</FormLabel>
              <Select 
                onValueChange={(value) => {
                    field.onChange(value);
                    setValue("torreSeleccionadaId", undefined); 
                }} 
                value={field.value || ""}
                disabled={isLoadingEtapas || etapasDisponibles.length === 0}
              >
                <FormControl><SelectTrigger>
                  <SelectValue placeholder={isLoadingEtapas ? "Cargando etapas..." : (etapasDisponibles.length === 0 ? "No hay etapas" : "Seleccionar etapa")} />
                </SelectTrigger></FormControl>
                <SelectContent>
                  {etapasDisponibles.map(etapa => (
                    <SelectItem key={etapa.id} value={etapa.id}>{etapa.nombre}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      )}

      {watchedAplicableA === 'torre' && watchedEtapaSeleccionadaId && (
        <FormField
          control={control}
          name="torreSeleccionadaId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Seleccionar Torre</FormLabel>
              <Select onValueChange={field.onChange} value={field.value || ""}
                disabled={isLoadingTorres || torresDisponibles.length === 0 || !watchedEtapaSeleccionadaId}
              >
                <FormControl><SelectTrigger>
                  <SelectValue placeholder={isLoadingTorres ? "Cargando torres..." : (torresDisponibles.length === 0 ? "No hay torres" : "Seleccionar torre")} />
                </SelectTrigger></FormControl>
                <SelectContent>
                  {torresDisponibles.map(torre => (
                    <SelectItem key={torre.id} value={torre.id}>{torre.nombre}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
    </div>
  );
};

export default ConceptoAplicabilidadForm;
