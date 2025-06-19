"use client";

import React, { useState } from 'react';
import { useFormContext } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Command, CommandInput, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { Building, Layers3, Users as UsersIcon, ListFilter, CheckIcon, ChevronsUpDown } from 'lucide-react';
import type { ConceptoGastoFormValues, EtapaConDetallesInfo, TorreInfo } from '@/app/(authenticated)/facturacion-individual/page';
import { cn } from '@/lib/utils';

interface ConceptoAlcanceFieldsProps {
  etapasDisponibles: EtapaConDetallesInfo[];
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
  const { control, watch, setValue, getValues } = useFormContext<ConceptoGastoFormValues>();
  const watchedAplicableA = watch("aplicableA");
  const watchedEtapaUnicaFiltroTorresId = watch("etapaUnicaFiltroTorresId");
  const watchedEtapasMultiplesIds = watch("etapasMultiplesIds") || [];
  const watchedTorresMultiplesIds = watch("torresMultiplesIds") || [];

  const [etapasPopoverOpen, setEtapasPopoverOpen] = useState(false);
  const [torresPopoverOpen, setTorresPopoverOpen] = useState(false);

  const handleEtapaMultipleToggle = (etapaId: string) => {
    const currentSelected = getValues("etapasMultiplesIds") || [];
    const newSelected = currentSelected.includes(etapaId)
      ? currentSelected.filter(id => id !== etapaId)
      : [...currentSelected, etapaId];
    setValue("etapasMultiplesIds", newSelected, { shouldValidate: true, shouldDirty: true });
  };

  const handleTorreMultipleToggle = (torreId: string) => {
    const currentSelected = getValues("torresMultiplesIds") || [];
    const newSelected = currentSelected.includes(torreId)
      ? currentSelected.filter(id => id !== torreId)
      : [...currentSelected, torreId];
    setValue("torresMultiplesIds", newSelected, { shouldValidate: true, shouldDirty: true });
  };

  const getSelectedEtapasLabel = () => {
    if (watchedEtapasMultiplesIds.length === 0) return "Seleccionar etapa(s)";
    if (watchedEtapasMultiplesIds.length > 2) return `${watchedEtapasMultiplesIds.length} etapas seleccionadas`;
    return etapasDisponibles
      .filter(etapa => watchedEtapasMultiplesIds.includes(etapa.id))
      .map(etapa => etapa.nombre.replace(/^Etapa\s+/i, '').trim())
      .join(', ');
  };

