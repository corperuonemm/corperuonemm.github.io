
"use client";
import React from 'react';
import { Button } from '@/components/ui/button';
import { FileClock, FileUp, ArrowLeft } from "lucide-react";
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';

export default function CargaMasivaAguaPage() {
    return (
        <div className="flex flex-col h-full w-full items-center p-4 sm:p-6 md:p-8">
            <header className="w-full max-w-5xl flex justify-between items-center mb-6">
                <h1 className="text-2xl sm:text-3xl font-bold text-foreground">
                    Carga Masiva de Lecturas
                </h1>
                <Link href="/facturacion-agua" passHref>
                    <Button variant="outline" className="rounded-xl">
                        <ArrowLeft className="mr-2 h-4 w-4" /> Volver
                    </Button>
                </Link>
            </header>

            <main className="w-full max-w-5xl flex-grow">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <Card className="shadow-md rounded-xl hover:shadow-lg transition-shadow">
                        <CardHeader className="text-center pb-2">
                            <div className="mx-auto bg-primary/10 p-3 rounded-full w-fit mb-2">
                                <FileClock className="h-8 w-8 text-primary" />
                            </div>
                            <CardTitle className="text-xl font-bold">Carga Masiva ANTERIOR</CardTitle>
                        </CardHeader>
                        <CardContent className="p-4 text-center">
                            <p className="text-sm text-muted-foreground">
                                Sube las lecturas del mes pasado para establecer la base de consumo. (Funcionalidad en desarrollo).
                            </p>
                        </CardContent>
                    </Card>

                    <Card className="shadow-md rounded-xl hover:shadow-lg transition-shadow">
                        <CardHeader className="text-center pb-2">
                            <div className="mx-auto bg-primary/10 p-3 rounded-full w-fit mb-2">
                                <FileUp className="h-8 w-8 text-primary" />
                            </div>
                            <CardTitle className="text-xl font-bold">Carga Masiva ACTUAL</CardTitle>
                        </CardHeader>
                        <CardContent className="p-4 text-center">
                            <p className="text-sm text-muted-foreground">
                                Sube las lecturas del mes en curso para calcular la facturación. (Funcionalidad en desarrollo).
                            </p>
                        </CardContent>
                    </Card>
                </div>
            </main>
        </div>
    );
}
