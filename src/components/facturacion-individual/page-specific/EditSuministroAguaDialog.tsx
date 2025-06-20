
"use client";

import React, { useEffect, useMemo, useState } from 'react';
import { FormProvider, useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, Save } from "lucide-react";
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import { doc, setDoc, Timestamp, getDoc } from 'firebase/firestore';
import { isValid } from 'date-fns';

import type { SuministroAguaDataFirestore, SuministroAguaFormValues, EtapaConDetallesInfo, LecturaDetalladaFirestore } from '@/app/(authenticated)/facturacion-individual/page';
import { suministroAguaSchema } from '@/app/(authenticated)/facturacion-individual/page';

import SuministroPrincipalFields from './SuministroPrincipalFields';
import DistribucionEtapasSection from './DistribucionEtapasSection';
import DistribucionAreasComunesSection from './DistribucionAreasComunesSection';
import DistribucionGaritasSection from './DistribucionGaritasSection';
import SuministroAguaConfirmDialog from './SuministroAguaConfirmDialog';
import { cn } from '@/lib/utils';

interface EditSuministroAguaDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  suministroToEdit: SuministroAguaDataFirestore;
  historialSuministrosAgua: SuministroAguaDataFirestore[];
  selectedCondominioId: string;
  selectedCondominioNombre: string;
  etapasDisponibles: EtapaConDetallesInfo[];
  memoizedDropdownOptionsAreasComunes: { value: string; label: string; }[];
  memoizedDropdownOptionsGaritas: { value: string; label: string; }[];
  isLoadingEtapas: boolean;
  onSuccessfulEdit: () => void;
}

