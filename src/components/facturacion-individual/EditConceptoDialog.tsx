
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
import { Loader2, Landmark, Briefcase, Layers, Users as UsersIcon, Settings2, Building as BuildingIcon } from "lucide-react"; 
import type { ConceptoGastoFormValues, ConceptoHistorialItem, TorreInfo, SuministroActivo, EtapaConDetallesInfo } from '@/app/(authenticated)/facturacion-individual/page';

// Import modular form field components
import ConceptoNombreTipoFields from './ConceptoNombreTipoFields';
import ConceptoAlcanceFields from './ConceptoAlcanceFields';
import ConceptoMontoFields from './ConceptoMontoFields';
import ConceptoFrecuenciaFields from './ConceptoFrecuenciaFields';
import { cn } from '@/lib/utils';


interface EditConceptoDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  editForm: UseFormReturn<ConceptoGastoFormValues>;
  onSubmitEdit: (data: ConceptoGastoFormValues) => Promise<void>;
  conceptoToEdit: ConceptoHistorialItem | null;
  etapasDisponibles: EtapaConDetallesInfo[];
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
  isNombreTipoSectionValid: boolean;
  isAlcanceSelectionValid: boolean;
  isMontoSectionValid: boolean;
  isFrecuenciaValid: boolean;
  isSubmitEnabled: boolean;
  isCalculatingSuma?: boolean;
  onCalculateSuma?: () => void;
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
  isNombreTipoSectionValid,
  isAlcanceSelectionValid,
  isMontoSectionValid,
  isFrecuenciaValid,
  isSubmitEnabled,
  isCalculatingSuma,
  onCalculateSuma,
}) => {
  const watchedAplicableAEdit = editForm.watch("aplicableA");
  const watchedEtapaUnicaFiltroTorresIdEdit = editForm.watch("etapaUnicaFiltroTorresId"); 

  useEffect(() => {
    if (!isOpen || !conceptoToEdit) return;

    if (watchedAplicableAEdit === 'etapa' || watchedAplicableAEdit === 'torre') {
      fetchEtapasParaDialog();
    }
  }, [isOpen, conceptoToEdit, watchedAplicableAEdit, fetchEtapasParaDialog]);

  useEffect(() => {
    if (!isOpen || !conceptoToEdit) return;

    if (watchedAplicableAEdit === 'torre' && watchedEtapaUnicaFiltroTorresIdEdit) { 
      fetchTorresParaDialog(watchedEtapaUnicaFiltroTorresIdEdit);
    }
  }, [isOpen, conceptoToEdit, watchedAplicableAEdit, watchedEtapaUnicaFiltroTorresIdEdit, fetchTorresParaDialog]);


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
                <fieldset>
                    <ConceptoNombreTipoFields
                    suministrosAguaDisponibles={suministrosAguaDisponibles}
                    isLoadingSuministrosAgua={isLoadingSuministrosAgua}
                    etapasDisponibles={etapasDisponibles} 
                    isLoadingEtapas={isLoadingEtapas}
                    />
                </fieldset>
                
                <fieldset
                    disabled={!isNombreTipoSectionValid}
                    className={cn("transition-opacity duration-300", !isNombreTipoSectionValid && "opacity-50 pointer-events-none")}
                >
                    <ConceptoAlcanceFields
                    etapasDisponibles={etapasDisponibles}
                    torresDisponibles={torresDisponibles}
                    isLoadingEtapas={isLoadingEtapas}
                    isLoadingTorres={isLoadingTorres}
                    condominioNombre={condominioNombre}
                    />
                </fieldset>

                <fieldset
                    disabled={!isNombreTipoSectionValid || !isAlcanceSelectionValid}
                    className={cn("transition-opacity duration-300", (!isNombreTipoSectionValid || !isAlcanceSelectionValid) && "opacity-50 pointer-events-none")}
                >
                    <ConceptoMontoFields 
                      isCalculatingSuma={isCalculatingSuma}
                      onCalculateSuma={onCalculateSuma}
                    />
                </fieldset>
                
                <fieldset
                    disabled={!isNombreTipoSectionValid || !isAlcanceSelectionValid || !isMontoSectionValid}
                    className={cn("transition-opacity duration-300", (!isNombreTipoSectionValid || !isAlcanceSelectionValid || !isMontoSectionValid) && "opacity-50 pointer-events-none")}
                >
                    <ConceptoFrecuenciaFields
                    proximaFechaEmisionEstimada={proximaFechaEmisionEstimada}
                    isLoadingBillingDayConfig={isLoadingBillingDayConfig}
                    />
                </fieldset>
              </div>

              <DialogFooter className="pt-4">
                <DialogClose asChild>
                  <Button type="button" variant="outline" className="rounded-md">Cancelar</Button>
                </DialogClose>
                <Button type="submit" disabled={!isSubmitEnabled || editForm.formState.isSubmitting} className="rounded-md">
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
