
"use client";

import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { UserCog } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

export default function AdminDashboardPage() {
  const { user } = useAuth();
  return (
    <ProtectedRouteClient allowedRoles={['administrador']}>
      <div className="flex flex-col gap-6">
        <div className="bg-secondary p-4 rounded-lg shadow-md">
          <div className="flex items-center gap-3">
            <UserCog className="h-7 w-7 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">Panel de Administración</h1>
          </div>
        </div>

        <Card className="shadow-lg max-w-5xl mx-auto w-full">
          <CardContent className="pt-6">
            <p className="text-muted-foreground mb-6 text-justify">
              Este es tu centro de control para gestionar KossliSoft. Tienes privilegios administrativos completos. Usuario actual: {user?.email}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <Card>
                <CardHeader><CardTitle>Gestión de Usuarios</CardTitle></CardHeader>
                <CardContent><p className="text-sm text-muted-foreground">Administra usuarios y roles.</p></CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle>Configuración del Sistema</CardTitle></CardHeader>
                <CardContent><p className="text-sm text-muted-foreground">Configura los ajustes generales del sistema.</p></CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle>Informes</CardTitle></CardHeader>
                <CardContent><p className="text-sm text-muted-foreground">Visualiza análisis e informes del sistema.</p></CardContent>
              </Card>
            </div>
          </CardContent>
        </Card>
      </div>
    </ProtectedRouteClient>
  );
}
