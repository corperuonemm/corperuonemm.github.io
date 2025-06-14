
"use client";

import type React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { TestTube } from "lucide-react"; // Ícono para la página de prueba

export default function PruebaPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="bg-secondary p-4 rounded-lg shadow-md">
        <div className="flex items-center gap-3">
          <TestTube className="h-7 w-7 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">
            Página de Prueba
          </h1>
        </div>
      </div>

      <Card className="max-w-3xl mx-auto w-full shadow-lg">
        <CardHeader>
            <CardTitle>¡Bienvenido!</CardTitle>
            <CardDescription>Esta es una página de prueba en tu aplicación CorperuOne.</CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          <p className="text-muted-foreground text-justify">
            Este espacio está diseñado para que puedas experimentar y añadir nuevas funcionalidades.
            Puedes modificar este contenido o añadir nuevos componentes según lo necesites.
          </p>
          <p className="mt-4 text-center text-lg font-semibold text-primary">
            🎉 ¡Experimenta y diviértete codificando! 🎉
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
