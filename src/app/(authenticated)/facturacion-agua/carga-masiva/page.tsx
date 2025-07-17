
"use client";
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Building, Layers, Building2 as TowerIcon } from "lucide-react";
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardFooter } from '@/components/ui/card';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';

type ReadingType = 'actual' | 'anterior';
type ApplyScope = 'condominio' | 'etapa' | 'torre';

export default function CargaMasivaAguaPage() {
    const [readingType, setReadingType] = useState<ReadingType | null>(null);
    const [applyScope, setApplyScope] = useState<ApplyScope | null>(null);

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
                                    onValueChange={(value) => setApplyScope(value as ApplyScope)}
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
                    </CardContent>
                    <CardFooter>
                         <p className="text-xs text-muted-foreground text-center w-full">
                            Continuaremos con las siguientes instrucciones.
                        </p>
                    </CardFooter>
                </Card>
            </main>
        </div>
    );
}
