
"use client";

import type React from 'react';
import { FormProvider, type UseFormReturn, type UseFieldArrayReturn } from 'react-hook-form';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { AlertTriangle, Save, Loader2 } from "lucide-react";
import SuministroPrincipalFields from './SuministroPrincipalFields';
import DistribucionEtapasSection from './DistribucionEtapasSection';
import DistribucionAreasComunesSection from './DistribucionAreasComunesSection';
import DistribucionGaritasSection from './DistribucionGaritasSection';
import type { SuministroAguaFormValues, EtapaConDetallesInfo, SuministroAguaDataFirestore } from '@/app/(authenticated)/facturacion-individual/page';
import type { CondominioDisplayData } from '@/contexts/CondominioContext';

interface FormularioSuministroAguaProps {
  selectedCondominio: CondominioDisplayData | null;
  suministroAguaForm: UseFormReturn<SuministroAguaFormValues>;
  historialSuministrosAgua: SuministroAguaDataFirestore[]; // Nueva prop
  
  etapasLecturasFields: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasEtapas", "id">['fields'];
  appendEtapaLectura: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasEtapas", "id">['append'];
  removeEtapaLectura: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasEtapas", "id">['remove'];
  memoizedDropdownOptionsEtapas: { value: string; label: string; }[];
  isLoadingEtapas: boolean;

  areasComunesFields: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasAreasComunes", "id">['fields'];
  appendAreaComun: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasAreasComunes", "id">['append'];
  removeAreaComun: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasAreasComunes", "id">['remove'];
  memoizedDropdownOptionsAreasComunes: { value: string; label: string; }[];

  garitasFields: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasGaritas", "id">['fields'];
  appendGarita: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasGaritas", "id">['append'];
  removeGarita: UseFieldArrayReturn<SuministroAguaFormValues, "lecturasGaritas", "id">['remove'];
  memoizedDropdownOptionsGaritas: { value: string; label: string; }[];

  consumoCalculadoSuministro: number;
  precioM3CalculadoSuministro: number;
  costoEstimadoPorUnidadSinLectura: number;

  handleTriggerSuministroSave: () => void;
  isSubmittingSuministro: boolean;
  onNumeroSuministroBlur: (numero: string) => void; 
  suministroPrincipalExistsError: string | null; 
  isLoadingSuministroCheck: boolean; 
  isSuministroPrincipalCerrado: boolean;
  isEditingExistingSuministro: boolean; 
  initialAnteriorShouldBeLocked: boolean; 
  forceUnlockAllSubUnitAnteriores: boolean; 
}

