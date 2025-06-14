
"use client";
import React, { useState, useEffect } from 'react'; 
import Link from 'next/link';
import { FileText, AlertTriangle, Building, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from '@/components/ui/button';
// Form related imports are no longer needed here as the form is removed
// import { Form } from "@/components/ui/form";
// import { useForm } from "react-hook-form";
// import { zodResolver } from "@hookform/resolvers/zod";
// import * as z from "zod";
import { useAuth } from '@/hooks/useAuth';
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
// db and firestore imports might not be needed if form-specific fetches are gone
// import { db } from '@/lib/firebase';
// import { collection, getDocs, query, orderBy as firestoreOrderBy } from 'firebase/firestore';

// ConceptoAplicabilidadForm is no longer used here
// import ConceptoAplicabilidadForm from '@/components/facturacion-individual/ConceptoAplicabilidadForm';
import HistorialRecibosTable from '@/components/facturacion-individual/HistorialRecibosTable';

// Simplified schema as the form for creation is removed
// The HistorialReciboItem will still use this structure for items potentially created in previous sessions
// or if data is loaded from a backend in the future.
interface SimplifiedPlantillaData {
  id: string;
  conceptoGeneral: string;
  aplicableA: "condominio" | "etapa" | "torre";
  etapaSeleccionadaId?: string;
  torreSeleccionadaId?: string;
  nombreEtapa?: string;
  nombreTorre?: string;
  fechaCreacion: Date;
  // Fields related to detailed items and amounts are removed
  // montoTotalCalculado: number;
  // numeroDepartamentos: number;
  // montoPorDepartamentoDefinido: number;
  // itemsGasto: Array<{ id?: string; datos: string; numeroSuministro?: string; monto: number; tipo: "Cobro" | "Descuento"; }>;
}

export type HistorialReciboItem = SimplifiedPlantillaData;


export default function FacturacionIndividualPage() {
  const { role } = useAuth();
  const { selectedCondominio, isLoadingCondominio } = useCondominio();
  // const { toast } = useToast(); // toast might not be needed if form submission is gone
  
  const [historialRecibos, setHistorialRecibos] = useState<HistorialReciboItem[]>([]);
  const [reciboSeleccionadoParaDetalle, setReciboSeleccionadoParaDetalle] = useState<HistorialReciboItem | null>(null);

  // State for etapas and torres no longer needed here as the form is removed
  // const [etapasDisponibles, setEtapasDisponibles] = useState<EtapaInfo[]>([]);
  // const [torresDisponibles, setTorresDisponibles] = useState<TorreInfo[]>([]);
  // const [isLoadingEtapas, setIsLoadingEtapas] = useState(false);
  // const [isLoadingTorres, setIsLoadingTorres] = useState(false);

  // useForm and schema are removed as the creation form is gone
  // const form = useForm...

  // Effects for loading etapas/torres are removed

  // onSaveToHistory function is removed as there's no form to submit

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
      <div className="bg-secondary p-4 rounded-lg shadow-md w-full max-w-5xl">
        <div className="flex items-center gap-3">
          <FileText className="h-7 w-7 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">
            Facturación Individual y Conceptos de Gasto
          </h1>
        </div>
      </div>

      <Card className="shadow-lg w-full max-w-5xl">
        <CardHeader>
          <CardTitle>Crear Plantilla de Concepto de Gasto</CardTitle>
          <CardDescription>
            Defina un concepto general y a quién aplica (Condominio, Etapa o Torre).
            {/* Previous description parts removed */}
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
                  <Button variant="outline">
                    <Building className="mr-2 h-4 w-4" /> Ir a Gestión de Condominios
                  </Button>
                </Link>
              )}
            </div>
          ) : (
            <div className="space-y-8">
              {/* Form content previously here is now removed */}
              <p className="text-center text-muted-foreground py-4">
                La sección para crear nuevas plantillas de conceptos de gasto está lista para ser reconstruida.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {selectedCondominio && (
        <HistorialRecibosTable
          historialRecibos={historialRecibos}
          setReciboSeleccionadoParaDetalle={setReciboSeleccionadoParaDetalle}
          reciboSeleccionadoParaDetalle={reciboSeleccionadoParaDetalle}
          condominioNombre={selectedCondominio?.nombre}
        />
      )}
    </div>
  );
}
