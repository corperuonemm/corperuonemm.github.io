
"use client";

import React from 'react'; // Added React import
import { useFormContext } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"; 
import { TextIcon, Package, Edit2, Hash, Droplets, Zap, Loader2, ListChecks } from 'lucide-react'; 
import type { ConceptoGastoFormValues, SuministroActivo, EtapaConDetallesInfo } from '@/app/(authenticated)/facturacion-individual/page';

interface ConceptoNombreTipoFieldsProps {
  suministrosAguaDisponibles: SuministroActivo[];
  isLoadingSuministrosAgua: boolean;
  // Nuevas props que se necesitarán si implementamos LecturasDetalladasSuministroSection aquí
  // etapasDisponibles: EtapaConDetallesInfo[];
  // isLoadingEtapas: boolean;
}

const ConceptoNombreTipoFields: React.FC<ConceptoNombreTipoFieldsProps> = ({
  suministrosAguaDisponibles,
  isLoadingSuministrosAgua,
  // etapasDisponibles, // Descomentar si se usa
  // isLoadingEtapas,   // Descomentar si se usa
}) => {
  const { control, watch, setValue } = useFormContext<ConceptoGastoFormValues>();
  const watchedTipoConcepto = watch("tipoConcepto");
  const watchedNumeroSuministro = watch("numeroSuministro");

  const selectedSuministroData = React.useMemo(() => {
    if (!watchedNumeroSuministro) return null;
    return suministrosAguaDisponibles.find(s => s.numeroSuministro === watchedNumeroSuministro) || null;
  }, [watchedNumeroSuministro, suministrosAguaDisponibles]);

  // Placeholder para la futura sección de lecturas detalladas
  const showLecturasDetalladasSection = 
    (watchedTipoConcepto === 'suministro_agua' || watchedTipoConcepto === 'suministro_energia') &&
    watchedNumeroSuministro && 
    selectedSuministroData; // Solo mostrar si se ha seleccionado un suministro

  return (
    <div className="space-y-2 p-3 border rounded-2xl shadow-sm bg-card">
      <FormField
        control={control}
        name="conceptoGeneral"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="flex items-center gap-2 text-base font-semibold"><TextIcon className="h-5 w-5 text-primary" />Nombre del Concepto General</FormLabel>
            <FormControl>
              <Input
                placeholder="Ej: Mantenimiento de Ascensores Mensual"
                {...field}
                className="text-base p-2 h-auto border-input focus:border-primary"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="tipoConcepto"
        render={({ field }) => (
          <FormItem className="space-y-1.5">
            <FormLabel className="flex items-center gap-2 text-base font-semibold"><Package className="h-5 w-5 text-primary" />Tipo de Concepto</FormLabel>
            <FormControl>
              <RadioGroup
                onValueChange={(value) => {
                  field.onChange(value);
                  if (value !== 'otros') {
                    setValue('tipoConceptoPersonalizado', '', { shouldValidate: false });
                  }
                  if (value !== 'suministro_energia' && value !== 'suministro_agua') {
                    setValue('numeroSuministro', '', { shouldValidate: true }); 
                    setValue('lecturasDetalladasSuministro', [], { shouldValidate: true }); // Limpiar lecturas detalladas
                  }
                }}
                value={field.value}
                className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1"
              >
                <FormItem className="flex items-center space-x-1.5 space-y-0">
                  <FormControl><RadioGroupItem value="suministro_energia" id="tipo-suministro-energia" /></FormControl>
                  <FormLabel htmlFor="tipo-suministro-energia" className="font-normal text-sm flex items-center gap-1"><Zap className="h-4 w-4 text-yellow-500" />Suministro Energía</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-1.5 space-y-0">
                  <FormControl><RadioGroupItem value="suministro_agua" id="tipo-suministro-agua" /></FormControl>
                  <FormLabel htmlFor="tipo-suministro-agua" className="font-normal text-sm flex items-center gap-1"><Droplets className="h-4 w-4 text-blue-500" />Suministro Agua</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-1.5 space-y-0">
                  <FormControl><RadioGroupItem value="cuota" id="tipo-cuota" /></FormControl>
                  <FormLabel htmlFor="tipo-cuota" className="font-normal text-sm">Cuota Fija</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-1.5 space-y-0">
                  <FormControl><RadioGroupItem value="otros" id="tipo-otros" /></FormControl>
                  <FormLabel htmlFor="tipo-otros" className="font-normal text-sm">Otros</FormLabel>
                </FormItem>
              </RadioGroup>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {(watchedTipoConcepto === 'suministro_energia' || watchedTipoConcepto === 'suministro_agua') && (
        <FormField
          control={control}
          name="numeroSuministro"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center gap-2 text-sm font-semibold"><Hash className="h-4 w-4 text-primary" />Número de Suministro</FormLabel>
              <Select
                onValueChange={(value) => {
                  field.onChange(value);
                  setValue('lecturasDetalladasSuministro', [], { shouldValidate: true }); // Limpiar al cambiar suministro
                }}
                value={field.value || ""}
                disabled={isLoadingSuministrosAgua}
              >
                <FormControl>
                  <SelectTrigger className="text-sm p-2 h-auto">
                    <SelectValue placeholder={isLoadingSuministrosAgua ? "Cargando suministros..." : "Seleccionar suministro"} />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {isLoadingSuministrosAgua ? (
                    <div className="flex items-center justify-center p-2">
                      <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                    </div>
                  ) : suministrosAguaDisponibles.length > 0 ? (
                    suministrosAguaDisponibles.map(s => (
                      <SelectItem key={s.numeroSuministro} value={s.numeroSuministro}>
                        {s.numeroSuministro}
                        {s.precioAguaM3Calculado !== undefined && s.precioAguaM3Calculado !== null && (
                          <span className="text-xs text-muted-foreground ml-2">(S/. {s.precioAguaM3Calculado.toFixed(3)}/m³)</span>
                        )}
                      </SelectItem>
                    ))
                  ) : (
                    <div className="p-2 text-xs text-muted-foreground text-center">No hay suministros registrados para este mes.</div>
                  )}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      )}

      {showLecturasDetalladasSection && (
        <div className="mt-3 pt-3 border-t border-border">
          <h4 className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-primary"/>
            Lecturas Detalladas de Unidades para Suministro: {watchedNumeroSuministro}
          </h4>
          {selectedSuministroData?.precioAguaM3Calculado !== undefined && selectedSuministroData?.precioAguaM3Calculado !== null ? (
             <p className="text-xs text-muted-foreground mb-2">
               Precio por m³ de este suministro: <strong className="text-foreground">S/. {selectedSuministroData.precioAguaM3Calculado.toFixed(3)}</strong>.
               Este precio se usará para calcular el monto de las lecturas detalladas si ingresas el consumo en m³.
             </p>
          ) : (
            <p className="text-xs text-amber-700 dark:text-amber-500 mb-2">
              Advertencia: El suministro seleccionado no tiene un precio por m³ calculado o disponible. Deberás ingresar el monto manualmente para cada lectura detallada.
            </p>
          )}
           <div className="p-3 bg-muted/30 rounded-md text-sm text-muted-foreground text-center">
             (Aquí se mostrará la tabla para agregar lecturas de Áreas Comunes y Garitas - Implementación Futura)
           </div>
        </div>
      )}


      {watchedTipoConcepto === 'otros' && (
        <FormField
          control={control}
          name="tipoConceptoPersonalizado"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="flex items-center gap-2 text-sm font-semibold"><Edit2 className="h-4 w-4 text-primary" />Especificar Tipo "Otros"</FormLabel>
              <FormControl>
                <Input placeholder="Ej: Cuota pintado" {...field} className="text-sm p-2 h-auto"/>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}
    </div>
  );
};

export default ConceptoNombreTipoFields;
    

    
