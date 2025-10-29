
"use client";

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Command, CommandInput, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { Download, Loader2, Building, Layers, Building2 as TowerIcon, ChevronsUpDown, XCircle } from "lucide-react";
import type { EtapaData } from '@/app/(authenticated)/condominio/[nombre]/etapas/page';
import type { TorreData } from '@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/page';
import { db } from '@/lib/firebase';
import { collection, getDocs, query as fQuery } from 'firebase/firestore';
import type { CalculoReciboItem } from '@/app/(authenticated)/otros-abonos/page';
import { useToast } from '@/hooks/use-toast';
import { appendReceiptToDocument } from '@/lib/pdfGenerator';
import jsPDF from 'jspdf';
import type { CondominioInfoPDF, CalculatedReceiptDates } from '@/app/(authenticated)/recibo-usuario/page';
import { Progress } from "@/components/ui/progress";


export type DownloadScope = 'all' | 'etapa' | 'torre';

interface DialogoDescargaPdfProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  cierreMesData: CalculoReciboItem[];
  condominio: CondominioInfoPDF | null;
  receiptDates: CalculatedReceiptDates | null;
  billingPeriod: { yearMonth: string; displayMonth: string; referenceDate: Date; } | null;
  lugaresDePago?: string[];
}

const DialogoDescargaPdf: React.FC<DialogoDescargaPdfProps> = ({ isOpen, onOpenChange, cierreMesData, condominio, receiptDates, billingPeriod, lugaresDePago }) => {
  const { toast } = useToast();
  const [scope, setScope] = useState<DownloadScope>('all');
  const [etapas, setEtapas] = useState<EtapaData[]>([]);
  const [torres, setTorres] = useState<TorreData[]>([]);
  const [selectedEtapas, setSelectedEtapas] = useState<string[]>([]);
  const [selectedParentEtapa, setSelectedParentEtapa] = useState<string | undefined>();
  const [selectedTorres, setSelectedTorres] = useState<string[]>([]);
  const [etapasPopoverOpen, setEtapasPopoverOpen] = useState(false);
  const [torresPopoverOpen, setTorresPopoverOpen] = useState(false);
  
  // State for download process
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [downloadTotal, setDownloadTotal] = useState(0);
  const cancellationRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      // Reset state when dialog closes
      setScope('all');
      setSelectedEtapas([]);
      setSelectedTorres([]);
      setSelectedParentEtapa(undefined);
      setIsDownloading(false);
      setDownloadProgress(0);
      setDownloadTotal(0);
      cancellationRef.current = false;
    } else {
      // Fetch etapas when dialog opens
      const fetchEtapas = async () => {
        if (!condominio?.id) return;
        const q = fQuery(collection(db, `condominios/${condominio.id}/etapas`));
        const snapshot = await getDocs(q);
        setEtapas(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as EtapaData)));
      };
      fetchEtapas();
    }
  }, [isOpen, condominio?.id]);

  useEffect(() => {
    // Fetch torres when parent etapa changes
    const fetchTorres = async () => {
      if (scope === 'torre' && selectedParentEtapa && condominio?.id) {
        const q = fQuery(collection(db, `condominios/${condominio.id}/etapas/${selectedParentEtapa}/torres`));
        const snapshot = await getDocs(q);
        setTorres(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as TorreData)));
      } else {
        setTorres([]);
      }
    };
    fetchTorres();
  }, [scope, selectedParentEtapa, condominio?.id]);
  
  const handleCancelDownload = () => {
    cancellationRef.current = true;
    toast({ title: "Cancelado", description: "La generación del PDF ha sido cancelada." });
  };
  
  const handleConfirmDownload = async () => {
    let itemsToInclude = cierreMesData;
    const scopeIds = scope === 'etapa' ? selectedEtapas : scope === 'torre' ? selectedTorres : [];

    if (scope === 'etapa' && scopeIds.length > 0) {
      const idSet = new Set(scopeIds);
      itemsToInclude = cierreMesData.filter(item => item.deptoInfo.etapaId && idSet.has(item.deptoInfo.etapaId));
    } else if (scope === 'torre' && scopeIds.length > 0) {
      const idSet = new Set(scopeIds);
      itemsToInclude = cierreMesData.filter(item => item.deptoInfo.torreId && idSet.has(item.deptoInfo.torreId));
    }

    if (itemsToInclude.length === 0) {
      toast({ title: "Sin Datos", description: "No hay recibos que coincidan con tu selección para consolidar." });
      return;
    }
    if (!condominio || !billingPeriod) {
      toast({ title: "Error", description: "Faltan datos del condominio o período." });
      return;
    }
    
    setIsDownloading(true);
    setDownloadTotal(itemsToInclude.length);
    setDownloadProgress(0);
    cancellationRef.current = false;
    toast({ title: "Consolidando PDF...", description: "Preparando archivo, por favor espera." });

    const masterDoc = new jsPDF({ orientation: 'p', unit: 'pt', format: 'a4' });
    try {
      for (let i = 0; i < itemsToInclude.length; i++) {
        if (cancellationRef.current) {
          setIsDownloading(false);
          return; // Exit loop
        }

        setDownloadProgress(i + 1);
        const item = itemsToInclude[i];
        if (i > 0) masterDoc.addPage();
        
        await appendReceiptToDocument(masterDoc, {
            condominio: condominio,
            departamento: item.deptoInfo,
            receiptDates: receiptDates,
            consumo: {
              anterior: `${item.deptoInfo.lectura_anterior_contometro?.toFixed(3) || 'N/A'} m³`,
              actual: `${item.deptoInfo.lectura_actual_contometro?.toFixed(3) || 'N/A'} m³`,
              total: `${(item.consumoAguaM3 ?? 0) .toFixed(3)} m³`,
              totalNumerico: item.consumoAguaM3 ?? 0,
            },
            cargosDelMes: (item.conceptosAplicados || []).map(c => ({ concepto: c.nombre, monto: c.monto })),
            subtotalMes: item.subtotalMesSoles,
            deudaAnterior: item.deudaAnteriorTotal,
            saldoAFavor: item.saldoAFavorTotal,
            totalAPagar: (item.montoTotalReciboSoles || 0).toFixed(2),
            precioAguaM3: item.precioAguaM3Aplicado,
            isHistorical: false,
            lugaresDePago: lugaresDePago,
        }, cancellationRef); // Pass cancellation ref
      }

      if (!cancellationRef.current) {
        const consolidatedFileName = `Recibos_Consolidados_${condominio.nombre.replace(/\s+/g, '_')}_${billingPeriod.yearMonth}.pdf`;
        masterDoc.save(consolidatedFileName);
        toast({ title: "Descarga Iniciada", description: `Se está descargando "${consolidatedFileName}".` });
      }
    } catch (error) {
      console.error("Error creating consolidated PDF:", error);
      toast({ title: "Error al consolidar PDF", variant: "destructive" });
    } finally {
      setIsDownloading(false);
      if (!cancellationRef.current) {
        onOpenChange(false); // Close dialog only on successful completion
      }
    }
  };


  const getSelectedEtapasLabel = () => {
    if (selectedEtapas.length === 0) return "Seleccionar etapa(s)";
    if (selectedEtapas.length > 2) return `${selectedEtapas.length} etapas seleccionadas`;
    return etapas
      .filter(etapa => selectedEtapas.includes(etapa.id))
      .map(etapa => etapa.nombre.replace(/^Etapa\s+/i, '').trim())
      .join(', ');
  };

  const getSelectedTorresLabel = () => {
    if (selectedTorres.length === 0) return "Seleccionar torre(s)";
    if (selectedTorres.length > 2) return `${selectedTorres.length} torres seleccionadas`;
    return torres
      .filter(torre => selectedTorres.includes(torre.id))
      .map(torre => torre.nombre.replace(/^Torre\s+/i, '').trim())
      .join(', ');
  };
  
  const handleEtapaToggle = (etapaId: string) => {
    setSelectedEtapas(prev => prev.includes(etapaId) ? prev.filter(id => id !== etapaId) : [...prev, etapaId]);
  };
  
  const handleTorreToggle = (torreId: string) => {
    setSelectedTorres(prev => prev.includes(torreId) ? prev.filter(id => id !== torreId) : [...prev, torreId]);
  };

  const isDownloadDisabled = isDownloading || (scope === 'etapa' && selectedEtapas.length === 0) || (scope === 'torre' && selectedTorres.length === 0);

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Descargar Recibos Consolidados</DialogTitle>
          <DialogDescription>
            Selecciona el alcance de los recibos que deseas descargar en un solo archivo PDF.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4 space-y-4">
          <fieldset disabled={isDownloading}>
            <RadioGroup value={scope} onValueChange={(v) => setScope(v as DownloadScope)}>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="all" id="scope-all" />
                <Label htmlFor="scope-all" className="flex items-center gap-2"><Building className="h-4 w-4"/>Todo el Condominio</Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="etapa" id="scope-etapa" />
                <Label htmlFor="scope-etapa" className="flex items-center gap-2"><Layers className="h-4 w-4"/>Por Etapa(s)</Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="torre" id="scope-torre" />
                <Label htmlFor="scope-torre" className="flex items-center gap-2"><TowerIcon className="h-4 w-4"/>Por Torre(s)</Label>
              </div>
            </RadioGroup>

            {scope === 'etapa' && (
              <Popover open={etapasPopoverOpen} onOpenChange={setEtapasPopoverOpen}>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-between font-normal mt-2">
                    {getSelectedEtapasLabel()} <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                  <Command><CommandInput placeholder="Buscar etapa..."/><CommandList><CommandEmpty>No hay etapas.</CommandEmpty><CommandGroup>
                    {etapas.map(etapa => (
                      <CommandItem key={etapa.id} onSelect={() => handleEtapaToggle(etapa.id)}>
                        <Checkbox checked={selectedEtapas.includes(etapa.id)} className="mr-2"/>{etapa.nombre}
                      </CommandItem>
                    ))}
                  </CommandGroup></CommandList></Command>
                </PopoverContent>
              </Popover>
            )}

            {scope === 'torre' && (
              <div className="space-y-2 mt-2">
                <Select value={selectedParentEtapa} onValueChange={(val) => { setSelectedParentEtapa(val); setSelectedTorres([]); }}>
                  <SelectTrigger><SelectValue placeholder="1. Seleccionar Etapa Padre" /></SelectTrigger>
                  <SelectContent>{etapas.map(e => <SelectItem key={e.id} value={e.id}>{e.nombre}</SelectItem>)}</SelectContent>
                </Select>
                {selectedParentEtapa && (
                  <Popover open={torresPopoverOpen} onOpenChange={setTorresPopoverOpen}>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="w-full justify-between font-normal" disabled={torres.length === 0}>
                        {torres.length === 0 ? "No hay torres" : getSelectedTorresLabel()} <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                      <Command><CommandInput placeholder="Buscar torre..."/><CommandList><CommandEmpty>No hay torres.</CommandEmpty><CommandGroup>
                        {torres.map(torre => (
                          <CommandItem key={torre.id} onSelect={() => handleTorreToggle(torre.id)}>
                            <Checkbox checked={selectedTorres.includes(torre.id)} className="mr-2"/>{torre.nombre}
                          </CommandItem>
                        ))}
                      </CommandGroup></CommandList></Command>
                    </PopoverContent>
                  </Popover>
                )}
              </div>
            )}
          </fieldset>
          
          {isDownloading && (
            <div className="pt-2 space-y-1.5">
               <Progress value={(downloadProgress / downloadTotal) * 100} className="w-full" />
               <p className="text-xs text-muted-foreground text-center">
                 Generando recibo {downloadProgress} de {downloadTotal}...
               </p>
            </div>
          )}

        </div>
        <DialogFooter>
          {isDownloading ? (
             <Button variant="destructive" onClick={handleCancelDownload}>
                <XCircle className="mr-2 h-4 w-4"/> Cancelar
            </Button>
          ) : (
            <DialogClose asChild><Button variant="outline">Cerrar</Button></DialogClose>
          )}
          <Button onClick={handleConfirmDownload} disabled={isDownloadDisabled}>
            {isDownloading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Download className="mr-2 h-4 w-4"/>}
            {isDownloading ? "Generando..." : "Descargar PDF"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default DialogoDescargaPdf;
