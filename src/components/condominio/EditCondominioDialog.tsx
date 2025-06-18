
"use client";

import React, { useEffect } from 'react';
import { type UseFormReturn } from "react-hook-form";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Loader2, Bank, Briefcase, Layers, Users as UsersIcon, Settings2 } from "lucide-react";
import type { EditCondominioDialogFormValues, AvailableAdmin } from '@/app/(authenticated)/condominio/page';

import EditCondominioDetailsFields from './editar/EditCondominioDetailsFields';
import EditBankingDetailsFields from './editar/EditBankingDetailsFields';
import EditAdminEmailSelectorField from './editar/EditAdminEmailSelectorField';
import EditAdditionalOptionsFields from './editar/EditAdditionalOptionsFields';
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";

interface EditCondominioDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  condominioToEditName: string | null | undefined;
  editForm: UseFormReturn<EditCondominioDialogFormValues>;
  onSubmitEdit: (data: EditCondominioDialogFormValues) => Promise<void>;
  availableAdmins: AvailableAdmin[];
  isLoadingAdmins: boolean;
  NONE_BANK_VALUE: string;
}

const EditCondominioDialog: React.FC<EditCondominioDialogProps> = ({
  isOpen,
  onOpenChange,
  condominioToEditName,
  editForm,
  onSubmitEdit,
  availableAdmins,
  isLoadingAdmins,
  NONE_BANK_VALUE,
}) => {
  const watchedNivelCobro = editForm.watch("nivelCobroBancario");
  const watchedIngresarDetallesBancariosCondominio = editForm.watch("ingresarDetallesBancariosCondominio");

  useEffect(() => {
    if (isOpen && watchedNivelCobro !== "condominio") {
      editForm.setValue("ingresarDetallesBancariosCondominio", false);
      // Opcionalmente, limpiar los campos bancarios si el nivel cambia desde condominio
      // editForm.setValue("cuentaRecaudacion", "");
      // editForm.setValue("cci", "");
      // editForm.setValue("nombreTitularCuenta", "");
      // editForm.setValue("bancoRecaudacion", "");
    }
  }, [isOpen, watchedNivelCobro, editForm]);

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Editar Condominio: {condominioToEditName}</DialogTitle>
          <DialogDescription>
            Modifica los detalles del condominio. El cambio de nombre es una operación delicada que requiere mover datos en Firestore.
          </DialogDescription>
        </DialogHeader>
        <Form {...editForm}>
          <form onSubmit={editForm.handleSubmit(onSubmitEdit)} className="space-y-4 max-h-[70vh] overflow-y-auto p-1">
            
            <EditCondominioDetailsFields />
            
            <div className="space-y-4 border-t border-border pt-6 mt-6">
                <h3 className="text-lg font-medium text-foreground flex items-center gap-2">
                    <Bank className="h-5 w-5 text-primary"/>
                    Configuración de Cobros y Detalles Bancarios
                </h3>
                <FormField
                    control={editForm.control}
                    name="nivelCobroBancario"
                    render={({ field }) => (
                        <FormItem className="space-y-3">
                        <FormLabel className="text-base">Nivel de Cobro Bancario</FormLabel>
                        <FormControl>
                            <RadioGroup
                            onValueChange={field.onChange}
                            value={field.value}
                            className="flex flex-col space-y-1"
                            >
                            <FormItem className="flex items-center space-x-3 space-y-0">
                                <FormControl><RadioGroupItem value="condominio" /></FormControl>
                                <FormLabel className="font-normal flex items-center gap-1"><Building className="h-4 w-4"/> A Nivel Condominio</FormLabel>
                            </FormItem>
                            <FormItem className="flex items-center space-x-3 space-y-0">
                                <FormControl><RadioGroupItem value="etapa" /></FormControl>
                                <FormLabel className="font-normal flex items-center gap-1"><Layers className="h-4 w-4"/> Por Etapas</FormLabel>
                            </FormItem>
                            <FormItem className="flex items-center space-x-3 space-y-0">
                                <FormControl><RadioGroupItem value="torre" /></FormControl>
                                <FormLabel className="font-normal flex items-center gap-1"><UsersIcon className="h-4 w-4"/> Por Torres</FormLabel>
                            </FormItem>
                            </RadioGroup>
                        </FormControl>
                        <FormMessage />
                        </FormItem>
                    )}
                />
                {watchedNivelCobro === "condominio" && (
                    <FormField
                        control={editForm.control}
                        name="ingresarDetallesBancariosCondominio"
                        render={({ field }) => (
                            <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm">
                                <div className="space-y-0.5">
                                    <FormLabel className="text-sm">Usar Detalles Bancarios para este Condominio</FormLabel>
                                </div>
                                <FormControl>
                                    <Switch
                                        checked={field.value}
                                        onCheckedChange={field.onChange}
                                    />
                                </FormControl>
                            </FormItem>
                        )}
                    />
                )}
            </div>
            
            {watchedNivelCobro === "condominio" && watchedIngresarDetallesBancariosCondominio && (
              <EditBankingDetailsFields NONE_BANK_VALUE={NONE_BANK_VALUE} />
            )}
            
            <EditAdminEmailSelectorField 
              availableAdmins={availableAdmins}
              isLoadingAdmins={isLoadingAdmins}
            />
            <EditAdditionalOptionsFields />

            <DialogFooter className="pt-4">
              <DialogClose asChild>
                <Button type="button" variant="outline" className="rounded-md">Cancelar</Button>
              </DialogClose>
              <Button type="submit" disabled={editForm.formState.isSubmitting} className="rounded-md">
                {editForm.formState.isSubmitting ? (<><Loader2 className="mr-2 h-4 w-4 animate-spin" />Guardando...</>) : "Guardar Cambios"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

export default EditCondominioDialog;
