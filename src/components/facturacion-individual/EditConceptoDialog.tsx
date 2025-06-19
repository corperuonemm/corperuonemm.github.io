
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
import type { ConceptoGastoFormValues, ConceptoHistorialItem, TorreInfo, SuministroActivo, EtapaConDetallesInfo } from '@/app/(authenticated)/facturacion-individual/page'; // Added SuministroActivo & EtapaConDetallesInfo

// Import modular form field components
import ConceptoNombreTipoFields from './ConceptoNombreTipoFields';
import ConceptoAlcanceFields from './ConceptoAlcanceFields';
import ConceptoMontoFields from './ConceptoMontoFields';
import ConceptoFrecuenciaFields from './ConceptoFrecuenciaFields';

interface EditConceptoDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  editForm: UseFormReturn<ConceptoGastoFormValues>;
  onSubmitEdit: (data: ConceptoGastoFormValues) => Promise<void>;
  conceptoToEdit: ConceptoHistorialItem | null;
  etapasDisponibles: EtapaConDetallesInfo[]; // Updated to EtapaConDetallesInfo
  torresDisponibles: TorreInfo[];
  isLoadingEtapas: boolean;
  isLoadingTorres: boolean;
  condominioNombre: string;
  fetchEtapasParaDialog: () => Promise<void>;
  fetchTorresParaDialog: (etapaId: string) => Promise<void>;
  proximaFechaEmisionEstimada: string | null; 
  isLoadingBillingDayConfig: boolean; 
  suministrosAguaDisponibles: SuministroActivo[]; 
  isLoadingSuministrosAgua: boolean; 
  // logic: any; // Prop para pasar el hook completo, puede ser más específico si se prefiere -> Removido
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
  proximaFechaEmisionEstimada, 
  isLoadingBillingDayConfig, 
  suministrosAguaDisponibles, 
  isLoadingSuministrosAgua, 
  // logic, // Removido
}) => {
  const watchedAplicableAEdit = editForm.watch("aplicableA");
  const watchedEtapaIdEdit = editForm.watch("etapaSeleccionadaId");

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
                <ConceptoNombreTipoFields
                  suministrosAguaDisponibles={suministrosAguaDisponibles}
                  isLoadingSuministrosAgua={isLoadingSuministrosAgua}
                  etapasDisponibles={etapasDisponibles} 
                  isLoadingEtapas={isLoadingEtapas}   
                />
                <ConceptoAlcanceFields
                  etapasDisponibles={etapasDisponibles}
                  torresDisponibles={torresDisponibles}
                  isLoadingEtapas={isLoadingEtapas}
                  isLoadingTorres={isLoadingTorres}
                  condominioNombre={condominioNombre}
                />
                <ConceptoMontoFields />
                <ConceptoFrecuenciaFields 
                  proximaFechaEmisionEstimada={proximaFechaEmisionEstimada} 
                  isLoadingBillingDayConfig={isLoadingBillingDayConfig} 
                />
              </div>

              <div className="mt-6 pt-6 border-t">
                <h4 className="text-lg font-semibold mb-2">Detalle de Montos por Departamento (Próximamente)</h4>
                <p className="text-sm text-muted-foreground">
                  Esta sección permitirá asignar montos específicos a cada departamento si no se usa la división automática.
                  Las columnas variarán según el "Tipo de Concepto":
                </p>
                <ul className="list-disc list-inside text-xs text-muted-foreground pl-4 mt-1">
                    {conceptoToEdit.tipoConcepto === 'otros' && <li>N°, Departamento, Monto</li>}
                    {(conceptoToEdit.tipoConcepto === 'suministro_energia' || conceptoToEdit.tipoConcepto === 'suministro_agua') && <li>N°, Suministro, Monto, Departamento</li>}
                    {conceptoToEdit.tipoConcepto === 'cuota' && <li>N°, Departamento, Monto</li>}
                </ul>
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
    