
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
            <header className="w-full max-w-xl flex justify-between items-center mb-4">
                <h1 className="text-xl sm:text-2xl font-bold text-foreground">
                    Carga Masiva de Lecturas
                </h1>
                <Link href="/facturacion-agua" passHref>
                    <Button variant="outline" className="rounded-xl">
                        <ArrowLeft className="mr-2 h-4 w-4" /> Volver
                    </Button>
                </Link>
            </header>

            <main className="w-full max-w-xl flex-grow">
                 {isLoadingCondominio ? (
                    <div className="flex justify-center items-center py-10"><Loader2 className="h-8 w-8 animate-spin" /></div>
                ) : !selectedCondominio ? (
                    <Card className="shadow-md rounded-xl"><CardContent className="pt-6 text-center"><AlertTriangle className="mx-auto h-12 w-12 text-amber-500" /><p className="mt-4 font-semibold">Selecciona un condominio</p><p className="mt-1 text-sm text-muted-foreground">Debes seleccionar un condominio en la sección de gestión para continuar.</p></CardContent></Card>
                ) : (
                <Card className="shadow-md rounded-xl">
                    <CardHeader className="p-4 border-b">
                        <CardTitle className="text-lg">Paso 1: Configurar la Carga</CardTitle>
                        <CardDescription className="text-sm">
                            Selecciona el tipo de lectura y a qué nivel del condominio se aplicará.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4 p-4">
                        <div className="space-y-2">
                            <Label className="font-semibold text-sm">¿Qué tipo de lectura deseas subir?</Label>
                            <RadioGroup
                                value={readingType || ""}
                                onValueChange={(value) => setReadingType(value as ReadingType)}
                                className="flex items-center gap-4"
                            >
                                <div className="flex items-center space-x-2">
                                    <RadioGroupItem value="actual" id="tipo-actual" />
                                    <Label htmlFor="tipo-actual" className="cursor-pointer font-normal">Lectura Actual</Label>
                                </div>
                                <div className="flex items-center space-x-2">
                                    <RadioGroupItem value="anterior" id="tipo-anterior" />
                                    <Label htmlFor="tipo-anterior" className="cursor-pointer font-normal">Lectura Anterior</Label>
                                </div>
                            </RadioGroup>
                        </div>
                        
                        {readingType && (
                            <div className="space-y-2 pt-2 border-t">
                                <Label className="font-semibold text-sm">Aplicar carga a:</Label>
                                <RadioGroup
                                    value={applyScope || ""}
                                    onValueChange={(value) => handleScopeChange(value as ApplyScope)}
                                    className="flex items-center gap-4"
                                >
                                    <div className="flex items-center space-x-2">
                                        <RadioGroupItem value="condominio" id="scope-condo" />
                                        <Label htmlFor="scope-condo" className="cursor-pointer font-normal flex items-center gap-1.5"><Building className="h-4 w-4 text-muted-foreground"/>Todo el Condominio</Label>
                                    </div>
                                    <div className="flex items-center space-x-2">
                                        <RadioGroupItem value="etapa" id="scope-etapa" />
                                        <Label htmlFor="scope-etapa" className="cursor-pointer font-normal flex items-center gap-1.5"><Layers className="h-4 w-4 text-muted-foreground"/>Etapa</Label>
                                    </div>
                                    <div className="flex items-center space-x-2">
                                        <RadioGroupItem value="torre" id="scope-torre" />
                                        <Label htmlFor="scope-torre" className="cursor-pointer font-normal flex items-center gap-1.5"><TowerIcon className="h-4 w-4 text-muted-foreground"/>Torre</Label>
                                    </div>
                                </RadioGroup>
                            </div>
                        )}

                        {applyScope === 'etapa' && (
                            <div className="pt-2 space-y-1">
                                <Label htmlFor="select-etapa" className="text-xs">Seleccionar Etapa</Label>
                                <Select
                                    value={selectedEtapaId}
                                    onValueChange={setSelectedEtapaId}
                                    disabled={isLoadingEtapas}
                                >
                                    <SelectTrigger id="select-etapa" className="h-9">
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
                            <div className="pt-2 space-y-3">
                                <div className="space-y-1">
                                    <Label htmlFor="select-etapa-for-torre" className="text-xs">1. Seleccionar Etapa</Label>
                                    <Select
                                        value={selectedEtapaId}
                                        onValueChange={handleEtapaChangeForTorres}
                                        disabled={isLoadingEtapas}
                                    >
                                        <SelectTrigger id="select-etapa-for-torre" className="h-9">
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
                                <div className="space-y-1">
                                    <Label htmlFor="select-torre" className="text-xs">2. Seleccionar Torre</Label>
                                    <Select
                                        value={selectedTorreId}
                                        onValueChange={setSelectedTorreId}
                                        disabled={isLoadingTorres}
                                    >
                                        <SelectTrigger id="select-torre" className="h-9">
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
                    <CardFooter className="p-4 border-t">
                         <p className="text-xs text-muted-foreground text-center w-full">
                            El siguiente paso será descargar la plantilla y subir el archivo Excel.
                        </p>
                    </CardFooter>
                </Card>
                )}
            </main>
        </div>
    );
}

