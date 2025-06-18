
"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Building, Loader2, Users, AlertTriangle, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth"; // Import useAuth
import { db } from '@/lib/firebase';
import { doc, getDoc, collection, getDocs, query, orderBy, Timestamp } from 'firebase/firestore';
import type { CondominioDisplayData } from "@/app/(authenticated)/condominio/page";
import type { EtapaData } from "@/app/(authenticated)/condominio/[nombre]/etapas/page";
import type { TorreData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/page";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { UnidadInmobiliariaAdicional } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/[nombreTorre]/agregar-departamento/page";


export interface DepartamentoData {
  id: string; 
  numero: string; 
  propietarioNombre: string;
  inquilinoNombre?: string;
  correo: string;
  celular: string;
  unidadesAdicionales?: Omit<UnidadInmobiliariaAdicional, 'id'>[]; 
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export default function DepartamentosPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const { role } = useAuth(); // Get current user's role
  const isSupervisor = role === 'supervisor';

  const condominioNombre = React.useMemo(() => {
    const nombreParam = params?.nombre;
    return typeof nombreParam === 'string' ? decodeURIComponent(nombreParam) : null;
  }, [params?.nombre]);

  const etapaNombre = React.useMemo(() => {
    const nombreEtapaParam = params?.nombreEtapa;
    return typeof nombreEtapaParam === 'string' ? decodeURIComponent(nombreEtapaParam) : null;
  }, [params?.nombreEtapa]);
  
  const torreNombre = React.useMemo(() => {
    const nombreTorreParam = params?.nombreTorre;
    return typeof nombreTorreParam === 'string' ? decodeURIComponent(nombreTorreParam) : null;
  }, [params?.nombreTorre]);

  const [condominio, setCondominio] = React.useState<CondominioDisplayData | null>(null);
  const [etapa, setEtapa] = React.useState<EtapaData | null>(null);
  const [torre, setTorre] = React.useState<TorreData | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [notFound, setNotFound] = React.useState(false);

  const [departamentosList, setDepartamentosList] = React.useState<DepartamentoData[]>([]);
  const [isLoadingDepartamentos, setIsLoadingDepartamentos] = React.useState(true);

  const manageDepartmentsLink = `/condominio/${encodeURIComponent(condominioNombre || '')}/etapas/${encodeURIComponent(etapaNombre || '')}/torres/${encodeURIComponent(torreNombre || '')}/agregar-departamento`;

  React.useEffect(() => {
    if (!condominioNombre || !etapaNombre || !torreNombre) {
      toast({ title: "Error", description: "Falta información del condominio, etapa o torre.", variant: "destructive" });
      router.push("/condominio");
      return;
    }

    const fetchData = async () => {
      setIsLoading(true);
      setIsLoadingDepartamentos(true);
      try {
        const condominioDocRef = doc(db, "condominios", condominioNombre);
        const condominioSnap = await getDoc(condominioDocRef);

        if (!condominioSnap.exists()) {
          setNotFound(true);
          toast({ title: "Condominio no Encontrado", description: `Condominio "${condominioNombre}" no existe.`, variant: "destructive" });
          router.push("/condominio");
          return;
        }
        const fetchedCondominio = { id: condominioSnap.id, ...condominioSnap.data() } as CondominioDisplayData;
        setCondominio(fetchedCondominio);

        const etapaDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre);
        const etapaSnap = await getDoc(etapaDocRef);
        if(!etapaSnap.exists()){
            setNotFound(true);
            toast({ title: "Etapa no Encontrada", description: `Etapa "${etapaNombre}" no existe en ${condominioNombre}.`, variant: "destructive" });
            router.push(`/condominio/${encodeURIComponent(condominioNombre)}/etapas`);
            return;
        }
        const fetchedEtapa = { id: etapaSnap.id, ...etapaSnap.data() } as EtapaData;
        setEtapa(fetchedEtapa);

        const torreDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torreNombre);
        const torreSnap = await getDoc(torreDocRef);

        if (!torreSnap.exists()) {
          setNotFound(true);
          toast({ title: "Torre no Encontrada", description: `Torre "${torreNombre}" no existe en Etapa ${etapaNombre} de ${condominioNombre}.`, variant: "destructive" });
          router.push(`/condominio/${encodeURIComponent(condominioNombre)}/etapas/${encodeURIComponent(etapaNombre)}/torres`);
          return;
        }
        const fetchedTorre = { id: torreSnap.id, ...torreSnap.data() } as TorreData;
        setTorre(fetchedTorre);
        setNotFound(false);

        const deparamentosCollectionRef = collection(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torreNombre, "departamentos");
        const qDepartamentos = query(deparamentosCollectionRef, orderBy("numero", "asc"));
        const querySnapshotDepartamentos = await getDocs(qDepartamentos);
        const fetchedDepartamentos: DepartamentoData[] = [];
        querySnapshotDepartamentos.forEach((docSnap) => {
          fetchedDepartamentos.push({ id: docSnap.id, ...docSnap.data() } as DepartamentoData);
        });
        setDepartamentosList(fetchedDepartamentos);

      } catch (error) {
        console.error("Error loading data:", error);
        setNotFound(true);
        toast({ title: "Error al Cargar Datos", description: "No se pudo cargar la información del condominio, etapa, torre o departamentos.", variant: "destructive" });
        router.push("/condominio");
      } finally {
        setIsLoading(false);
        setIsLoadingDepartamentos(false);
      }
    };

    fetchData();
  }, [condominioNombre, etapaNombre, torreNombre, router, toast]);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-screen">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Cargando datos de departamentos...</p>
      </div>
    );
  }

  if (notFound || !condominio || !etapa || !torre) {
    return (
      <div className="flex flex-col items-center justify-center h-screen text-center">
        <AlertTriangle className="h-16 w-16 text-destructive mb-4" />
        <h2 className="text-2xl font-semibold mb-2">Información no Encontrada</h2>
        <p className="text-muted-foreground mb-6">
          No se pudo cargar la información del condominio, etapa o torre especificada.
        </p>
        <Link href="/condominio">
          <Button variant="outline"><ArrowLeft className="mr-2 h-4 w-4" /> Volver a Gestión de Condominios</Button>
        </Link>
      </div>
    );
  }

  return (
    <ProtectedRouteClient expectedRole={role === 'supervisor' ? "supervisor" : "gerente"}>
      <div className="flex flex-col gap-2 sm:gap-3 md:gap-4 lg:gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3 md:gap-4">
          <div className="bg-secondary p-1.5 sm:p-2 md:p-3 lg:p-4 rounded-lg shadow-md flex-grow min-w-0 w-full">
            <div className="flex items-center gap-1 sm:gap-1.5 md:gap-2 lg:gap-3">
              <Users className="h-4 w-4 sm:h-5 md:h-6 lg:h-7 text-primary flex-shrink-0" />
              <h1 className="text-base sm:text-lg md:text-xl lg:text-2xl font-bold text-foreground whitespace-normal" title={`Deptos en Torre: ${torre.nombre} (Etapa: ${etapa.nombre}, Condominio: ${condominio.nombre})`}>
                Deptos en Torre: {torre.nombre} (Etapa: {etapa.nombre}, Condominio: {condominio.nombre})
              </h1>
            </div>
          </div>
          <Link href={`/condominio/${encodeURIComponent(condominio.nombre)}/etapas/${encodeURIComponent(etapa.nombre)}/torres`} className="ml-0 sm:ml-4 flex-shrink-0 w-full sm:w-auto">
            <Button variant="outline" className="w-full sm:w-auto"><ArrowLeft className="mr-2 h-4 w-4" /> Volver a Torres</Button>
          </Link>
        </div>

        <Card className="shadow-lg w-full mt-2">
          <CardHeader>
            <CardTitle>Gestión de Departamentos</CardTitle>
            <CardDescription className="whitespace-normal">
              Para agregar, editar o eliminar departamentos y sus propietarios para la Torre {torre.nombre}, por favor usa la página de gestión dedicada.
            </CardDescription>
          </CardHeader>
          <CardContent>
             <Link href={manageDepartmentsLink}>
                <Button className="w-full sm:w-auto">
                    <Building className="mr-2 h-4 w-4" /> Ir a Gestionar Departamentos
                </Button>
            </Link>
          </CardContent>
        </Card>


        <Card className="shadow-lg w-full mt-6">
          <CardHeader>
            <CardTitle>Departamentos Registrados en {torre.nombre} (Etapa: {etapa.nombre})</CardTitle>
            <CardDescription className="whitespace-normal">
              Lista de departamentos registrados. {isSupervisor ? 'Como supervisor, solo puedes ver los detalles.' : 'Para modificar o agregar, usa el botón de "Gestionar Departamentos".'}
              El área total de las unidades de cada departamento (m²) se gestiona en la página de detalles.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoadingDepartamentos ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <p className="ml-3 text-muted-foreground">Cargando departamentos...</p>
              </div>
            ) : departamentosList.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">
                No hay departamentos registrados para esta torre en esta etapa todavía.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="whitespace-nowrap">N° Depto</TableHead>
                      <TableHead className="whitespace-nowrap">Propietario (Titular)</TableHead>
                      <TableHead className="whitespace-nowrap">Inquilino (Opcional)</TableHead>
                      <TableHead className="whitespace-nowrap">Correo</TableHead>
                      <TableHead className="whitespace-nowrap">Celular</TableHead>
                      <TableHead className="text-center whitespace-nowrap">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {departamentosList.map((depto) => (
                      <TableRow key={depto.id}>
                        <TableCell className="font-medium">{depto.numero}</TableCell>
                        <TableCell>{depto.propietarioNombre}</TableCell>
                        <TableCell>{depto.inquilinoNombre || '-'}</TableCell>
                        <TableCell>{depto.correo}</TableCell>
                        <TableCell>{depto.celular}</TableCell>
                        <TableCell className="text-center">
                          <Link href={manageDepartmentsLink}>
                            <Button variant="outline" size="sm">
                              <Info className="mr-2 h-4 w-4" /> Ver{isSupervisor ? "" : "/Editar"} Detalles
                            </Button>
                          </Link>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

      </div>
    </ProtectedRouteClient>
  );
}
