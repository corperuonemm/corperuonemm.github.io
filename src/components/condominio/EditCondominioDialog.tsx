
"use client";

import type React from 'react';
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
import { Form } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import type { EditCondominioDialogFormValues, AvailableAdmin } from '@/app/(authenticated)/condominio/page';

// Import new modular components
import EditCondominioDetailsFields from './editar/EditCondominioDetailsFields';
import EditBankingDetailsFields from './editar/EditBankingDetailsFields';
import EditAdminEmailSelectorField from './editar/EditAdminEmailSelectorField';
import EditAdditionalOptionsFields from './editar/EditAdditionalOptionsFields';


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

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Editar Condominio: {condominioToEditName}</DialogTitle>
          <DialogDescription>
            Modifica los detalles del condominio. El cambio de nombre es una operación delicada.
          </DialogDescription>
        </DialogHeader>
        <Form {...editForm}>
          <form onSubmit={editForm.handleSubmit(onSubmitEdit)} className="space-y-4 max-h-[70vh] overflow-y-auto p-1">
            
            <EditCondominioDetailsFields />
            <EditBankingDetailsFields NONE_BANK_VALUE={NONE_BANK_VALUE} />
            <EditAdminEmailSelectorField 
              availableAdmins={availableAdmins}
              isLoadingAdmins={isLoadingAdmins}
            />
            <EditAdditionalOptionsFields />

            <DialogFooter className="pt-4">
              <DialogClose asChild>
                <Button type="button" variant="outline" className="rounded-xl">Cancelar</Button>
              </DialogClose>
              <Button type="submit" disabled={editForm.formState.isSubmitting} className="rounded-xl">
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
