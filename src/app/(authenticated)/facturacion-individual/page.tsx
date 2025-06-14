
"use client";
import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { FileText, AlertTriangle, Building, Loader2, PlusCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
import { Form } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import { collection, getDocs, query as firestoreQuery, doc, addDoc, Timestamp, orderBy } from 'firebase/firestore';

// Import new smaller form field components
import ConceptoNombreTipoFields from '@/components/facturacion-individual/ConceptoNombreTipoFields';
import ConceptoAlcanceFields from '@/components/facturacion-individual/ConceptoAlcanceFields';
import ConceptoFrecuenciaFields from '@/components/facturacion-individual/ConceptoFrecuenciaFields';

import HistorialConceptosTable from '@/components/facturacion-individual/HistorialConceptosTable';
import type { EtapaData } from '@/app/(authenticated)/condominio/[nombre]/etapas/page';
import type { TorreData } from '@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/page';

export const conceptoGastoSchema = z.object({
  conceptoGeneral: z.string().min(3, "El concepto debe tener al menos 3 caracteres.").max(100, "Máximo 100 caracteres."),
  tipoConcepto: z.enum(["suministro", "cuota", "otros"], {
    required_error: "Debes seleccionar un tipo de concepto.",
  }),
  tipoConceptoPersonalizado: z.string().max(50, "El tipo personalizado no debe exceder los 50 caracteres.").optional().or(z.literal('')),
  aplicableA: z.enum(["condominio", "etapa", "torre"], {
    required_error: "Debes seleccionar a quién aplica el concepto.",
  }),
  etapaSeleccionadaId: z.string().optional(),
  torreSeleccionadaId: z.string().optional(),
  frecuencia: z.enum(["eliminar_al_facturar", "renovar_mensual"], {
    required_error: "Debes seleccionar la frecuencia.",
  }),
}).refine(data => {
  if (data.aplicableA === 'etapa' && !data.etapaSeleccionadaId) return false;
  return true;
}, { message: "Debes seleccionar una etapa si aplicas a 'Etapa Específica'.", path: ["etapaSeleccionadaId"] })
.refine(data => {
  if (data.aplicableA === 'torre' && (!data.etapaSeleccionadaId || !data.torreSeleccionadaId)) return false;
  return true;
}, { message: "Debes seleccionar una etapa y una torre si aplicas a 'Torre Específica'.", path: ["torreSeleccionadaId"] })
.refine(data => {
    if (data.tipoConcepto === 'otros' && (!data.tipoConceptoPersonalizado || data.tipoConceptoPersonalizado.trim() === "")) {
        return false;
    }
    return true;
}, {
    message: "Si seleccionas 'Otros', debes especificar el tipo de concepto personalizado.",
    path: ["tipoConceptoPersonalizado"],
});

export type ConceptoGastoFormValues = z.infer<typeof conceptoGastoSchema>;

export interface ConceptoHistorialItem extends ConceptoGastoFormValues {
  id: string; // Firestore document ID
  fechaCreacion: Timestamp; // Firestore Timestamp
  condominioIdAplicable: string;
  nombreCondominioAplicable: string;
  nombreEtapaAplicable?: string;
  nombreTorreAplicable?: string;
  estado: 'pendiente' | 'activo' | 'facturado';
}

export interface EtapaInfo { id: string; nombre: string; }
export interface TorreInfo { id: string; nombre: string; }

export default function FacturacionIndividualPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  const { toast } = useToast();
  
  const [historialConceptos, setHistorialConceptos] = useState<ConceptoHistorialItem[]>([]);
  const [isLoadingConceptos, setIsLoadingConceptos] = useState(false);
  
  const [etapasDisponibles, setEtapasDisponibles] = useState<EtapaInfo[]>([]);
  const [torresDisponibles, setTorresDisponibles] = useState<TorreInfo[]>([]);
  const [isLoadingEtapas, setIsLoadingEtapas] = useState(false);
  const [isLoadingTorres, setIsLoadingTorres] = useState(false);

  const form = useForm<ConceptoGastoFormValues>({
    resolver: zodResolver(conceptoGastoSchema),
    defaultValues: {
      conceptoGeneral: "",
      tipoConcepto: undefined,
      tipoConceptoPersonalizado: "",
      aplicableA: "condominio",
      etapaSeleccionadaId: undefined,
      torreSeleccionadaId: undefined,
      frecuencia: undefined,
    },
  });

  const watchedAplicableA = form.watch("aplicableA");
  const watchedEtapaId = form.watch("etapaSeleccionadaId");

  const fetchEtapas = useCallback(async () => {
    if (!selectedCondominio?.id) return;
    setIsLoadingEtapas(true);
    try {
      const etapasRef = collection(db, "condominios", selectedCondominio.id, "etapas");
      const q = firestoreQuery(etapasRef); 
      const snapshot = await getDocs(q);
      const fetchedEtapas: EtapaInfo[] = snapshot.docs.map(docSnap => ({ id: docSnap.id, nombre: (docSnap.data() as EtapaData).nombre }));
      setEtapasDisponibles(fetchedEtapas);
    } catch (error) {
      toast({ title: "Error al cargar etapas", variant: "destructive" });
      setEtapasDisponibles([]);
    } finally {
      setIsLoadingEtapas(false);
    }
  }, [selectedCondominio?.id, toast]);

  const fetchTorres = useCallback(async (etapaId: string) => {
    if (!selectedCondominio?.id || !etapaId) return;
    setIsLoadingTorres(true);
    try {
      const torresRef = collection(db, "condominios", selectedCondominio.id, "etapas", etapaId, "torres");
      const q = firestoreQuery(torresRef); 
      const snapshot = await getDocs(q);
      const fetchedTorres: TorreInfo[] = snapshot.docs.map(docSnap => ({ id: docSnap.id, nombre: (docSnap.data() as TorreData).nombre }));
      setTorresDisponibles(fetchedTorres);
    } catch (error) {
      toast({ title: "Error al cargar torres", variant: "destructive" });
      setTorresDisponibles([]);
    } finally {
      setIsLoadingTorres(false);
    }
  }, [selectedCondominio?.id, toast]);

  useEffect(() => {
    if (selectedCondominio?.id && (watchedAplicableA === 'etapa' || watchedAplicableA === 'torre')) {
      fetchEtapas();
    } else {
      setEtapasDisponibles([]);
    }
  }, [selectedCondominio?.id, watchedAplicableA, fetchEtapas]);

  useEffect(() => {
    if (watchedAplicableA === 'torre' && watchedEtapaId) {
      fetchTorres(watchedEtapaId);
    } else {
      setTorresDisponibles([]);
    }
  }, [watchedAplicableA, watchedEtapaId, fetchTorres]);

  // Fetch conceptos from Firestore
  useEffect(() => {
    if (!selectedCondominio?.id) {
      setHistorialConceptos([]);
      return;
    }
    setIsLoadingConceptos(true);
    const today = new Date();
    const year = today.getFullYear();
    const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`; // Define currentYearMonth here
    const currentYearMonthCollectionId = `conceptos_gasto/${currentYearMonth}`;
    
    // Path to the subcollection for the current month
    const conceptosPath = `condominios/${selectedCondominio.id}/${currentYearMonthCollectionId}`;
    
    const conceptosCollectionRef = collection(db, conceptosPath);
    const q = firestoreQuery(conceptosCollectionRef, orderBy("fechaCreacion", "desc"));

    const unsubscribe = getDocs(q).then(querySnapshot => {
      const fetchedConceptos: ConceptoHistorialItem[] = [];
      querySnapshot.forEach((docSnap) => {
        fetchedConceptos.push({ id: docSnap.id, ...docSnap.data() } as ConceptoHistorialItem);
      });
      setHistorialConceptos(fetchedConceptos);
      setIsLoadingConceptos(false);
    }).catch(error => {
      console.error("Error fetching conceptos:", error);
      toast({ title: "Error al cargar conceptos", description: "No se pudieron obtener los conceptos del mes actual.", variant: "destructive" });
      setIsLoadingConceptos(false);
    });
    // No unsubscribe needed for getDocs, but if using onSnapshot, return it here.
  }, [selectedCondominio, toast]);


  const onSubmitConcepto = async (data: ConceptoGastoFormValues) => {
    if (!selectedCondominio?.id) {
        toast({ title: "Error", description: "No hay condominio seleccionado.", variant: "destructive"});
        return;
    }
    form.formState.isSubmitting;

    const etapaSel = etapasDisponibles.find(e => e.id === data.etapaSeleccionadaId);
    const torreSel = torresDisponibles.find(t => t.id === data.torreSeleccionadaId);

    const conceptoDataToSave = {
      ...data,
      tipoConceptoPersonalizado: data.tipoConcepto === 'otros' ? data.tipoConceptoPersonalizado : "",
      fechaCreacion: Timestamp.now(),
      condominioIdAplicable: selectedCondominio.id,
      nombreCondominioAplicable: selectedCondominio.nombre,
      nombreEtapaAplicable: data.aplicableA === 'etapa' || data.aplicableA === 'torre' ? etapaSel?.nombre : undefined,
      nombreTorreAplicable: data.aplicableA === 'torre' ? torreSel?.nombre : undefined,
      estado: 'pendiente' as 'pendiente' | 'activo' | 'facturado',
    };

    const today = new Date();
    const year = today.getFullYear();
    const month = (today.getMonth() + 1).toString().padStart(2, '0');
    const currentYearMonth = `${year}-${month}`;
    // The collection ID will be e.g., "conceptos_gasto/2024-07"
    const monthlyCollectionId = `conceptos_gasto/${currentYearMonth}`;
    // Path to the subcollection under the condominio document
    const conceptosPath = `condominios/${selectedCondominio.id}/${monthlyCollectionId}`;


    try {
      const conceptosCollectionRef = collection(db, conceptosPath);
      const docRef = await addDoc(conceptosCollectionRef, conceptoDataToSave);
      
      const nuevoConceptoConId: ConceptoHistorialItem = {
        ...conceptoDataToSave,
        id: docRef.id,
      };
      setHistorialConceptos(prev => [nuevoConceptoConId, ...prev]); 
      toast({ title: "Concepto Guardado en Firestore", description: `"${data.conceptoGeneral}" añadido y guardado en ${monthlyCollectionId}.` });
      form.reset({
        conceptoGeneral: "",
        tipoConcepto: undefined,
        tipoConceptoPersonalizado: "",
        aplicableA: "condominio",
        etapaSeleccionadaId: undefined,
        torreSeleccionadaId: undefined,
        frecuencia: undefined,
      });
    } catch (error) {
        console.error("Error saving concepto to Firestore:", error);
        toast({ title: "Error al Guardar Concepto", description: "No se pudo guardar el concepto en Firestore.", variant: "destructive"});
    }
  };


  if (isLoadingCondominio) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Cargando información del condominio...</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 items-center">
      <div className="bg-secondary p-4 rounded-2xl shadow-md w-full max-w-5xl">
        <div className="flex items-center gap-3">
          <FileText className="h-7 w-7 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">
            Facturación Individual y Conceptos de Gasto
          </h1>
        </div>
      </div>

      <Card className="shadow-lg w-full max-w-5xl rounded-2xl">
        <CardHeader>
          <CardTitle>Crear Nuevo Concepto de Gasto</CardTitle>
          <CardDescription>
            Define los detalles para un nuevo concepto de gasto aplicable al condominio, etapa o torre.
            Los conceptos creados se guardarán en Firestore para el mes actual.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!selectedCondominio ? (
            <div className="flex flex-col items-center text-center gap-4 py-8">
              <AlertTriangle className="h-12 w-12 text-amber-500" />
              <p className="text-lg font-semibold">No has seleccionado un condominio</p>
              <p className="text-muted-foreground px-4 sm:px-8">
                Para usar esta función, primero selecciona un condominio activo desde el panel de gestión.
                {role === 'manager' && " Puedes crear uno nuevo si aún no existe."}
              </p>
              {role === 'manager' && (
                <Link href="/condominio" passHref>
                  <Button variant="outline" className="rounded-md">
                    <Building className="mr-2 h-4 w-4" /> Ir a Gestión de Condominios
                  </Button>
                </Link>
              )}
            </div>
          ) : (
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmitConcepto)} className="space-y-8">
                <div className="space-y-6">
                  <ConceptoNombreTipoFields />
                  <ConceptoAlcanceFields
                    etapasDisponibles={etapasDisponibles}
                    torresDisponibles={torresDisponibles}
                    isLoadingEtapas={isLoadingEtapas}
                    isLoadingTorres={isLoadingTorres}
                    condominioNombre={selectedCondominio.nombre}
                  />
                  <ConceptoFrecuenciaFields />
                </div>
                <Button type="submit" className="w-full sm:w-auto rounded-xl" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlusCircle className="mr-2 h-4 w-4" />}
                  Crear Concepto
                </Button>
              </form>
            </Form>
          )}
        </CardContent>
      </Card>

      {selectedCondominio && (
        <HistorialConceptosTable
          conceptos={historialConceptos}
          condominioNombre={selectedCondominio?.nombre}
          isLoadingConceptos={isLoadingConceptos}
        />
      )}
    </div>
  );
}
      
