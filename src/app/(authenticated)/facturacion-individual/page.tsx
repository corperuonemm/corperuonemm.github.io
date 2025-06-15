
"use client";
import React from 'react'; // Removed unused useState, useEffect, useCallback, useMemo
import Link from 'next/link';
import { FileText, AlertTriangle, Building, Loader2, PlusCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button, buttonVariants } from '@/components/ui/button';
import { FormProvider } from "react-hook-form"; // FormProvider is from react-hook-form
import { Form } from "@/components/ui/form"; // Form is from shadcn
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
// import { zodResolver } from "@hookform/resolvers/zod"; // Moved to hook
// import * as z from "zod"; // Moved to hook
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
// import { useToast } from '@/hooks/use-toast'; // Used within the hook
// import { db } from '@/lib/firebase'; // Used within the hook
// import { collection, getDocs, query as firestoreQuery, doc, addDoc, Timestamp, orderBy, deleteDoc, updateDoc, getDoc } from 'firebase/firestore'; // Used within hook
// import { format, addMonths, isPast, getDate as dfnsGetDate } from 'date-fns'; // Used within hook
// import { es } from 'date-fns/locale'; // Used within hook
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
import { ShieldAlert, Trash2 as TrashIcon, Edit as EditIcon } from "lucide-react";

import ConceptoNombreTipoFields from '@/components/facturacion-individual/ConceptoNombreTipoFields';
import ConceptoAlcanceFields from '@/components/facturacion-individual/ConceptoAlcanceFields';
import ConceptoMontoFields from '@/components/facturacion-individual/ConceptoMontoFields';
import ConceptoFrecuenciaFields from '@/components/facturacion-individual/ConceptoFrecuenciaFields';
import HistorialConceptosTable from '@/components/facturacion-individual/HistorialConceptosTable';
import EditConceptoDialog from '@/components/facturacion-individual/EditConceptoDialog';

import { useFacturacionIndividualLogic, type ConceptoHistorialItem } from '@/hooks/useFacturacionIndividualLogic'; // Import the custom hook and type


export default function FacturacionIndividualPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();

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
  } = useFacturacionIndividualLogic();


  if (isLoadingCondominio) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Cargando información del condominio...</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 items-center"> {/* Reduced gap */}
      <div className="bg-secondary p-3 rounded-2xl shadow-md w-full max-w-5xl"> {/* Reduced padding */}
        <div className="flex items-center gap-2"> {/* Reduced gap */}
          <FileText className="h-6 w-6 text-primary" /> {/* Slightly smaller icon */}
          <h1 className="text-xl font-bold text-foreground"> {/* Slightly smaller title */}
            Facturación Individual y Conceptos de Gasto
          </h1>
        </div>
      </div>

      <Card className="shadow-lg w-full max-w-5xl rounded-2xl">
        <CardHeader className="p-4"> {/* Reduced padding */}
          <CardTitle className="text-lg">Crear Nuevo Concepto de Gasto</CardTitle> {/* Slightly smaller title */}
          <CardDescription className="text-sm"> {/* Ensure text-sm for consistency */}
            Define los detalles para un nuevo concepto de gasto aplicable al condominio, etapa o torre.
            Los conceptos creados se guardarán en Firestore para el mes actual.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4"> {/* Reduced padding */}
          {!selectedCondominio ? (
            <div className="flex flex-col items-center text-center gap-3 py-6"> {/* Reduced gap and padding */}
              <AlertTriangle className="h-10 w-10 text-amber-500" /> {/* Slightly smaller icon */}
              <p className="text-md font-semibold">No has seleccionado un condominio</p> {/* Slightly smaller text */}
              <p className="text-sm text-muted-foreground px-4"> {/* Slightly smaller text */}
                Para usar esta función, primero selecciona un condominio activo desde el panel de gestión.
                {role === 'manager' && " Puedes crear uno nuevo si aún no existe."}
              </p>
              {role === 'manager' && (
                <Link href="/condominio" passHref>
                  <Button variant="outline" className="rounded-md text-sm px-3 py-1.5 h-auto"> {/* Smaller button */}
                    <Building className="mr-1.5 h-3.5 w-3.5" /> Ir a Gestión de Condominios
                  </Button>
                </Link>
              )}
            </div>
          ) : (
            <FormProvider {...methodsCreate}>
              <Form {...methodsCreate}>
                <form onSubmit={methodsCreate.handleSubmit(onSubmitConcepto)} className="space-y-4"> {/* Reduced space-y */}
                  <div className="space-y-3"> {/* Reduced space-y */}
                    <ConceptoNombreTipoFields />
                    <ConceptoAlcanceFields
                      etapasDisponibles={etapasDisponibles}
                      torresDisponibles={torresDisponibles}
                      isLoadingEtapas={isLoadingEtapas}
                      isLoadingTorres={isLoadingTorres}
                      condominioNombre={selectedCondominio.nombre}
                    />
                    <ConceptoMontoFields />
                    <ConceptoFrecuenciaFields
                        proximaFechaEmisionEstimada={proximaFechaEmisionEstimada}
                        isLoadingBillingDayConfig={isLoadingBillingDayConfig}
                    />
                  </div>
                  <Button type="submit" className="w-full sm:w-auto rounded-xl text-sm px-3 py-1.5 h-auto" disabled={methodsCreate.formState.isSubmitting}> {/* Smaller button */}
                    {methodsCreate.formState.isSubmitting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <PlusCircle className="mr-1.5 h-3.5 w-3.5" />}
                    Crear Concepto
                  </Button>
                </form>
              </Form>
            </FormProvider>
          )}
        </CardContent>
      </Card>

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
            conceptoToEdit={conceptoToEdit as ConceptoHistorialItem} // Type assertion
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
  );
}