  const getSelectedTorresLabel = () => {
    if (watchedTorresMultiplesIds.length === 0) return "Seleccionar torre(s)";
    if (watchedTorresMultiplesIds.length > 2) return `${watchedTorresMultiplesIds.length} torres seleccionadas`;
    return torresDisponibles
      .filter(torre => watchedTorresMultiplesIds.includes(torre.id))
      .map(torre => torre.nombre.replace(/^Torre\s+/i, '').trim())
      .join(', ');
  };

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
                    setValue("etapasMultiplesIds", [], { shouldValidate: true });
                    setValue("etapaUnicaFiltroTorresId", undefined, { shouldValidate: true });
                    setValue("torresMultiplesIds", [], { shouldValidate: true });
                }}
                value={field.value}
                className="flex flex-col space-y-0.5 sm:flex-row sm:space-y-0 sm:space-x-3"
              >
                <FormItem className="flex items-center space-x-1.5 space-y-0">
                  <FormControl><RadioGroupItem value="condominio" id="aplica-condominio" /></FormControl>
                  <FormLabel htmlFor="aplica-condominio" className="font-normal text-sm flex items-center gap-1"><Building className="h-4 w-4"/>Todo Cond. ({condominioNombre})</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-1.5 space-y-0">
                  <FormControl><RadioGroupItem value="etapa" id="aplica-etapa" /></FormControl>
                  <FormLabel htmlFor="aplica-etapa" className="font-normal text-sm flex items-center gap-1"><Layers3 className="h-4 w-4"/>Etapa(s)</FormLabel>
                </FormItem>
                <FormItem className="flex items-center space-x-1.5 space-y-0">
                  <FormControl><RadioGroupItem value="torre" id="aplica-torre" /></FormControl>
                  <FormLabel htmlFor="aplica-torre" className="font-normal text-sm flex items-center gap-1"><UsersIcon className="h-4 w-4"/>Torre(s)</FormLabel>
                </FormItem>
              </RadioGroup>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {watchedAplicableA === 'etapa' && (
        <FormField
          control={control}
          name="etapasMultiplesIds"
          render={({ field }) => ( // field is not directly used for Checkbox group, but FormField needs it
            <FormItem>
              <FormLabel className="text-sm">Seleccionar Etapa(s)</FormLabel>
              <Popover open={etapasPopoverOpen} onOpenChange={setEtapasPopoverOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={etapasPopoverOpen}
                    className="w-full justify-between h-9 text-sm font-normal"
                    disabled={isLoadingEtapas || etapasDisponibles.length === 0}
                  >
                    {isLoadingEtapas ? "Cargando..." : (etapasDisponibles.length === 0 ? "No hay etapas" : getSelectedEtapasLabel())}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                  <Command>
                    <CommandInput placeholder="Buscar etapa..." className="h-9" />
                    <CommandList>
                      <CommandEmpty>No se encontraron etapas.</CommandEmpty>
                      <CommandGroup>
                        {etapasDisponibles.map((etapa) => (
                          <CommandItem
                            key={etapa.id}
                            value={etapa.nombre}
                            onSelect={() => handleEtapaMultipleToggle(etapa.id)}
                            className="cursor-pointer"
                          >
                            <Checkbox
                              checked={watchedEtapasMultiplesIds.includes(etapa.id)}
                              className="mr-2"
                            />
                            {etapa.nombre}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              <FormMessage />
            </FormItem>
          )}
        />
      )}

      {watchedAplicableA === 'torre' && (
        <>
          <FormField
            control={control}
            name="etapaUnicaFiltroTorresId"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-sm">Seleccionar Etapa Padre</FormLabel>
                <Select
                  onValueChange={(value) => {
                      field.onChange(value);
                      setValue("torresMultiplesIds", [], { shouldValidate: true }); // Reset torres if etapa changes
                  }}
                  value={field.value || ""}
                  disabled={isLoadingEtapas || etapasDisponibles.length === 0}
                >
                  <FormControl><SelectTrigger className="h-9 text-sm"><SelectValue placeholder={isLoadingEtapas ? "Cargando..." : (etapasDisponibles.length === 0 ? "No hay etapas" : "Seleccionar etapa padre")} /></SelectTrigger></FormControl>
                  <SelectContent>
                    {etapasDisponibles.map(etapa => <SelectItem key={etapa.id} value={etapa.id} className="text-sm">{etapa.nombre}</SelectItem>)}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          {watchedEtapaUnicaFiltroTorresId && (
            <FormField
              control={control}
              name="torresMultiplesIds"
              render={({ field }) => ( // field is not directly used
                <FormItem>
                  <FormLabel className="text-sm">Seleccionar Torre(s) en Etapa</FormLabel>
                   <Popover open={torresPopoverOpen} onOpenChange={setTorresPopoverOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={torresPopoverOpen}
                        className="w-full justify-between h-9 text-sm font-normal"
                        disabled={isLoadingTorres || torresDisponibles.length === 0}
                      >
                        {isLoadingTorres ? "Cargando torres..." : (torresDisponibles.length === 0 ? "No hay torres en esta etapa" : getSelectedTorresLabel())}
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                      <Command>
                        <CommandInput placeholder="Buscar torre..." className="h-9" />
                        <CommandList>
                          <CommandEmpty>No se encontraron torres.</CommandEmpty>
                          <CommandGroup>
                            {torresDisponibles.map((torre) => (
                              <CommandItem
                                key={torre.id}
                                value={torre.nombre}
                                onSelect={() => handleTorreMultipleToggle(torre.id)}
                                className="cursor-pointer"
                              >
                                <Checkbox
                                  checked={watchedTorresMultiplesIds.includes(torre.id)}
                                  className="mr-2"
                                />
                                {torre.nombre}
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}
        </>
      )}
    </div>
  );
};

export default ConceptoAlcanceFields;
