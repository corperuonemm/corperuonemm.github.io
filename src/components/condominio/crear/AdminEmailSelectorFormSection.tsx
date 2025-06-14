
"use client";

import React, { useState } from 'react';
import { useFormContext, Controller } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Loader2, UserCircle } from "lucide-react";
import type { CreateCondominioFormValues, AvailableAdmin } from '@/app/(authenticated)/condominio/crear/page';

interface AdminEmailSelectorFormSectionProps {
  availableAdmins: AvailableAdmin[];
  isLoadingAdmins: boolean;
}

const AdminEmailSelectorFormSection: React.FC<AdminEmailSelectorFormSectionProps> = ({ availableAdmins, isLoadingAdmins }) => {
  const { control, setValue, getValues } = useFormContext<CreateCondominioFormValues>();
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);

  return (
    <FormField
      control={control}
      name="adminEmail"
      render={({ field }) => (
        <FormItem className="flex flex-col">
          <FormLabel>Email del Administrador Designado (Opcional)</FormLabel>
          <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
            <PopoverTrigger asChild>
              <FormControl>
                <Button
                  variant="outline"
                  role="combobox"
                  className="w-full justify-start text-left font-normal"
                  disabled={isLoadingAdmins}
                >
                  <UserCircle className="mr-2 h-4 w-4 text-muted-foreground" />
                  {isLoadingAdmins ? "Cargando administradores..." : field.value ? field.value : "Seleccionar administrador"}
                </Button>
              </FormControl>
            </PopoverTrigger>
            <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
              <div className="p-2 max-h-60 overflow-y-auto">
                {isLoadingAdmins ? (
                  <div className="flex items-center justify-center py-4">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    <span className="text-sm text-muted-foreground">Cargando...</span>
                  </div>
                ) : (
                  <ul className="space-y-1">
                    <li>
                         <Button
                            variant="ghost"
                            size="sm"
                            className="w-full justify-start text-left h-auto py-1.5 px-2 text-muted-foreground italic"
                            onClick={() => {
                                setValue("adminEmail", "", { shouldValidate: true });
                                setIsPopoverOpen(false);
                            }}
                            >
                            Limpiar selección
                        </Button>
                    </li>
                    {availableAdmins.length === 0 && !field.value ? (
                      <p className="text-sm text-muted-foreground text-center py-2">
                        No hay administradores disponibles.
                      </p>
                    ) : (
                      availableAdmins.map((admin) => (
                        <li key={admin.uid}>
                          <Button
                            variant={getValues("adminEmail") === admin.email ? "secondary" : "ghost"}
                            size="sm"
                            className="w-full justify-start text-left h-auto py-1.5 px-2"
                            onClick={() => {
                              setValue("adminEmail", admin.email, { shouldValidate: true });
                              setIsPopoverOpen(false);
                            }}
                          >
                            <div className="flex flex-col">
                              <span className="font-medium">{admin.name}</span>
                              <span className="text-xs text-muted-foreground">{admin.email}</span>
                            </div>
                          </Button>
                        </li>
                      ))
                    )}
                  </ul>
                )}
              </div>
            </PopoverContent>
          </Popover>
          <FormMessage />
        </FormItem>
      )}
    />
  );
};

export default AdminEmailSelectorFormSection;
