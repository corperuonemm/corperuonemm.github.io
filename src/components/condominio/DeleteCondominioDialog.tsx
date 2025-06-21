
"use client";

import type React from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent, 
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, ShieldAlert } from "lucide-react";

interface DeleteCondominioDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  condominioToDeleteName: string | null;
  deletePasswordInput: string;
  setDeletePasswordInput: (value: string) => void;
  handleConfirmDelete: () => void;
  isDeleting: boolean;
}

const DeleteCondominioDialog: React.FC<DeleteCondominioDialogProps> = ({
  isOpen,
  onOpenChange,
  condominioToDeleteName,
  deletePasswordInput,
  setDeletePasswordInput,
  handleConfirmDelete,
  isDeleting,
}) => {
  return (
    <AlertDialog open={isOpen} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center">
            <ShieldAlert className="mr-2 h-5 w-5 text-destructive" />
            ¿Confirmar Eliminación Completa?
          </AlertDialogTitle>
          <AlertDialogDescription>
            Estás a punto de eliminar el condominio "{condominioToDeleteName}" y <strong className="text-destructive">TODOS sus datos asociados</strong> (etapas, torres, departamentos, conceptos, etc.). Esta acción no se puede deshacer.
            Por favor, ingresa la clave de gerente para confirmar.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2 py-2">
          <Label htmlFor="delete-manager-key">Clave de Gerente</Label>
          <Input
            id="delete-manager-key"
            type="password"
            placeholder="Ingresa la clave para confirmar"
            value={deletePasswordInput}
            onChange={(e) => setDeletePasswordInput(e.target.value)}
            className="rounded-md"
            disabled={isDeleting}
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => onOpenChange(false)} className="rounded-md" disabled={isDeleting}>Cancelar</AlertDialogCancel>
          <AlertDialogAction 
            onClick={handleConfirmDelete} 
            className={buttonVariants({variant: "destructive", className: "rounded-md"})}
            disabled={isDeleting}
          >
            {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}
            {isDeleting ? "Eliminando..." : "Confirmar Eliminación"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default DeleteCondominioDialog;
