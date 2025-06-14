
"use client";

import type React from 'react';
import { useFormContext } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormDescription, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TextIcon, Package, ListFilter, Building, Layers3, Users, Repeat, Trash2, Edit2 } from 'lucide-react'; 
import type { ConceptoGastoFormValues, EtapaInfo, TorreInfo } from '@/app/(authenticated)/facturacion-individual/page';

interface ConceptoGastoFormFieldsProps {
  etapasDisponibles: EtapaInfo[];
  torresDisponibles: TorreInfo[];
  isLoadingEtapas: boolean;
  isLoadingTorres: boolean;
  condominioNombre: string;
}

const ConceptoGastoFormFields: React.FC<ConceptoGastoFormFieldsProps> = ({
  etapasDisponibles,
  torresDisponibles,
  isLoadingEtapas,
  isLoadingTorres,
  condominioNombre,
}) => {
  const { control, watch, setValue } = useFormContext<ConceptoGastoFormValues>();
  const watchedAplicableA = watch("aplicableA");
  const watchedEtapaId = watch("etapaSeleccionadaId");
  const watchedTipoConcepto = watch("tipoConcepto");

  return (
    <div className="space-y-6">
      <FormField
        control={control}
        name="conceptoGeneral"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="flex items-center gap-2"><TextIcon className="h-5 w-5 text-primary" />Nombre del Concepto General</FormLabel>
            <FormControl>
              <Input placeholder="Ej: Mantenimiento de Ascensores Mensual" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="tipoConcepto"
        render={({ field }) => (
          <FormItem className="space-y-3">
            <FormLabel className="flex items-center gap-2"><Package className="h-5 w-5 text-primary" />Tipo de Concepto</FormLabel>
            <FormControl>
              <RadioGroup
                onValueChange={(value) => {
                  field.onChange(value);
                  if (value !== 'otros') {
                    setValue('tipoConceptoPersonalizado', '', { shouldValidate: false }); // Clear custom if not 'otros'
                  }
                }}
                defaultValue={field.value}
                className="flex flex-col space-y-1 sm:flex-row sm:space-y-0 sm:space-x-4"
              >
                <FormItem className="flex items-center space-x-2 space-y-0">
                  <FormControl><RadioGroupItem value="suministro" id="tipo-suministro" /></FormControl>
                  <FormLabel htmlFor="tipo-suministro" className="font-normal">Suministro (Ej: Agua, Luz Común)</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-2 space-y-0">
                  <FormControl><RadioGroupItem value="cuota" id="tipo-cuota" /></FormControl>
                  <FormLabel htmlFor="tipo-cuota" className="font-normal">Cuota Fija (Ej: Mantenimiento Básico)</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-2 space-y-0">
                  <FormControl><RadioGroupItem value="otros" id="tipo-otros" /></FormControl>
                  <FormLabel htmlFor="tipo-otros" className="font-normal">Otros (Especificar)</FormLabel>
                </FormItem>
              </RadioGroup>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {watchedTipoConcepto === 'otros' && (
        <FormField
          control={control}
          name="tipoConceptoPersonalizado"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center gap-2"><Edit2 className="h-5 w-5 text-primary" />Especificar Tipo de Concepto "Otros"</FormLabel>
              <FormControl>
                <Input placeholder="Ej: Cuota extraordinaria pintado, Reparación específica" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}

      <FormField
        control={control}
        name="aplicableA"
        render={({ field }) => (
          <FormItem className="space-y-3">
            <FormLabel className="flex items-center gap-2"><ListFilter className="h-5 w-5 text-primary" />Aplicar Concepto A:</FormLabel>
            <FormControl>
               <RadioGroup
                onValueChange={(value) => {
                    field.onChange(value);
                    setValue("etapaSeleccionadaId", undefined, { shouldValidate: true });
                    setValue("torreSeleccionadaId", undefined, { shouldValidate: true });
                }}
                value={field.value}
                className="flex flex-col space-y-1 sm:flex-row sm:space-y-0 sm:space-x-4"
              >
                <FormItem className="flex items-center space-x-2 space-y-0">
                  <FormControl><RadioGroupItem value="condominio" id="aplica-condominio" /></FormControl>
                  <FormLabel htmlFor="aplica-condominio" className="font-normal flex items-center gap-1"><Building className="h-4 w-4"/>Todo el Condominio ({condominioNombre})</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-2 space-y-0">
                  <FormControl><RadioGroupItem value="etapa" id="aplica-etapa" /></FormControl>
                  <FormLabel htmlFor="aplica-etapa" className="font-normal flex items-center gap-1"><Layers3 className="h-4 w-4"/>Etapa Específica</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-2 space-y-0">
                  <FormControl><RadioGroupItem value="torre" id="aplica-torre" /></FormControl>
                  <FormLabel htmlFor="aplica-torre" className="font-normal flex items-center gap-1"><Users className="h-4 w-4"/>Torre Específica</FormLabel>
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
              <FormLabel>Seleccionar Etapa</FormLabel>
              <Select
                onValueChange={(value) => {
                    field.onChange(value);
                    setValue("torreSeleccionadaId", undefined, { shouldValidate: true });
                }}
                value={field.value || ""}
                disabled={isLoadingEtapas || etapasDisponibles.length === 0}
              >
                <FormControl><SelectTrigger><SelectValue placeholder={isLoadingEtapas ? "Cargando etapas..." : (etapasDisponibles.length === 0 ? "No hay etapas" : "Seleccionar etapa")} /></SelectTrigger></FormControl>
                <SelectContent>
                  {etapasDisponibles.map(etapa => <SelectItem key={etapa.id} value={etapa.id}>{etapa.nombre}</SelectItem>)}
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
              <FormLabel>Seleccionar Torre</FormLabel>
              <Select
                onValueChange={field.onChange}
                value={field.value || ""}
                disabled={isLoadingTorres || torresDisponibles.length === 0 || !watchedEtapaId}
              >
                <FormControl><SelectTrigger><SelectValue placeholder={isLoadingTorres ? "Cargando torres..." : (torresDisponibles.length === 0 ? "No hay torres para esta etapa" : "Seleccionar torre")} /></SelectTrigger></FormControl>
                <SelectContent>
                  {torresDisponibles.map(torre => <SelectItem key={torre.id} value={torre.id}>{torre.nombre}</SelectItem>)}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      )}

      <FormField
        control={control}
        name="frecuencia"
        render={({ field }) => (
          <FormItem className="space-y-3">
            <FormLabel className="flex items-center gap-2"><Repeat className="h-5 w-5 text-primary" />Frecuencia del Concepto</FormLabel>
            <FormControl>
              <RadioGroup
                onValueChange={field.onChange}
                defaultValue={field.value}
                className="flex flex-col space-y-1"
              >
                <FormItem className="flex items-center space-x-2 space-y-0">
                  <FormControl><RadioGroupItem value="eliminar_al_facturar" id="freq-eliminar" /></FormControl>
                  <FormLabel htmlFor="freq-eliminar" className="font-normal flex items-center gap-1"><Trash2 className="h-4 w-4 text-destructive"/>Se elimina después de facturar (única vez este ciclo)</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-2 space-y-0">
                  <FormControl><RadioGroupItem value="renovar_mensual" id="freq-renovar" /></FormControl>
                  <FormLabel htmlFor="freq-renovar" className="font-normal flex items-center gap-1"><Repeat className="h-4 w-4 text-green-600"/>Se renueva automáticamente cada mes</FormLabel>
                </FormItem>
              </RadioGroup>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
};

export default ConceptoGastoFormFields;

