
"use client";

import React from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, UploadCloud, FileClock, FileUp } from 'lucide-react';
import ProtectedRouteClient from '@/components/auth/ProtectedRouteClient';

export default function CargaMasivaPage() {
  return (
    <ProtectedRouteClient allowedRoles={['gerente', 'supervisor', 'administrador', 'agente_lecturas']}>
      <div className="flex flex-col min-h-screen p-4 sm:p-6 bg-transparent">
        <header className="flex justify-between items-center mb-6">
          <div className="flex items-center gap-3">
            <UploadCloud className="h-8 w-8 text-primary" />
            <h1 className="text-2xl sm:text-3xl font-bold">Carga Masiva de Lecturas</h1>
          </div>
          <Link href="/facturacion-agua">
            <Button variant="outline" className="rounded-xl">
              <ArrowLeft className="mr-2 h-5 w-5" />
              Volver
            </Button>
          </Link>
        </header>

        <main className="flex-grow flex items-center justify-center">
          <div className="w-full max-w-4xl space-y-8">
            <p className="text-center text-muted-foreground">
              Selecciona el tipo de carga masiva que deseas realizar.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              <Card className="shadow-lg rounded-2xl hover:shadow-xl transition-shadow">
                <CardHeader className="text-center">
                  <div className="mx-auto bg-primary/10 p-3 rounded-full w-fit mb-3">
                    <FileClock className="h-7 w-7 text-primary" />
                  </div>
                  <CardTitle className="text-xl font-bold">Carga Masiva ANTERIOR</CardTitle>
                  <CardDescription className="text-muted-foreground">
                    Sube las lecturas del mes pasado para establecer la base de consumo.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-6 text-center">
                  <p className="text-sm text-muted-foreground">
                    (Funcionalidad en desarrollo: Aquí podrás subir tu archivo Excel con las lecturas anteriores).
                  </p>
                </CardContent>
              </Card>

              <Card className="shadow-lg rounded-2xl hover:shadow-xl transition-shadow">
                <CardHeader className="text-center">
                  <div className="mx-auto bg-primary/10 p-3 rounded-full w-fit mb-3">
                    <FileUp className="h-7 w-7 text-primary" />
                  </div>
                  <CardTitle className="text-xl font-bold">Carga Masiva ACTUAL</CardTitle>
                  <CardDescription className="text-muted-foreground">
                    Sube las lecturas del mes en curso para calcular la facturación.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-6 text-center">
                  <p className="text-sm text-muted-foreground">
                    (Funcionalidad en desarrollo: Aquí podrás subir tu archivo Excel con las lecturas actuales).
                  </p>
                </CardContent>
              </Card>

            </div>
          </div>
        </main>
      </div>
    </ProtectedRouteClient>
  );
}
