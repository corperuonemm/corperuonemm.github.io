
"use client";
import React, { useState } from 'react'; 
import Link from 'next/link';
import { FileText, AlertTriangle, Building, Loader2, PlusCircle, Edit, Trash2 as TrashIcon, ShieldAlert, Droplets } from "lucide-react"; // Added Droplets
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button, buttonVariants } from '@/components/ui/button';
import { FormProvider } from "react-hook-form";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label"; // Keep Label
import { Switch } from "@/components/ui/switch"; // Added Switch
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription as AlertDialogPrimDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from '@/lib/utils';
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";

import ConceptoNombreTipoFields from '@/components/facturacion-individual/ConceptoNombreTipoFields';
import ConceptoAlcanceFields from '@/components/facturacion-individual/ConceptoAlcanceFields';
import ConceptoMontoFields from '@/components/facturacion-individual/ConceptoMontoFields';
import ConceptoFrecuenciaFields from '@/components/facturacion-individual/ConceptoFrecuenciaFields';
import HistorialConceptosTable from '@/components/facturacion-individual/HistorialConceptosTable';
import EditConceptoDialog from '@/components/facturacion-individual/EditConceptoDialog';

import { useFacturacionIndividualLogic, type ConceptoHistorialItem, type ConceptoGastoFormValues } from '@/hooks/useFacturacionIndividualLogic';


export type { ConceptoGastoFormValues, ConceptoHistorialItem, EtapaInfo, TorreInfo } from '@/hooks/useFacturacionIndividualLogic';

