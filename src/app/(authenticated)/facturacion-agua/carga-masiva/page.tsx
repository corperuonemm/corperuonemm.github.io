"use client";

import React from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, UploadCloud } from 'lucide-react';
import ProtectedRouteClient from '@/components/auth/ProtectedRouteClient';

export default function CargaMasivaPage() {
  return (
    <ProtectedRouteClient allowedRoles={['gerente', 'supervisor', 'administrador', 'agente_lecturas']}>
      <div className="flex flex-col items-center justify-center min-h-screen bg-muted p-4 sm:p-6">
        <Card className="w-full max-w-4xl shadow-2xl rounded-2xl">
          <CardHeader className="text-center">
            <div className="mx-auto bg-primary/10 p-3 rounded-full w-fit mb-4">
               <UploadCloud className="h-8 w-8 text-primary" />
            </div>
            <CardTitle className="text-3xl font-bold">Carga Masiva de Lecturas de Agua</CardTitle>
            <CardDescription className="text-muted-foreground text-lg">
              Sube un archivo para registrar las lecturas de múltiples departamentos de forma rápida.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-8">
            <div className="text-center space-y-6">
              <p className="text-muted-foreground">
                Esta sección está en desarrollo. Próximamente podrás descargar una plantilla de Excel,
                llenarla con las lecturas y subirla aquí para un procesamiento automático.
              </p>
              
              <div className="flex justify-center">
                <Link href="/facturacion-agua">
                  <Button variant="outline" size="lg" className="rounded-xl">
                    <ArrowLeft className="mr-2 h-5 w-5" />
                    Volver al Registro Individual
                  </Button>
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </ProtectedRouteClient>
  );
}
