
"use client";

import type React from 'react';
import { FormProvider, type UseFormReturn } from "react-hook-form";
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { AlertTriangle, Building, PlusCircle, Loader2 } from "lucide-react";
import ConceptoNombreTipoFields from '@/components/facturacion-individual/ConceptoNombreTipoFields';
import ConceptoAlcanceFields from '@/components/facturacion-individual/ConceptoAlcanceFields';
import ConceptoMontoFields from '@/components/facturacion-individual/ConceptoMontoFields';
import ConceptoFrecuenciaFields from '@/components/facturacion-individual/ConceptoFrecuenciaFields';
import type { ConceptoGastoFormValues, TorreInfo, SuministroActivo, EtapaConDetallesInfo } from '@/app/(authenticated)/facturacion-individual/page'; // Added SuministroActivo & EtapaConDetallesInfo
import type { CondominioDisplayData } from '@/contexts/CondominioContext'; // For selectedCondominio prop
import type { UserRoleType } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';

interface FormularioConceptoGeneralProps {
  selectedCondominio: CondominioDisplayData | null;
  role: UserRoleType;
  formKey: number;
  methodsCreate: UseFormReturn<ConceptoGastoFormValues>;
  etapasDisponibles: EtapaConDetallesInfo[]; // Updated to EtapaConDetallesInfo
  torresDisponibles: TorreInfo[];
  isLoadingEtapas: boolean;
  isLoadingTorres: boolean;
  proximaFechaEmisionEstimada: string | null;
  isLoadingBillingDayConfig: boolean;
  onSubmitConcepto: (data: ConceptoGastoFormValues) => Promise<void>;
  isNombreTipoSectionValid: boolean;
  enableAlcanceSection: boolean;
  isAlcanceSelectionValid: boolean;
  enableMontoSection: boolean;
  isMontoGastoValid: boolean;
  isNumeroDeptosValid: boolean;
  enableFrecuenciaSection: boolean;
  isSubmitEnabled: boolean;
  suministrosAguaDisponibles: SuministroActivo[]; 
  isLoadingSuministrosAgua: boolean; 
  // logic: any; // Prop para pasar el hook completo, puede ser más específico si se prefiere -> Removido
}

const FormularioConceptoGeneral: React.FC<FormularioConceptoGeneralProps> = ({
  selectedCondominio,
  role,
  formKey,
  methodsCreate,
  etapasDisponibles,
  torresDisponibles,
  isLoadingEtapas,
  isLoadingTorres,
  proximaFechaEmisionEstimada,
  isLoadingBillingDayConfig,
  onSubmitConcepto,
  isNombreTipoSectionValid,
  enableAlcanceSection,
  isAlcanceSelectionValid,
  enableMontoSection,
  isMontoGastoValid,
  isNumeroDeptosValid,
  enableFrecuenciaSection,
  isSubmitEnabled,
  suministrosAguaDisponibles, 
  isLoadingSuministrosAgua, 
  // logic, // Removido
}) => {
  return (
    <Card className="shadow-lg w-full max-w-5xl rounded-2xl">
      <CardHeader className="p-4">
        <CardTitle className="text-lg">Crear Nuevo Concepto de Gasto General</CardTitle>
        <CardDescription className="text-sm">
          Define los detalles para un nuevo concepto de gasto aplicable al condominio, etapa o torre.
          Los conceptos creados se guardarán en Firestore para el mes actual.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-4">
        {!selectedCondominio ? (
          <div className="flex flex-col items-center text-center gap-3 py-6">
            <AlertTriangle className="h-10 w-10 text-amber-500" />
            <p className="text-md font-semibold">No has seleccionado un condominio</p>
            <p className="text-sm text-muted-foreground px-4">
              Para usar esta función, primero selecciona un condominio activo desde el panel de gestión.
              {role === 'gerente' && " Puedes crear uno nuevo si aún no existe."}
            </p>
            {role === 'gerente' && (
              <Link href="/condominio" passHref>
                <Button variant="outline" className="rounded-xl text-sm px-3 py-1.5 h-auto">
                  <Building className="mr-1.5 h-3.5 w-3.5" /> Ir a Gestión de Condominios
                </Button>
              </Link>
            )}
          </div>
        ) : (
          <FormProvider {...methodsCreate}>
            <Form {...methodsCreate}>
              <form key={formKey} onSubmit={methodsCreate.handleSubmit(onSubmitConcepto)} className="space-y-4">
                <div className={cn("transition-opacity duration-300", isNombreTipoSectionValid ? "opacity-100" : "opacity-60")}>
                  <ConceptoNombreTipoFields
                    suministrosAguaDisponibles={suministrosAguaDisponibles}
                    isLoadingSuministrosAgua={isLoadingSuministrosAgua}
                    etapasDisponibles={etapasDisponibles} 
                    isLoadingEtapas={isLoadingEtapas}   
                  />
                </div>

                {enableAlcanceSection && (
                  <div className={cn("transition-opacity duration-300", isAlcanceSelectionValid ? "opacity-100" : "opacity-60")}>
                    <ConceptoAlcanceFields
                      etapasDisponibles={etapasDisponibles}
                      torresDisponibles={torresDisponibles}
                      isLoadingEtapas={isLoadingEtapas}
                      isLoadingTorres={isLoadingTorres}
                      condominioNombre={selectedCondominio.nombre}
                    />
                  </div>
                )}

                {enableMontoSection && (
                  <div className={cn("transition-opacity duration-300", isMontoGastoValid && isNumeroDeptosValid ? "opacity-100" : "opacity-60")}>
                    <ConceptoMontoFields />
                  </div>
                )}

                {enableFrecuenciaSection && (
                  <ConceptoFrecuenciaFields
                    proximaFechaEmisionEstimada={proximaFechaEmisionEstimada}
                    isLoadingBillingDayConfig={isLoadingBillingDayConfig}
                  />
                )}

                <Button type="submit" className="w-full sm:w-auto rounded-xl text-sm px-3 py-1.5 h-auto" disabled={!isSubmitEnabled || methodsCreate.formState.isSubmitting}>
                  {methodsCreate.formState.isSubmitting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <PlusCircle className="mr-1.5 h-3.5 w-3.5" />}
                  Crear Concepto
                </Button>
              </form>
            </Form>
          </FormProvider>
        )}
      </CardContent>
    </Card>
  );
};

export default FormularioConceptoGeneral;
    