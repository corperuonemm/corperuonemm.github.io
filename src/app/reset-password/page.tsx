"use client";

import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Suspense } from 'react';
import ResetPasswordConfirmForm from '@/components/auth/ResetPasswordConfirmForm';
import KossliSoftLogo from "@/components/KossliSoftLogo";

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const actionCode = searchParams.get('oobCode');

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-background to-secondary p-4">
      <Card className="w-full max-w-md shadow-xl z-10">
        <CardHeader className="text-center">
            <div className="mx-auto mb-4 flex justify-center">
                <KossliSoftLogo textSize="text-3xl" />
            </div>
            <CardTitle className="text-3xl font-headline">Restablecer Contraseña</CardTitle>
        </CardHeader>
        <CardContent>
          {actionCode ? (
            <ResetPasswordConfirmForm actionCode={actionCode} />
          ) : (
            <div className="text-center text-destructive">
              <p>El enlace de restablecimiento es inválido o está incompleto.</p>
            </div>
          )}
        </CardContent>
         <CardFooter className="flex justify-center">
          <Link href="/login" className="text-sm text-muted-foreground hover:text-primary">
            Volver a Iniciar Sesión
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div>Cargando...</div>}>
      <ResetPasswordContent />
    </Suspense>
  );
}