export default function FacturacionIndividualPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  const [formKey, setFormKey] = useState(Date.now()); 
  const [modoFacturacion, setModoFacturacion] = useState<'general' | 'agua'>('general');


  const {
    methodsCreate,
    methodsEdit,
    historialConceptos,
    isLoadingConceptos,
    etapasDisponibles,
    torresDisponibles,
    isLoadingEtapas,
    isLoadingTorres,
    isDeleteDialogOpen,
    setIsDeleteDialogOpen,
    conceptoAEliminar,
    deleteConfirmInput,
    setDeleteConfirmInput,
    isDeleting,
    isEditDialogOpen,
    setIsEditDialogOpen,
    conceptoToEdit,
    billingDayConfig,
    isLoadingBillingDayConfig,
    proximaFechaEmisionEstimada,
    onSubmitConcepto,
    onSubmitEditConcepto,
    handleEditConcepto,
    handleOpenDeleteDialog,
    confirmDeleteConcepto,
    fetchEtapasForDialog,
    fetchTorresForDialog,
  } = useFacturacionIndividualLogic(setFormKey); 

  const watchedConceptoGeneral = methodsCreate.watch("conceptoGeneral");
  const watchedTipoConcepto = methodsCreate.watch("tipoConcepto");
  const watchedTipoPersonalizado = methodsCreate.watch("tipoConceptoPersonalizado");
  const watchedNumeroSuministro = methodsCreate.watch("numeroSuministro");
  const watchedAplicableA = methodsCreate.watch("aplicableA");
  const watchedEtapaId = methodsCreate.watch("etapaSeleccionadaId");
  const watchedTorreId = methodsCreate.watch("torreSeleccionadaId");
  const watchedMontoGasto = methodsCreate.watch("montoGasto");
  const watchedFrecuencia = methodsCreate.watch("frecuencia");

  const isNombreTipoSectionValid =
    !!(watchedConceptoGeneral && watchedConceptoGeneral.trim().length >= 3 && watchedTipoConcepto) &&
    (watchedTipoConcepto !== 'otros' || (!!watchedTipoPersonalizado && watchedTipoPersonalizado.trim().length > 0)) &&
    (watchedTipoConcepto !== 'suministro' || (!!watchedNumeroSuministro && watchedNumeroSuministro.trim().length > 0));

  const enableAlcanceSection = isNombreTipoSectionValid;

  const isAlcanceSelectionValid =
    (watchedAplicableA === 'condominio') ||
    (watchedAplicableA === 'etapa' && !!watchedEtapaId) ||
    (watchedAplicableA === 'torre' && !!watchedEtapaId && !!watchedTorreId);

  const enableMontoSection = enableAlcanceSection && isAlcanceSelectionValid;

  const isMontoGastoValid = typeof watchedMontoGasto === 'number' && !isNaN(watchedMontoGasto) && watchedMontoGasto >= 0;

  const enableFrecuenciaSection = enableMontoSection && isMontoGastoValid;

  const isSubmitEnabled = enableFrecuenciaSection && !!watchedFrecuencia && methodsCreate.formState.isValid;


  if (isLoadingCondominio) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Cargando información del condominio...</p>
      </div>
    );
  }

  return (
    <ProtectedRouteClient allowedRoles={['gerente', 'supervisor', 'administrador']}>
      <div className="flex flex-col gap-5 items-center">
        <div className="bg-secondary p-3 rounded-2xl shadow-md w-full max-w-5xl">
          <div className="flex items-center gap-2">
            <FileText className="h-6 w-6 text-primary" />
            <h1 className="text-xl font-bold text-foreground">
              Facturación Individual y Conceptos de Gasto
            </h1>
          </div>
        </div>

        <Card className="shadow-lg w-full max-w-5xl rounded-2xl">
            <CardHeader className="p-4">
                <CardTitle className="text-lg">Seleccionar Tipo de Registro</CardTitle>
                <CardDescription className="text-sm">
                Elige si deseas registrar un concepto de gasto general o un suministro de agua.
                </CardDescription>
            </CardHeader>
            <CardContent className="p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div 
                        className={cn(
                            "flex items-center space-x-3 p-3 border rounded-2xl hover:bg-muted/30 cursor-pointer transition-all",
                            modoFacturacion === 'general' ? "border-primary ring-2 ring-primary" : "border-border"
                        )}
                        onClick={() => setModoFacturacion('general')}
                        tabIndex={0}
                        role="radio"
                        aria-checked={modoFacturacion === 'general'}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setModoFacturacion('general'); }}
                    >
                        <Switch
                            id="modo-general-switch"
                            checked={modoFacturacion === 'general'}
                            onCheckedChange={() => setModoFacturacion('general')}
                            aria-labelledby="label-modo-general"
                        />
                        <Label htmlFor="modo-general-switch" id="label-modo-general" className="flex items-center gap-2 cursor-pointer text-sm font-medium flex-1">
                            <FileText className="h-5 w-5 text-primary"/> Concepto General
                        </Label>
                    </div>

                    <div 
                        className={cn(
                            "flex items-center space-x-3 p-3 border rounded-2xl hover:bg-muted/30 cursor-pointer transition-all",
                            modoFacturacion === 'agua' ? "border-primary ring-2 ring-primary" : "border-border"
                        )}
                        onClick={() => setModoFacturacion('agua')}
                        tabIndex={0}
                        role="radio"
                        aria-checked={modoFacturacion === 'agua'}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setModoFacturacion('agua'); }}
                    >
                        <Switch
                            id="modo-agua-switch"
                            checked={modoFacturacion === 'agua'}
                            onCheckedChange={() => setModoFacturacion('agua')}
                            aria-labelledby="label-modo-agua"
                        />
                        <Label htmlFor="modo-agua-switch" id="label-modo-agua" className="flex items-center gap-2 cursor-pointer text-sm font-medium flex-1">
                            <Droplets className="h-5 w-5 text-blue-500"/> Suministro de Agua
                        </Label>
                    </div>
                </div>
            </CardContent>
        </Card>


        {modoFacturacion === 'general' && (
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
                        <Button variant="outline" className="rounded-md text-sm px-3 py-1.5 h-auto">
                        <Building className="mr-1.5 h-3.5 w-3.5" /> Ir a Gestión de Condominios
                        </Button>
                    </Link>
                    )}
                </div>
                ) : (
                <FormProvider {...methodsCreate}>
                    <Form {...methodsCreate} key={formKey}> 
                    <form key="create-concepto-form" onSubmit={methodsCreate.handleSubmit(onSubmitConcepto)} className="space-y-4"> 

                        <fieldset key="fieldset-nombre-tipo" className={cn("space-y-3 transition-opacity duration-300", { "opacity-100 pointer-events-auto": true, "opacity-50 pointer-events-none": false })}>
                        <ConceptoNombreTipoFields />
                        </fieldset>

                        <fieldset key="fieldset-alcance" className={cn("space-y-3 transition-opacity duration-300", { "opacity-100 pointer-events-auto": enableAlcanceSection, "opacity-50 pointer-events-none": !enableAlcanceSection })} disabled={!enableAlcanceSection}>
                        <ConceptoAlcanceFields
                            etapasDisponibles={etapasDisponibles}
                            torresDisponibles={torresDisponibles}
                            isLoadingEtapas={isLoadingEtapas}
                            isLoadingTorres={isLoadingTorres}
                            condominioNombre={selectedCondominio.nombre}
                        />
                        </fieldset>

                        <fieldset key="fieldset-monto" className={cn("space-y-3 transition-opacity duration-300", { "opacity-100 pointer-events-auto": enableMontoSection, "opacity-50 pointer-events-none": !enableMontoSection })} disabled={!enableMontoSection}>
                        <ConceptoMontoFields />
                        </fieldset>

                        <fieldset key="fieldset-frecuencia" className={cn("space-y-3 transition-opacity duration-300", { "opacity-100 pointer-events-auto": enableFrecuenciaSection, "opacity-50 pointer-events-none": !enableFrecuenciaSection })} disabled={!enableFrecuenciaSection}>
                        <ConceptoFrecuenciaFields
                            proximaFechaEmisionEstimada={proximaFechaEmisionEstimada}
                            isLoadingBillingDayConfig={isLoadingBillingDayConfig}
                        />
                        </fieldset>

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
        )}

        {modoFacturacion === 'agua' && (
            <Card className="shadow-lg w-full max-w-5xl rounded-2xl">
                 <CardHeader className="p-4">
                    <CardTitle className="text-lg">Registro de Suministro de Agua</CardTitle>
                    <CardDescription className="text-sm">
                        Esta sección está en construcción. Próximamente podrás registrar y gestionar los suministros de agua aquí.
                    </CardDescription>
                </CardHeader>
                <CardContent className="p-4">
                    <div className="flex flex-col items-center justify-center min-h-[200px] border-2 border-dashed border-muted-foreground/30 rounded-lg bg-muted/20">
                        <Loader2 className="h-10 w-10 text-primary animate-spin mb-3" />
                        <p className="text-muted-foreground">Funcionalidad en construcción...</p>
                    </div>
                </CardContent>
            </Card>
        )}

        {selectedCondominio && (
          <HistorialConceptosTable
            conceptos={historialConceptos}
            condominioNombre={selectedCondominio?.nombre}
            isLoadingConceptos={isLoadingConceptos}
            onEdit={handleEditConcepto}
            onDelete={handleOpenDeleteDialog}
          />
        )}

        {conceptoToEdit && selectedCondominio && (
          <EditConceptoDialog
              isOpen={isEditDialogOpen}
              onOpenChange={setIsEditDialogOpen}
              editForm={methodsEdit}
              onSubmitEdit={onSubmitEditConcepto}
              conceptoToEdit={conceptoToEdit as ConceptoHistorialItem}
              etapasDisponibles={etapasDisponibles}
              torresDisponibles={torresDisponibles}
              isLoadingEtapas={isLoadingEtapas}
              isLoadingTorres={isLoadingTorres}
              condominioNombre={selectedCondominio.nombre}
              fetchEtapasParaDialog={fetchEtapasForDialog}
              fetchTorresParaDialog={fetchTorresForDialog}
              proximaFechaEmisionEstimada={proximaFechaEmisionEstimada}
              isLoadingBillingDayConfig={isLoadingBillingDayConfig}
          />
        )}

        <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2">
                  <ShieldAlert className="h-6 w-6 text-destructive"/>
                  ¿Confirmar Eliminación de Concepto?
              </AlertDialogTitle>
              <AlertDialogPrimDescription asChild>
                <div className="text-justify space-y-2">
                  <div>
                    Estás a punto de eliminar el concepto <strong className="text-foreground">{conceptoAEliminar?.nombre}</strong>.
                    Esta acción <strong className="text-destructive">no se puede deshacer</strong>.
                  </div>
                  <div>
                    Para confirmar esta acción, por favor escribe la palabra <strong className="text-foreground">eliminar</strong> en el campo de abajo.
                  </div>
                </div>
              </AlertDialogPrimDescription>
            </AlertDialogHeader>
            <div className="py-2">
              <Label htmlFor="delete-confirm-input" className="sr-only">Confirmar eliminación escribiendo "eliminar"</Label>
              <Input
                id="delete-confirm-input"
                placeholder='Escribe "eliminar" aquí'
                value={deleteConfirmInput}
                onChange={(e) => setDeleteConfirmInput(e.target.value)}
                disabled={isDeleting}
                className="border-destructive focus:ring-destructive/50"
              />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => setIsDeleteDialogOpen(false)} disabled={isDeleting}>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                onClick={confirmDeleteConcepto}
                disabled={deleteConfirmInput.toLowerCase() !== "eliminar" || isDeleting}
                className={buttonVariants({ variant: "destructive" })}
              >
                {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <TrashIcon className="mr-2 h-4 w-4" />}
                Eliminar Concepto
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </ProtectedRouteClient>
  );
}
