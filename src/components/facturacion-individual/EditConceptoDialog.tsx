
"use client";

import React, { useEffect } from 'react';
import { type UseFormReturn, FormProvider } from "react-hook-form";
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
import type { ConceptoGastoFormValues, ConceptoHistorialItem, EtapaInfo, TorreInfo } from '@/app/(authenticated)/facturacion-individual/page';

// Import modular form field components
import ConceptoNombreTipoFields from './ConceptoNombreTipoFields';
import ConceptoAlcanceFields from './ConceptoAlcanceFields';
import ConceptoFrecuenciaFields from './ConceptoFrecuenciaFields';

interface EditConceptoDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  editForm: UseFormReturn<ConceptoGastoFormValues>;
  onSubmitEdit: (data: ConceptoGastoFormValues) => Promise<void>;
  conceptoToEdit: ConceptoHistorialItem | null;
  etapasDisponibles: EtapaInfo[];
  torresDisponibles: TorreInfo[];
  isLoadingEtapas: boolean;
  isLoadingTorres: boolean;
  condominioNombre: string;
  fetchEtapasParaDialog: () => Promise<void>;
  fetchTorresParaDialog: (etapaId: string) => Promise<void>;
}

const EditConceptoDialog: React.FC<EditConceptoDialogProps> = ({
  isOpen,
  onOpenChange,
  editForm,
  onSubmitEdit,
  conceptoToEdit,
  etapasDisponibles,
  torresDisponibles,
  isLoadingEtapas,
  isLoadingTorres,
  condominioNombre,
  fetchEtapasParaDialog,
  fetchTorresParaDialog,
}) => {
  const watchedAplicableAEdit = editForm.watch("aplicableA");
  const watchedEtapaIdEdit = editForm.watch("etapaSeleccionadaId");

  // Effect to load etapas/torres based on the 'aplicableA' field in the edit form
  useEffect(() => {
    if (!isOpen || !conceptoToEdit) return;

    if (watchedAplicableAEdit === 'etapa' || watchedAplicableAEdit === 'torre') {
      fetchEtapasParaDialog();
    }
  }, [isOpen, conceptoToEdit, watchedAplicableAEdit, fetchEtapasParaDialog]);

  useEffect(() => {
    if (!isOpen || !conceptoToEdit) return;

    if (watchedAplicableAEdit === 'torre' && watchedEtapaIdEdit) {
      fetchTorresParaDialog(watchedEtapaIdEdit);
    }
  }, [isOpen, conceptoToEdit, watchedAplicableAEdit, watchedEtapaIdEdit, fetchTorresParaDialog]);


  if (!conceptoToEdit) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Editar Concepto: {conceptoToEdit.conceptoGeneral}</DialogTitle>
          <DialogDescription>
            Modifica los detalles del concepto de gasto. Los cambios se guardarán en Firestore.
          </DialogDescription>
        </DialogHeader>
        <FormProvider {...editForm}>
          <Form {...editForm}>
            <form onSubmit={editForm.handleSubmit(onSubmitEdit)} className="space-y-4 max-h-[70vh] overflow-y-auto p-1">
              <div className="space-y-6">
                <ConceptoNombreTipoFields />
                <ConceptoAlcanceFields
                  etapasDisponibles={etapasDisponibles}
                  torresDisponibles={torresDisponibles}
                  isLoadingEtapas={isLoadingEtapas}
                  isLoadingTorres={isLoadingTorres}
                  condominioNombre={condominioNombre}
                />
                <ConceptoFrecuenciaFields />
              </div>

              {/* Placeholder for the dynamic amount table */}
              <div className="mt-6 pt-6 border-t">
                <h4 className="text-lg font-semibold mb-2">Detalle de Montos (Próximamente)</h4>
                <p className="text-sm text-muted-foreground">
                  Funcionalidad para tabla dinámica de montos (
                  {conceptoToEdit.tipoConcepto === 'otros' && "N°, Departamento, Monto"}
                  {conceptoToEdit.tipoConcepto === 'suministro' && "N°, Suministro, Monto, Departamento"}
                  {conceptoToEdit.tipoConcepto === 'cuota' && "N°, Departamento, Monto"}
                  ) se implementará en un siguiente paso.
                </p>
              </div>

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
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
};

export default EditConceptoDialog;

    