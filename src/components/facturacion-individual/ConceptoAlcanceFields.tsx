
"use client";

import type React from 'react';
import { useFormContext } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Building, Layers3, Users as UsersIcon, ListFilter } from 'lucide-react'; 
import type { ConceptoGastoFormValues, EtapaInfo, TorreInfo } from '@/app/(authenticated)/facturacion-individual/page';

interface ConceptoAlcanceFieldsProps {
  etapasDisponibles: EtapaInfo[];
  torresDisponibles: TorreInfo[];
  isLoadingEtapas: boolean;
  isLoadingTorres: boolean;
  condominioNombre: string;
}

const ConceptoAlcanceFields: React.FC<ConceptoAlcanceFieldsProps> = ({
  etapasDisponibles,
  torresDisponibles,
  isLoadingEtapas,
  isLoadingTorres,
  condominioNombre,
}) => {
  const { control, watch, setValue } = useFormContext<ConceptoGastoFormValues>();
  const watchedAplicableA = watch("aplicableA");
  const watchedEtapaId = watch("etapaSeleccionadaId");

  return (
    <div className="space-y-2 p-3 border rounded-2xl shadow-sm bg-card">
      <FormField
        control={control}
        name="aplicableA"
        render={({ field }) => (
          <FormItem className="space-y-1.5"> 
            <FormLabel className="flex items-center gap-2 text-base font-semibold"><ListFilter className="h-5 w-5 text-primary" />Aplicar Concepto A:</FormLabel>
            <FormControl>
               <RadioGroup
                onValueChange={(value) => {
                    field.onChange(value);
                    setValue("etapaSeleccionadaId", undefined, { shouldValidate: true });
                    setValue("torreSeleccionadaId", undefined, { shouldValidate: true });
                }}
                value={field.value}
                className="flex flex-col space-y-0.5 sm:flex-row sm:space-y-0 sm:space-x-3" // Reduced spacing
              >
                <FormItem className="flex items-center space-x-1.5 space-y-0"> 
                  <FormControl><RadioGroupItem value="condominio" id="aplica-condominio" /></FormControl>
                  <FormLabel htmlFor="aplica-condominio" className="font-normal text-sm flex items-center gap-1"><Building className="h-4 w-4"/>Todo Cond. ({condominioNombre})</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-1.5 space-y-0">
                  <FormControl><RadioGroupItem value="etapa" id="aplica-etapa" /></FormControl>
                  <FormLabel htmlFor="aplica-etapa" className="font-normal text-sm flex items-center gap-1"><Layers3 className="h-4 w-4"/>Etapa</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-1.5 space-y-0">
                  <FormControl><RadioGroupItem value="torre" id="aplica-torre" /></FormControl>
                  <FormLabel htmlFor="aplica-torre" className="font-normal text-sm flex items-center gap-1"><UsersIcon className="h-4 w-4"/>Torre</FormLabel>
                </FormItem>
              </RadioGroup>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      { (watchedAplicableA === 'etapa' || watchedAplicableA === 'torre') && (
        <FormField
          control={control}
          name="etapaSeleccionadaId"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-sm">Seleccionar Etapa</FormLabel>
              <Select
                onValueChange={(value) => {
                    field.onChange(value);
                    setValue("torreSeleccionadaId", undefined, { shouldValidate: true });
                }}
                value={field.value || ""}
                disabled={isLoadingEtapas || etapasDisponibles.length === 0}
              >
                <FormControl><SelectTrigger className="h-9 text-sm"><SelectValue placeholder={isLoadingEtapas ? "Cargando..." : (etapasDisponibles.length === 0 ? "No hay etapas" : "Seleccionar")} /></SelectTrigger></FormControl>
                <SelectContent>
                  {etapasDisponibles.map(etapa => <SelectItem key={etapa.id} value={etapa.id} className="text-sm">{etapa.nombre}</SelectItem>)}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      )}

      { watchedAplicableA === 'torre' && watchedEtapaId && (
         <FormField
          control={control}
          name="torreSeleccionadaId"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-sm">Seleccionar Torre</FormLabel>
              <Select
                onValueChange={field.onChange}
                value={field.value || ""}
                disabled={isLoadingTorres || torresDisponibles.length === 0 || !watchedEtapaId}
              >
                <FormControl><SelectTrigger className="h-9 text-sm"><SelectValue placeholder={isLoadingTorres ? "Cargando..." : (torresDisponibles.length === 0 ? "No hay torres" : "Seleccionar")} /></SelectTrigger></FormControl>
                <SelectContent>
                  {torresDisponibles.map(torre => <SelectItem key={torre.id} value={torre.id} className="text-sm">{torre.nombre}</SelectItem>)}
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

export default ConceptoAlcanceFields;
