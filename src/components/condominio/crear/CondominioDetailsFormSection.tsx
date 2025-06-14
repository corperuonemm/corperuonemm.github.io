
"use client";

import type React from 'react';
import { useFormContext, Controller } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Home, MapPin } from "lucide-react";
import type { CreateCondominioFormValues } from '@/app/(authenticated)/condominio/crear/page'; // Adjust path as necessary

interface CondominioDetailsFormSectionProps {}

const CondominioDetailsFormSection: React.FC<CondominioDetailsFormSectionProps> = () => {
  const { control } = useFormContext<CreateCondominioFormValues>();

  return (
    <>
      <FormField
        control={control}
        name="nombre"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Nombre del Condominio (ID único)</FormLabel>
            <FormControl>
              <div className="relative">
                <Home className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input placeholder="Ej: Residencial Las Palmeras" {...field} className="pl-10" />
              </div>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="direccion"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Dirección</FormLabel>
            <FormControl>
              <div className="relative">
                 <MapPin className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input placeholder="Ej: Av. Siempre Viva 123, Springfield" {...field} className="pl-10" />
              </div>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
};

export default CondominioDetailsFormSection;
