"use client";

import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Command, CommandInput, CommandEmpty, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { Download, Loader2, Building, Layers, Building2 as TowerIcon, ChevronsUpDown } from "lucide-react";
import type { EtapaData } from '@/app/(authenticated)/condominio/[nombre]/etapas/page';
import type { TorreData } from '@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/page';
import { db } from '@/lib/firebase';
import { collection, getDocs, query as fQuery } from 'firebase/firestore';

export type DownloadScope = 'all' | 'etapa' | 'torre';

interface DialogoDescargaPdfProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirmDownload: (scope: DownloadScope, selectedIds: string[]) => void;
  isDownloading: boolean;
  condominioId: string;
}

const DialogoDescargaPdf: React.FC<DialogoDescargaPdfProps> = ({ isOpen, onOpenChange, onConfirmDownload, isDownloading, condominioId }) => {
  const [scope, setScope] = useState<DownloadScope>('all');
  const [etapas, setEtapas] = useState<EtapaData[]>([]);
  const [torres, setTorres] = useState<TorreData[]>([]);
  const [selectedEtapas, setSelectedEtapas] = useState<string[]>([]);
  const [selectedParentEtapa, setSelectedParentEtapa] = useState<string | undefined>();
  const [selectedTorres, setSelectedTorres] = useState<string[]>([]);
  const [etapasPopoverOpen, setEtapasPopoverOpen] = useState(false);
  const [torresPopoverOpen, setTorresPopoverOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      // Reset state when dialog closes
      setScope('all');
      setSelectedEtapas([]);
      setSelectedTorres([]);
      setSelectedParentEtapa(undefined);
    } else {
      // Fetch etapas when dialog opens
      const fetchEtapas = async () => {
        const q = fQuery(collection(db, `condominios/${condominioId}/etapas`));
        const snapshot = await getDocs(q);
        setEtapas(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as EtapaData)));
      };
      fetchEtapas();
    }
  }, [isOpen, condominioId]);

  useEffect(() => {
    // Fetch torres when parent etapa changes
    const fetchTorres = async () => {
      if (scope === 'torre' && selectedParentEtapa) {
        const q = fQuery(collection(db, `condominios/${condominioId}/etapas/${selectedParentEtapa}/torres`));
        const snapshot = await getDocs(q);
        setTorres(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as TorreData)));
      } else {
        setTorres([]);
      }
    };
    fetchTorres();
  }, [scope, selectedParentEtapa, condominioId]);

  const handleConfirm = () => {
    let ids: string[] = [];
    if (scope === 'etapa') {
      ids = selectedEtapas;
    } else if (scope === 'torre') {
      ids = selectedTorres;
    }
    onConfirmDownload(scope, ids);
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
                <Button variant="outline" className="w-full justify-between font-normal">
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
            <div className="space-y-2">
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

        </div>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline" disabled={isDownloading}>Cancelar</Button></DialogClose>
          <Button onClick={handleConfirm} disabled={isDownloadDisabled}>
            {isDownloading ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Download className="mr-2 h-4 w-4"/>}
            Descargar PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default DialogoDescargaPdf;
