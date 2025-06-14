
"use client";

import type React from 'react';
import { useFormContext } from 'react-hook-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Landmark, Banknote, KeyRound, UserCircle as UserCircleIcon } from "lucide-react";
import type { EditCondominioDialogFormValues } from '@/app/(authenticated)/condominio/page';

interface EditBankingDetailsFieldsProps {
  NONE_BANK_VALUE: string;
}

const EditBankingDetailsFields: React.FC<EditBankingDetailsFieldsProps> = ({ NONE_BANK_VALUE }) => {
  const { control } = useFormContext<EditCondominioDialogFormValues>();

  return (
    <div className="space-y-6 border-t border-border pt-6 mt-6">
      <h3 className="text-lg font-medium text-foreground">Detalles Bancarios (Opcional)</h3>
      <FormField
        control={control}
        name="cuentaRecaudacion"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Cuenta de Recaudación</FormLabel>
            <FormControl>
              <div className="relative">
                <Landmark className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input placeholder="Ej: 002-1234567-0-00" {...field} className="pl-10" />
              </div>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="cci"
        render={({ field }) => (
          <FormItem>
            <FormLabel>CCI (Código de Cuenta Interbancario)</FormLabel>
            <FormControl>
              <div className="relative">
                <KeyRound className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input placeholder="Ej: 002123001234567890XX" {...field} className="pl-10" />
              </div>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
       <FormField
        control={control}
        name="nombreTitularCuenta"
        render={({ field }) => (
          <FormItem>
            <FormLabel>A nombre de (Titular de la cuenta)</FormLabel>
            <FormControl>
              <div className="relative">
                <UserCircleIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input placeholder="Ej: KossliSoft S.A.C." {...field} className="pl-10" />
              </div>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="bancoRecaudacion"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Banco de Recaudación</FormLabel>
            <div className="relative">
              <Banknote className="absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <FormControl>
                <Select 
                  onValueChange={field.onChange} 
                  value={field.value || ""} 
                  defaultValue={field.value || ""}
                >
                  <SelectTrigger className="pl-10">
                    <SelectValue placeholder="Seleccionar banco" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BCP">BCP</SelectItem>
                    <SelectItem value="BBVA">BBVA</SelectItem>
                    <SelectItem value="Interbank">Interbank</SelectItem>
                    <SelectItem value="MiBanco">MiBanco</SelectItem>
                    <SelectItem value="Scotiabank">Scotiabank</SelectItem>
                    <SelectItem value="Banco de la Nacion">Banco de la Nación</SelectItem>
                    <SelectItem value={NONE_BANK_VALUE}>Ninguno/Otro</SelectItem>
                  </SelectContent>
                </Select>
              </FormControl>
            </div>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
};

export default EditBankingDetailsFields;