const EditSuministroAguaDialog: React.FC<EditSuministroAguaDialogProps> = ({
  isOpen,
  onOpenChange,
  suministroToEdit,
  historialSuministrosAgua,
  selectedCondominioId,
  selectedCondominioNombre,
  etapasDisponibles,
  memoizedDropdownOptionsAreasComunes,
  memoizedDropdownOptionsGaritas,
  isLoadingEtapas,
  onSuccessfulEdit,
}) => {
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isConfirmDialogOpen, setIsConfirmDialogOpen] = useState(false);
  const [dataForConfirmation, setDataForConfirmation] = useState<SuministroAguaFormValues | null>(null);

  const editSuministroForm = useForm<SuministroAguaFormValues>({
    resolver: zodResolver(suministroAguaSchema),
    defaultValues: {}, // Initialize with empty, reset will populate
    mode: "onChange",
  });

  const { fields: etapasLecturasFields, append: appendEtapaLectura, remove: removeEtapaLectura } = useFieldArray({ control: editSuministroForm.control, name: "lecturasEtapas" });
  const { fields: areasComunesFields, append: appendAreaComun, remove: removeAreaComun } = useFieldArray({ control: editSuministroForm.control, name: "lecturasAreasComunes" });
  const { fields: garitasFields, append: appendGarita, remove: removeGarita } = useFieldArray({ control: editSuministroForm.control, name: "lecturasGaritas" });

  useEffect(() => {
    if (isOpen && suministroToEdit && !isLoadingEtapas) {
      const mapLecturaToForm = (lectura: LecturaDetalladaFirestore) => ({
        ...lectura,
        fechaLecturaAnterior: lectura.fechaLecturaAnterior?.toDate() || undefined,
      });

      const resetData = {
        numeroSuministro: suministroToEdit.numeroSuministroPrincipal || "",
        lecturaAnterior: suministroToEdit.lecturaMedidorGeneralAnterior,
        fechaLecturaMedidorGeneralAnterior: suministroToEdit.fechaLecturaMedidorGeneralAnterior?.toDate() || undefined,
        lecturaActual: suministroToEdit.lecturaMedidorGeneralActual,
        montoTotalRecibo: suministroToEdit.montoTotalReciboAgua,
        lecturasEtapas: (suministroToEdit.lecturasEtapas || []).map(mapLecturaToForm),
        lecturasAreasComunes: (suministroToEdit.lecturasAreasComunes || []).map(acFirestore => {
          const mappedAC = mapLecturaToForm(acFirestore);
          const optionExists = memoizedDropdownOptionsAreasComunes.some(opt => opt.value === mappedAC.areaComunSelectionKey);
          return {
            ...mappedAC,
            areaComunSelectionKey: optionExists ? mappedAC.areaComunSelectionKey : undefined,
          };
        }),
        lecturasGaritas: (suministroToEdit.lecturasGaritas || []).map(gaFirestore => {
          const mappedGA = mapLecturaToForm(gaFirestore);
          const optionExists = memoizedDropdownOptionsGaritas.some(opt => opt.value === mappedGA.garitaSelectionKey);
          return {
            ...mappedGA,
            garitaSelectionKey: optionExists ? mappedGA.garitaSelectionKey : undefined,
          };
        }),
        isEditingExistingSuministro: true,
      };
      editSuministroForm.reset(resetData);
    }
  }, [isOpen, suministroToEdit, editSuministroForm, isLoadingEtapas, memoizedDropdownOptionsAreasComunes, memoizedDropdownOptionsGaritas]);

  const watchedLecturaAnteriorSuministro = editSuministroForm.watch("lecturaAnterior");
  const watchedLecturaActualSuministro = editSuministroForm.watch("lecturaActual");
  const watchedMontoTotalRecibo = editSuministroForm.watch("montoTotalRecibo");
  const watchedLecturasEtapas = editSuministroForm.watch("lecturasEtapas");
  const watchedLecturasAreasComunes = editSuministroForm.watch("lecturasAreasComunes");
  const watchedLecturasGaritas = editSuministroForm.watch("lecturasGaritas");

  const consumoCalculadoSuministro = useMemo(() => {
    const la = parseFloat(String(watchedLecturaAnteriorSuministro));
    const lc = parseFloat(String(watchedLecturaActualSuministro));
    return (!isNaN(la) && !isNaN(lc) && lc >= la) ? parseFloat((lc - la).toFixed(3)) : 0;
  }, [watchedLecturaAnteriorSuministro, watchedLecturaActualSuministro]);

  const precioM3CalculadoSuministro = useMemo(() => {
    const monto = parseFloat(String(watchedMontoTotalRecibo));
    return (!isNaN(monto) && monto > 0 && consumoCalculadoSuministro > 0) ? parseFloat((monto / consumoCalculadoSuministro).toFixed(3)) : 0;
  }, [watchedMontoTotalRecibo, consumoCalculadoSuministro]);

  const totalCostoEstimadoEtapasConLectura = useMemo(() => (watchedLecturasEtapas || []).reduce((sum, et) => sum + (((Number(et.lecturaActual) || 0) - (Number(et.lecturaAnterior) || 0)) * precioM3CalculadoSuministro), 0), [watchedLecturasEtapas, precioM3CalculadoSuministro]);
  const totalCostoEstimadoAreasComunesConLectura = useMemo(() => (watchedLecturasAreasComunes || []).reduce((sum, ac) => ac.tieneLecturaPropia ? sum + (((Number(ac.lecturaActual) || 0) - (Number(ac.lecturaAnterior) || 0)) * precioM3CalculadoSuministro) : sum, 0), [watchedLecturasAreasComunes, precioM3CalculadoSuministro]);
  const totalCostoEstimadoGaritasConLectura = useMemo(() => (watchedLecturasGaritas || []).reduce((sum, ga) => ga.tieneLecturaPropia ? sum + (((Number(ga.lecturaActual) || 0) - (Number(ga.lecturaAnterior) || 0)) * precioM3CalculadoSuministro) : sum, 0), [watchedLecturasGaritas, precioM3CalculadoSuministro]);

  const montoRestanteParaDistribucionEquitativa = useMemo(() => (parseFloat(String(watchedMontoTotalRecibo)) || 0) - (totalCostoEstimadoEtapasConLectura + totalCostoEstimadoAreasComunesConLectura + totalCostoEstimadoGaritasConLectura), [watchedMontoTotalRecibo, totalCostoEstimadoEtapasConLectura, totalCostoEstimadoAreasComunesConLectura, totalCostoEstimadoGaritasConLectura]);
  const totalUnidadesSinLecturaParaDistribuirResto = useMemo(() => (watchedLecturasAreasComunes?.filter(ac => !ac.tieneLecturaPropia).length || 0) + (watchedLecturasGaritas?.filter(ga => !ga.tieneLecturaPropia).length || 0), [watchedLecturasAreasComunes, watchedLecturasGaritas]);
  const costoEstimadoPorUnidadSinLectura = useMemo(() => (totalUnidadesSinLecturaParaDistribuirResto > 0 && montoRestanteParaDistribucionEquitativa !== 0) ? montoRestanteParaDistribucionEquitativa / totalUnidadesSinLecturaParaDistribuirResto : 0, [montoRestanteParaDistribucionEquitativa, totalUnidadesSinLecturaParaDistribuirResto]);

  const isEffectivelyLockedForEditing = suministroToEdit.estadoSuministro === 'Emitido';

  const handleActualSubmit = async (data: SuministroAguaFormValues) => {
    setIsSubmitting(true);
    const today = new Date();
    const year = today.getFullYear();
    const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;
    const docPath = `condominios/${selectedCondominioId}/Agua/${currentYearMonth}/Suministros/${data.numeroSuministro.trim()}`;

    const mapLecturasToFirestore = (
      lecturas: (SuministroAguaFormValues['lecturasEtapas'] | SuministroAguaFormValues['lecturasAreasComunes'] | SuministroAguaFormValues['lecturasGaritas']) = [],
      defaultTipoUnidad: LecturaDetalladaFirestore['tipoUnidad'],
      selectionKeyField: 'areaComunSelectionKey' | 'garitaSelectionKey' | null
    ): LecturaDetalladaFirestore[] => (lecturas || []).map(lectura => {
      let consumoUnidad: number | null = null; let costoDirectoUnidad: number | null = null;
      const esEtapa = defaultTipoUnidad === 'etapa_medidor_general';
      const tieneLecturaPropiaFinal = esEtapa ? true : !!lectura.tieneLecturaPropia;
      let fechaLecturaActualFinal: Timestamp | null = null;
      let fechaLecturaAnteriorFinal: Timestamp | null = null;

      if (tieneLecturaPropiaFinal && lectura.lecturaActual !== undefined && lectura.lecturaActual !== null && lectura.lecturaAnterior !== undefined && lectura.lecturaAnterior !== null && !isNaN(Number(lectura.lecturaActual)) && !isNaN(Number(lectura.lecturaAnterior))) {
        const la = Number(lectura.lecturaAnterior); const lc = Number(lectura.lecturaActual);
        if (lc >= la) { consumoUnidad = lc - la; if (precioM3CalculadoSuministro > 0) costoDirectoUnidad = consumoUnidad * precioM3CalculadoSuministro; }
        if (lectura.lecturaActual !== undefined && lectura.lecturaActual !== null) fechaLecturaActualFinal = Timestamp.now();
      } else if (!tieneLecturaPropiaFinal) {
         costoDirectoUnidad = costoEstimadoPorUnidadSinLectura;
         consumoUnidad = 0;
      }
      if (lectura.fechaLecturaAnterior && isValid(lectura.fechaLecturaAnterior)) { fechaLecturaAnteriorFinal = Timestamp.fromDate(lectura.fechaLecturaAnterior); }
      let finalEtapaId: string | null = null; let finalNombreUnidad: string | null = null; let finalEtapaNombre: string | null = null;
      let finalAreaComunSelectionKey: string | null = null; let finalGaritaSelectionKey: string | null = null;

      if (esEtapa && lectura.etapaId) {
        finalEtapaId = lectura.etapaId;
        const etapaOriginal = etapasDisponibles.find(e => e.id === lectura.etapaId);
        finalNombreUnidad = etapaOriginal?.nombre || lectura.nombreUnidad || null;
        finalEtapaNombre = etapaOriginal?.nombre || null;
      } else if (selectionKeyField === 'areaComunSelectionKey' && lectura.areaComunSelectionKey) {
        finalAreaComunSelectionKey = lectura.areaComunSelectionKey;
        const parts = finalAreaComunSelectionKey.split(':');
        if (parts.length === 3) { finalEtapaId = parts[1]; finalNombreUnidad = parts[2]; const etapaOriginal = etapasDisponibles.find(e => e.id === finalEtapaId); finalEtapaNombre = etapaOriginal?.nombre || null; }
        else { finalNombreUnidad = lectura.nombreUnidad || null; }
      } else if (selectionKeyField === 'garitaSelectionKey' && lectura.garitaSelectionKey) {
        finalGaritaSelectionKey = lectura.garitaSelectionKey;
        const parts = finalGaritaSelectionKey.split(':');
        if (parts.length === 3) { finalEtapaId = parts[1]; finalNombreUnidad = parts[2]; const etapaOriginal = etapasDisponibles.find(e => e.id === finalEtapaId); finalEtapaNombre = etapaOriginal?.nombre || null; }
        else { finalNombreUnidad = lectura.nombreUnidad || null; }
      } else { finalEtapaId = lectura.etapaId || null; finalNombreUnidad = lectura.nombreUnidad || null; }

      return {
        id: lectura.id, etapaId: finalEtapaId, etapaNombre: finalEtapaNombre,
        areaComunSelectionKey: finalAreaComunSelectionKey, garitaSelectionKey: finalGaritaSelectionKey,
        tipoUnidad: defaultTipoUnidad, nombreUnidad: finalNombreUnidad,
        tieneLecturaPropia: tieneLecturaPropiaFinal,
        lecturaAnterior: (tieneLecturaPropiaFinal && typeof lectura.lecturaAnterior === 'number') ? lectura.lecturaAnterior : null,
        lecturaActual: (tieneLecturaPropiaFinal && typeof lectura.lecturaActual === 'number') ? lectura.lecturaActual : null,
        fechaLecturaAnterior: fechaLecturaAnteriorFinal, fechaLecturaActual: fechaLecturaActualFinal,
        consumoCalculado: (tieneLecturaPropiaFinal && typeof consumoUnidad === 'number') ? consumoUnidad : (tieneLecturaPropiaFinal === false ? 0 : null),
        costoDirectoCalculado: (typeof costoDirectoUnidad === 'number' && !isNaN(costoDirectoUnidad)) ? costoDirectoUnidad : null,
        distribucionCosto: esEtapa ? null : (lectura.distribucionCosto || 'porcentaje'),
        numeroUnidadesParaDistribucion: esEtapa ? null : ((lectura.distribucionCosto === 'numero_unidades' && typeof lectura.numeroUnidadesParaDistribucion === 'number') ? lectura.numeroUnidadesParaDistribucion : null),
      };
    });

    const estadoSuministroFinal: SuministroAguaDataFirestore['estadoSuministro'] = suministroToEdit.estadoSuministro === 'Emitido' ? 'Emitido' : (data.lecturaActual !== undefined && data.lecturaActual !== null) ? 'Activo' : 'Pendiente';
    const saldoAFavorNumerico = montoRestanteParaDistribucionEquitativa < -0.001 ? parseFloat(montoRestanteParaDistribucionEquitativa.toFixed(2)) : null;

    try {
      const dataToSave: Partial<SuministroAguaDataFirestore> = {
        numeroSuministroPrincipal: data.numeroSuministro.trim(), datosReciboAguaUpdatedAt: Timestamp.now(),
        lecturasEtapas: mapLecturasToFirestore(data.lecturasEtapas, 'etapa_medidor_general', null),
        lecturasAreasComunes: mapLecturasToFirestore(data.lecturasAreasComunes, 'area_comun_medidor', 'areaComunSelectionKey'),
        lecturasGaritas: mapLecturasToFirestore(data.lecturasGaritas, 'garita_medidor', 'garitaSelectionKey'),
        estadoSuministro: estadoSuministroFinal, saldoAFavor: saldoAFavorNumerico,
      };
      dataToSave.fechaReciboAgua = suministroToEdit.fechaReciboAgua || Timestamp.now();
      dataToSave.lecturaMedidorGeneralActual = data.lecturaActual; dataToSave.montoTotalReciboAgua = data.montoTotalRecibo;
      dataToSave.precioAguaM3Calculado = precioM3CalculadoSuministro; dataToSave.consumoMedidorGeneral = consumoCalculadoSuministro;
      dataToSave.lecturaMedidorGeneralAnterior = data.lecturaAnterior;
      dataToSave.fechaLecturaMedidorGeneralAnterior = data.fechaLecturaMedidorGeneralAnterior ? Timestamp.fromDate(data.fechaLecturaMedidorGeneralAnterior) : null;

      await setDoc(doc(db, docPath), dataToSave, { merge: true });
      toast({ title: "Suministro Actualizado", description: `Suministro N° ${data.numeroSuministro.trim()} actualizado.` });
      onSuccessfulEdit(); onOpenChange(false);
    } catch (error: any) {
      console.error("Error updating suministro:", error);
      toast({ title: "Error al Actualizar", description: error.message, variant: "destructive" });
    } finally { setIsSubmitting(false); setIsConfirmDialogOpen(false); }
  };

  const handleTriggerSave = () => {
    editSuministroForm.trigger().then(isValid => {
      if (isValid) { setDataForConfirmation(editSuministroForm.getValues()); setIsConfirmDialogOpen(true); }
      else {
        toast({ title: "Formulario Inválido", description: "Revisa los campos marcados.", variant: "destructive" });
        editSuministroForm.handleSubmit(() => {}, (errors) => { console.log("Errores validación edit dialog:", errors); })();
      }
    });
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onOpenChange}>
        <DialogContent className={cn("sm:max-w-2xl", "rounded-2xl", "max-h-[90vh] flex flex-col")}>
          <DialogHeader>
            <DialogTitle>Editar Suministro de Agua: {suministroToEdit.numeroSuministroPrincipal}</DialogTitle>
            <DialogDescription>Modifica los detalles del registro de suministro de agua.</DialogDescription>
          </DialogHeader>
          <FormProvider {...editSuministroForm}>
            <form onSubmit={(e) => e.preventDefault()} className="space-y-4 flex-1 overflow-y-auto p-1">
              <SuministroPrincipalFields
                consumoCalculadoSuministro={consumoCalculadoSuministro}
                precioM3CalculadoSuministro={precioM3CalculadoSuministro}
                onNumeroSuministroBlur={() => {}}
                suministroPrincipalExistsError={null}
                isLoadingSuministroCheck={false}
                isSuministroPrincipalCerrado={isEffectivelyLockedForEditing}
                isEditingExistingSuministro={true}
                initialAnteriorShouldBeLocked={isEffectivelyLockedForEditing || (suministroToEdit.lecturaMedidorGeneralAnterior !== null && suministroToEdit.lecturaMedidorGeneralAnterior !== undefined)}
              />
              {!isEffectivelyLockedForEditing && (
                <>
                  <DistribucionEtapasSection
                    selectedCondominioId={selectedCondominioId}
                    etapasLecturasFields={etapasLecturasFields}
                    appendEtapaLectura={appendEtapaLectura}
                    removeEtapaLectura={removeEtapaLectura}
                    memoizedDropdownOptionsEtapas={etapasDisponibles.map(e => ({value: e.id, label: e.nombre}))}
                    isLoadingEtapas={isLoadingEtapas}
                    precioM3CalculadoSuministro={precioM3CalculadoSuministro}
                    isEditingExistingSuministro={true}
                    isLocked={isEffectivelyLockedForEditing}
                    historialSuministrosAgua={historialSuministrosAgua}
                    currentSuministroNumero={suministroToEdit.numeroSuministroPrincipal}
                  />
                  <DistribucionAreasComunesSection
                    areasComunesFields={areasComunesFields}
                    appendAreaComun={appendAreaComun}
                    removeAreaComun={removeAreaComun}
                    memoizedDropdownOptionsAreasComunes={memoizedDropdownOptionsAreasComunes}
                    isLoadingEtapas={isLoadingEtapas}
                    precioM3CalculadoSuministro={precioM3CalculadoSuministro}
                    costoEstimadoPorUnidadSinLectura={costoEstimadoPorUnidadSinLectura}
                    isEditingExistingSuministro={true}
                    forceUnlockAllSubUnitAnteriores={true}
                    isLocked={isEffectivelyLockedForEditing}
                  />
                  <DistribucionGaritasSection
                    garitasFields={garitasFields}
                    appendGarita={appendGarita}
                    removeGarita={removeGarita}
                    memoizedDropdownOptionsGaritas={memoizedDropdownOptionsGaritas}
                    isLoadingEtapas={isLoadingEtapas}
                    precioM3CalculadoSuministro={precioM3CalculadoSuministro}
                    costoEstimadoPorUnidadSinLectura={costoEstimadoPorUnidadSinLectura}
                    isEditingExistingSuministro={true}
                    forceUnlockAllSubUnitAnteriores={true}
                    isLocked={isEffectivelyLockedForEditing}
                  />
                </>
              )}
            </form>
          </FormProvider>
          <DialogFooter className="pt-4 border-t">
            <DialogClose asChild><Button type="button" variant="outline" disabled={isSubmitting}>Cancelar</Button></DialogClose>
            <Button type="button" onClick={handleTriggerSave} disabled={isSubmitting || isEffectivelyLockedForEditing}>
              {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Guardar Cambios
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {dataForConfirmation && (
        <SuministroAguaConfirmDialog
          isOpen={isConfirmDialogOpen}
          onOpenChange={setIsConfirmDialogOpen}
          selectedCondominioNombre={selectedCondominioNombre}
          suministroDataForDialog={dataForConfirmation}
          consumoCalculadoSuministro={consumoCalculadoSuministro}
          precioM3CalculadoSuministro={precioM3CalculadoSuministro}
          etapasDisponibles={etapasDisponibles}
          onSubmitSuministroAgua={handleActualSubmit}
          isSubmittingSuministro={isSubmitting}
        />
      )}
    </>
  );
};
export default EditSuministroAguaDialog;