const FormularioSuministroAgua: React.FC<FormularioSuministroAguaProps> = ({
  selectedCondominio,
  suministroAguaForm,
  historialSuministrosAgua, // Recibir historial
  etapasLecturasFields, appendEtapaLectura, removeEtapaLectura, memoizedDropdownOptionsEtapas, isLoadingEtapas,
  areasComunesFields, appendAreaComun, removeAreaComun, memoizedDropdownOptionsAreasComunes,
  garitasFields, appendGarita, removeGarita, memoizedDropdownOptionsGaritas,
  consumoCalculadoSuministro, precioM3CalculadoSuministro, costoEstimadoPorUnidadSinLectura,
  handleTriggerSuministroSave, isSubmittingSuministro,
  onNumeroSuministroBlur, 
  suministroPrincipalExistsError, 
  isLoadingSuministroCheck,
  isSuministroPrincipalCerrado,
  isEditingExistingSuministro, 
  initialAnteriorShouldBeLocked, 
  forceUnlockAllSubUnitAnteriores,
}) => {

  const {
    numeroSuministro,
    lecturaAnterior,
    lecturaActual,
    montoTotalRecibo,
    isEditingExistingSuministro: formIsEditingFlag, 
  } = suministroAguaForm.getValues();

  const arePrincipalFieldsPopulated =
    Boolean(numeroSuministro && numeroSuministro.trim()) &&
    (typeof lecturaAnterior === 'number' && !isNaN(lecturaAnterior)) &&
    (typeof lecturaActual === 'number' && !isNaN(lecturaActual)) &&
    (typeof montoTotalRecibo === 'number' && !isNaN(montoTotalRecibo) && montoTotalRecibo > 0);


  const isPrincipalSectionActiveForSave =
    !isLoadingSuministroCheck &&
    !isSuministroPrincipalCerrado;

  const isButtonDisabled =
    isSubmittingSuministro ||
    !selectedCondominio ||
    !suministroAguaForm.formState.isValid ||
    (isPrincipalSectionActiveForSave && !arePrincipalFieldsPopulated) ||
    (!!suministroPrincipalExistsError && !formIsEditingFlag) ||
    isLoadingSuministroCheck;

  return (
    <FormProvider {...suministroAguaForm}>
      <form onSubmit={(e) => e.preventDefault()} className="w-full max-w-5xl space-y-4">
        <Card className="shadow-lg rounded-2xl" id="form-suministro-agua-card">
          <CardHeader className="p-4">
            <CardTitle className="text-lg">Registrar Datos del Recibo de Agua del Condominio (Mes Actual)</CardTitle>
            <CardDescription className="text-sm">
              Ingresa los detalles del último recibo de agua del condominio ({selectedCondominio?.nombre || "N/A"}) para calcular el costo por m³.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4">
            {!selectedCondominio ? (
              <div className="flex flex-col items-center text-center gap-3 py-6">
                <AlertTriangle className="h-10 w-10 text-amber-500" />
                <p className="text-md font-semibold">No has seleccionado un condominio</p>
              </div>
            ) : (
              <SuministroPrincipalFields
                consumoCalculadoSuministro={consumoCalculadoSuministro}
                precioM3CalculadoSuministro={precioM3CalculadoSuministro}
                onNumeroSuministroBlur={onNumeroSuministroBlur} 
                suministroPrincipalExistsError={suministroPrincipalExistsError} 
                isLoadingSuministroCheck={isLoadingSuministroCheck}
                isSuministroPrincipalCerrado={isSuministroPrincipalCerrado}
                isEditingExistingSuministro={isEditingExistingSuministro} 
                initialAnteriorShouldBeLocked={initialAnteriorShouldBeLocked}
              />
            )}
          </CardContent>
        </Card>

        {selectedCondominio && !isSuministroPrincipalCerrado && (
          <Card className="shadow-lg rounded-2xl">
            <CardHeader className="p-4">
              <CardTitle className="text-base">Distribución de Agua (Opcional)</CardTitle>
              <CardDescription className="text-xs">
                Si el condominio tiene medidores generales para etapas, áreas comunes o garitas, puedes registrar sus consumos aquí para prorratear parte del costo del recibo principal.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 space-y-4">
              <DistribucionEtapasSection
                etapasLecturasFields={etapasLecturasFields}
                appendEtapaLectura={appendEtapaLectura}
                removeEtapaLectura={removeEtapaLectura}
                memoizedDropdownOptionsEtapas={memoizedDropdownOptionsEtapas}
                isLoadingEtapas={isLoadingEtapas}
                precioM3CalculadoSuministro={precioM3CalculadoSuministro}
                isEditingExistingSuministro={isEditingExistingSuministro}
                forceUnlockAllSubUnitAnteriores={forceUnlockAllSubUnitAnteriores} 
                isLocked={isSuministroPrincipalCerrado}
                historialSuministrosAgua={historialSuministrosAgua} // Pasar historial
                currentSuministroNumero={suministroAguaForm.watch("numeroSuministro")} // Pasar número de suministro actual
              />
              <DistribucionAreasComunesSection
                areasComunesFields={areasComunesFields}
                appendAreaComun={appendAreaComun}
                removeAreaComun={removeAreaComun}
                memoizedDropdownOptionsAreasComunes={memoizedDropdownOptionsAreasComunes}
                isLoadingEtapas={isLoadingEtapas}
                precioM3CalculadoSuministro={precioM3CalculadoSuministro}
                costoEstimadoPorUnidadSinLectura={costoEstimadoPorUnidadSinLectura}
                isEditingExistingSuministro={isEditingExistingSuministro}
                forceUnlockAllSubUnitAnteriores={forceUnlockAllSubUnitAnteriores}
                isLocked={isSuministroPrincipalCerrado}
              />
              <DistribucionGaritasSection
                garitasFields={garitasFields}
                appendGarita={appendGarita}
                removeGarita={removeGarita}
                memoizedDropdownOptionsGaritas={memoizedDropdownOptionsGaritas}
                isLoadingEtapas={isLoadingEtapas}
                precioM3CalculadoSuministro={precioM3CalculadoSuministro}
                costoEstimadoPorUnidadSinLectura={costoEstimadoPorUnidadSinLectura}
                isEditingExistingSuministro={isEditingExistingSuministro}
                forceUnlockAllSubUnitAnteriores={forceUnlockAllSubUnitAnteriores}
                isLocked={isSuministroPrincipalCerrado}
              />
              <p className="text-xs text-muted-foreground mt-4 text-center">
                El costo de áreas/garitas sin medidor propio se distribuirá entre las unidades finales según la configuración de "Distribuir Costo por".
                El monto exacto dependerá del costo total no asignado del condominio y las configuraciones de distribución para cada una.
              </p>
            </CardContent>
          </Card>
        )}

        {selectedCondominio && (
          <div className="pt-2">
            <Button
              type="button"
              onClick={handleTriggerSuministroSave}
              className="w-full sm:w-auto rounded-xl"
              disabled={isButtonDisabled}
            >
              {isLoadingSuministroCheck ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : isSubmittingSuministro ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              {isLoadingSuministroCheck ? "Verificando..." : isSubmittingSuministro ? "Guardando..." : "Guardar Datos del Recibo de Agua"}
            </Button>
          </div>
        )}
      </form>
    </FormProvider>
  );
};

export default FormularioSuministroAgua;
    


