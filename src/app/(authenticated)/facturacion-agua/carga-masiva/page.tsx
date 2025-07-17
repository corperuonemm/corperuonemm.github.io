
"use client";
import React, { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Building, Layers, Building2 as TowerIcon, Loader2, AlertTriangle } from "lucide-react";
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardFooter } from '@/components/ui/card';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCondominio } from '@/contexts/CondominioContext';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';

type ReadingType = 'actual' | 'anterior';
type ApplyScope = 'condominio' | 'etapa' | 'torre';

interface EtapaInfo { id: string; nombre: string; }
interface TorreInfo { id: string; nombre: string; }

export default function CargaMasivaAguaPage() {
    const { selectedCondominio, isLoadingCondominio } = useCondominio();
    const { toast } = useToast();

    const [readingType, setReadingType] = useState<ReadingType | null>(null);
    const [applyScope, setApplyScope] = useState<ApplyScope | null>(null);

    const [etapasList, setEtapasList] = useState<EtapaInfo[]>([]);
    const [isLoadingEtapas, setIsLoadingEtapas] = useState(false);
    const [selectedEtapaId, setSelectedEtapaId] = useState<string | undefined>();
    
    const [torresList, setTorresList] = useState<TorreInfo[]>([]);
    const [isLoadingTorres, setIsLoadingTorres] = useState(false);
    const [selectedTorreId, setSelectedTorreId] = useState<string | undefined>();

    const handleScopeChange = (value: ApplyScope) => {
        setApplyScope(value);
        setSelectedEtapaId(undefined);
        setSelectedTorreId(undefined);
        setTorresList([]);
    };
    
    const handleEtapaChangeForTorres = (etapaId: string) => {
        setSelectedEtapaId(etapaId);
        setSelectedTorreId(undefined);
        fetchTorres(etapaId);
    };

    const fetchEtapas = useCallback(async () => {
        if (!selectedCondominio?.id) return;
        setIsLoadingEtapas(true);
        try {
            const etapasRef = collection(db, "condominios", selectedCondominio.id, "etapas");
            const q = query(etapasRef, orderBy("nombre", "asc"));
            const snapshot = await getDocs(q);
            const fetchedEtapas: EtapaInfo[] = snapshot.docs.map(doc => ({ id: doc.id, nombre: doc.data().nombre }));
            setEtapasList(fetchedEtapas);
        } catch (error) {
            toast({ title: "Error", description: "No se pudieron cargar las etapas.", variant: "destructive" });
        } finally {
            setIsLoadingEtapas(false);
        }
    }, [selectedCondominio, toast]);

    const fetchTorres = useCallback(async (etapaId: string) => {
        if (!selectedCondominio?.id) return;
        setIsLoadingTorres(true);
        try {
            const torresRef = collection(db, "condominios", selectedCondominio.id, "etapas", etapaId, "torres");
            const q = query(torresRef, orderBy("nombre", "asc"));
            const snapshot = await getDocs(q);
            const fetchedTorres: TorreInfo[] = snapshot.docs.map(doc => ({ id: doc.id, nombre: doc.data().nombre }));
            setTorresList(fetchedTorres);
        } catch (error) {
            toast({ title: "Error", description: "No se pudieron cargar las torres de la etapa seleccionada.", variant: "destructive" });
        } finally {
            setIsLoadingTorres(false);
        }
    }, [selectedCondominio, toast]);

    useEffect(() => {
        if (selectedCondominio?.id) {
            fetchEtapas();
        }
    }, [selectedCondominio, fetchEtapas]);


    return (
        <div className="flex flex-col h-full w-full items-center p-4 sm:p-6 md:p-8">
            <header className="w-full max-w-2xl flex justify-between items-center mb-6">
                <h1 className="text-2xl sm:text-3xl font-bold text-foreground">
                    Carga Masiva de Lecturas
                </h1>
                <Link href="/facturacion-agua" passHref>
                    <Button variant="outline" className="rounded-xl">
                        <ArrowLeft className="mr-2 h-4 w-4" /> Volver
                    </Button>
                </Link>
            </header>

            <main className="w-full max-w-2xl flex-grow">
                 {isLoadingCondominio ? (
                    <div className="flex justify-center items-center py-10"><Loader2 className="h-8 w-8 animate-spin" /></div>
                ) : !selectedCondominio ? (
                    <Card className="shadow-md rounded-xl"><CardContent className="pt-6 text-center"><AlertTriangle className="mx-auto h-12 w-12 text-amber-500" /><p className="mt-4 font-semibold">Selecciona un condominio</p><p className="mt-1 text-sm text-muted-foreground">Debes seleccionar un condominio en la sección de gestión para continuar.</p></CardContent></Card>
                ) : (
                <Card className="shadow-md rounded-xl">
                    <CardHeader>
                        <CardTitle>Paso 1: Configurar la Carga</CardTitle>
                        <CardDescription>
                            Selecciona el tipo de lectura que vas a subir y a qué nivel del condominio se aplicará.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <div className="space-y-3">
                            <Label className="font-semibold text-base">¿Qué tipo de lectura deseas subir?</Label>
                            <RadioGroup
                                value={readingType || ""}
                                onValueChange={(value) => setReadingType(value as ReadingType)}
                            >
                                <div className="flex items-center space-x-2">
                                    <RadioGroupItem value="actual" id="tipo-actual" />
                                    <Label htmlFor="tipo-actual" className="cursor-pointer">Lectura Actual (del mes en curso)</Label>
                                </div>
                                <div className="flex items-center space-x-2">
                                    <RadioGroupItem value="anterior" id="tipo-anterior" />
                                    <Label htmlFor="tipo-anterior" className="cursor-pointer">Lectura Anterior (del mes pasado)</Label>
                                </div>
                            </RadioGroup>
                        </div>
                        
                        {readingType && (
                            <div className="space-y-3 border-t pt-4">
                                <Label className="font-semibold text-base">Aplicar carga a:</Label>
                                <RadioGroup
                                    value={applyScope || ""}
                                    onValueChange={(value) => handleScopeChange(value as ApplyScope)}
                                >
                                    <div className="flex items-center space-x-2">
                                        <RadioGroupItem value="condominio" id="scope-condo" />
                                        <Label htmlFor="scope-condo" className="cursor-pointer flex items-center gap-2"><Building className="h-4 w-4 text-muted-foreground"/>Todo el Condominio</Label>
                                    </div>
                                    <div className="flex items-center space-x-2">
                                        <RadioGroupItem value="etapa" id="scope-etapa" />
                                        <Label htmlFor="scope-etapa" className="cursor-pointer flex items-center gap-2"><Layers className="h-4 w-4 text-muted-foreground"/>Etapa(s) Específica(s)</Label>
                                    </div>
                                    <div className="flex items-center space-x-2">
                                        <RadioGroupItem value="torre" id="scope-torre" />
                                        <Label htmlFor="scope-torre" className="cursor-pointer flex items-center gap-2"><TowerIcon className="h-4 w-4 text-muted-foreground"/>Torre(s) Específica(s)</Label>
                                    </div>
                                </RadioGroup>
                            </div>
                        )}

                        {applyScope === 'etapa' && (
                            <div className="pl-6 pt-2 space-y-2">
                                <Label htmlFor="select-etapa">Seleccionar Etapa</Label>
                                <Select
                                    value={selectedEtapaId}
                                    onValueChange={setSelectedEtapaId}
                                    disabled={isLoadingEtapas}
                                >
                                    <SelectTrigger id="select-etapa">
                                        <SelectValue placeholder={isLoadingEtapas ? "Cargando etapas..." : "Elige una etapa"} />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {etapasList.map(etapa => (
                                            <SelectItem key={etapa.id} value={etapa.id}>{etapa.nombre}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}

                        {applyScope === 'torre' && (
                            <div className="pl-6 pt-2 space-y-4">
                                <div className="space-y-2">
                                    <Label htmlFor="select-etapa-for-torre">1. Seleccionar Etapa</Label>
                                    <Select
                                        value={selectedEtapaId}
                                        onValueChange={handleEtapaChangeForTorres}
                                        disabled={isLoadingEtapas}
                                    >
                                        <SelectTrigger id="select-etapa-for-torre">
                                            <SelectValue placeholder={isLoadingEtapas ? "Cargando etapas..." : "Elige una etapa"} />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {etapasList.map(etapa => (
                                                <SelectItem key={etapa.id} value={etapa.id}>{etapa.nombre}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                {selectedEtapaId && (
                                <div className="space-y-2">
                                    <Label htmlFor="select-torre">2. Seleccionar Torre</Label>
                                    <Select
                                        value={selectedTorreId}
                                        onValueChange={setSelectedTorreId}
                                        disabled={isLoadingTorres}
                                    >
                                        <SelectTrigger id="select-torre">
                                            <SelectValue placeholder={isLoadingTorres ? "Cargando torres..." : "Elige una torre"} />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {torresList.map(torre => (
                                                <SelectItem key={torre.id} value={torre.id}>{torre.nombre}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                )}
                            </div>
                        )}
                    </CardContent>
                    <CardFooter>
                         <p className="text-xs text-muted-foreground text-center w-full">
                            Continuaremos con las siguientes instrucciones una vez configurada la carga.
                        </p>
                    </CardFooter>
                </Card>
                )}
            </main>
        </div>
    );
}

