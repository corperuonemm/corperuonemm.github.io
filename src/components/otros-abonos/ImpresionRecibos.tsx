
"use client";

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, Printer } from "lucide-react";
import { useToast } from '@/hooks/use-toast';
import { db, storage } from '@/lib/firebase';
import { collection, getDocs, query } from 'firebase/firestore';
import { ref as storageFirebaseRef, getBlob } from 'firebase/storage';
import type { CondominioDisplayData } from '@/contexts/CondominioContext';

interface CalculoReciboItem {
  deptoInfo: { id: string; etapaId?: string; torreId?: string; };
  estadoEmision: 'Pendiente' | 'Generado' | 'Enviado' | 'Error';
}

interface ImpresionRecibosProps {
  cierreMesData: CalculoReciboItem[];
  isLoading: boolean;
  billingPeriod: { yearMonth: string } | null;
  selectedCondominio: CondominioDisplayData | null;
}

const ImpresionRecibos: React.FC<ImpresionRecibosProps> = ({
  cierreMesData,
  isLoading,
  billingPeriod,
  selectedCondominio,
}) => {
  const { toast } = useToast();
  const [isPrinting, setIsPrinting] = useState(false);

  const recibosGeneradosCount = cierreMesData.filter(item => item.estadoEmision === 'Generado' || item.estadoEmision === 'Enviado').length;

  const handleImprimirTodos = async () => {
    if (!billingPeriod || !selectedCondominio) {
      toast({ title: "Error", description: "Faltan datos de período o condominio.", variant: "destructive" });
      return;
    }
    if (recibosGeneradosCount === 0) {
      toast({ title: "Sin Recibos", description: "No hay recibos generados para imprimir.", variant: "default" });
      return;
    }

    setIsPrinting(true);
    toast({ title: "Preparando Impresión...", description: `Cargando ${recibosGeneradosCount} recibos. Esto puede tardar.` });

    try {
      const recibosGuardadosPath = `condominios/${selectedCondominio.id}/recibos/${billingPeriod.yearMonth}/departamentos`;
      const recibosGuardadosRef = collection(db, recibosGuardadosPath);
      const recibosGuardadosSnap = await getDocs(recibosGuardadosRef);

      const pdfBlobs: Blob[] = [];

      for (const docSnap of recibosGuardadosSnap.docs) {
        const data = docSnap.data();
        if (data.pdfStoragePath) {
          try {
            const fileRef = storageFirebaseRef(storage, data.pdfStoragePath);
            const blob = await getBlob(fileRef);
            pdfBlobs.push(blob);
          } catch (error) {
            console.error(`Error al descargar PDF desde ${data.pdfStoragePath}:`, error);
            toast({ title: "Error de Descarga", description: `No se pudo descargar el recibo para ${docSnap.id}.`, variant: "destructive" });
          }
        }
      }

      if (pdfBlobs.length === 0) {
        toast({ title: "Sin Archivos", description: "No se encontraron archivos PDF para imprimir.", variant: "destructive" });
        setIsPrinting(false);
        return;
      }

      // Open a new window and write all blobs to it for printing
      const printWindow = window.open('', '_blank');
      if (printWindow) {
        printWindow.document.write('<html><head><title>Imprimir Recibos</title></head><body>');
        pdfBlobs.forEach(blob => {
          const url = URL.createObjectURL(blob);
          printWindow.document.write(`<iframe src="${url}" style="width:100%; height:100%; border:none;" type="application/pdf"></iframe>`);
        });
        printWindow.document.write('</body></html>');
        printWindow.document.close();
        printWindow.focus();
        // Give the iframes time to load before printing
        setTimeout(() => {
          printWindow.print();
        }, 1500); 
      } else {
        toast({ title: "Error", description: "No se pudo abrir la ventana de impresión. Revisa los bloqueadores de pop-ups.", variant: "destructive" });
      }

    } catch (error) {
      console.error("Error al preparar impresión:", error);
      toast({ title: "Error General", description: "Ocurrió un error al preparar los archivos para impresión.", variant: "destructive" });
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <Card className="shadow-lg rounded-2xl">
      <CardHeader>
        <CardTitle>Impresión de Recibos</CardTitle>
        <CardDescription>Imprime todos los recibos generados para el mes actual en un solo lote.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-center gap-3 text-center">
        <p className="text-sm text-muted-foreground">
          Se han generado <strong className="text-primary">{recibosGeneradosCount}</strong> de <strong className="text-foreground">{cierreMesData.length}</strong> recibos en total.
        </p>
        <Button
          onClick={handleImprimirTodos}
          disabled={isLoading || isPrinting || recibosGeneradosCount === 0}
          className="w-full sm:w-auto"
        >
          {isPrinting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Printer className="mr-2 h-4 w-4" />}
          {isPrinting ? "Cargando PDFs..." : `Imprimir ${recibosGeneradosCount} Recibo(s)`}
        </Button>
      </CardContent>
    </Card>
  );
};

export default ImpresionRecibos;
