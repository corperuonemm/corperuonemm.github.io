
"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Building, FileDown, FileUp, Loader2, PlusCircle, Users, AlertTriangle, Edit, Trash2, ChevronDown, ChevronUp, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { useToast } from "@/hooks/use-toast";
import { db } from '@/lib/firebase';
import { doc, getDoc, collection, getDocs, query, orderBy, Timestamp } from 'firebase/firestore';
import type { CondominioDisplayData } from "@/app/(authenticated)/condominio/page";
import type { EtapaData } from "@/app/(authenticated)/condominio/[nombre]/etapas/page";
import type { TorreData } from "@/app/(authenticated)/condominio/[nombre]/etapas/[nombreEtapa]/torres/page"; // Updated path
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export interface DepartamentoData {
  id: string;
  numero: string;
  propietarioNombre: string;
  inquilinoNombre?: string;
  correo: string;
  celular: string;
  metrosCuadrados: number;
  createdAt?: Timestamp;
}

export default function DepartamentosPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();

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
  const [isGestionarFormVisible, setIsGestionarFormVisible] = React.useState(false);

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
        <Link href="/condominio" passHref>
          <Button variant="outline"><ArrowLeft className="mr-2 h-4 w-4" /> Volver a Gestión de Condominios</Button>
        </Link>
      </div>
    );
  }

  return (
    <ProtectedRouteClient expectedRole="manager">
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
          <Link href={`/condominio/${encodeURIComponent(condominio.nombre)}/etapas/${encodeURIComponent(etapa.nombre)}/torres`} passHref className="ml-0 sm:ml-4 flex-shrink-0 w-full sm:w-auto">
            <Button variant="outline" className="w-full sm:w-auto"><ArrowLeft className="mr-2 h-4 w-4" /> Volver a Torres</Button>
          </Link>
        </div>

        <Card className="shadow-lg w-full">
          <CardHeader>
            <CardTitle>Gestionar Departamentos y Propietarios</CardTitle>
            <CardDescription className="whitespace-normal">
              Añade nuevos departamentos para la Torre {torre.nombre} en la Etapa {etapa.nombre}.
              Condominio: {condominio.nombre} (Total Unidades: {condominio.numeroUnidades}).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              onClick={() => setIsGestionarFormVisible(!isGestionarFormVisible)}
              variant="outline"
              className="w-full mb-6"
            >
              {isGestionarFormVisible ? (
                <>
                  <ChevronUp className="mr-2 h-4 w-4" />
                  Ocultar Formulario de Registro
                </>
              ) : (
                <>
                  <ChevronDown className="mr-2 h-4 w-4" />
                  Mostrar Formulario de Registro de Departamentos
                </>
              )}
            </Button>

            {isGestionarFormVisible && (
              <Tabs defaultValue="manual" className="w-full">
                <TabsList className="grid w-full grid-cols-1 sm:grid-cols-2">
                  <TabsTrigger value="manual"><PlusCircle className="mr-2 h-4 w-4" /> Agregar Manualmente</TabsTrigger>
                  <TabsTrigger value="excel"><FileUp className="mr-2 h-4 w-4" /> Subir desde Excel</TabsTrigger>
                </TabsList>
                <TabsContent value="manual" className="mt-8">
                  <Card>
                    <CardHeader>
                      <CardTitle>Agregar Nuevo Departamento</CardTitle>
                      <CardDescription className="whitespace-normal">Ingresa los detalles del departamento y su propietario para la Torre {torre.nombre}, Etapa {etapa.nombre}.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div>
                        <Label htmlFor="depto-numero">Número de Departamento</Label>
                        <Input id="depto-numero" placeholder="Ej: 101, A-203" disabled />
                      </div>
                      <div>
                        <Label htmlFor="prop-nombre">Nombre del Propietario (Titular)</Label>
                        <Input id="prop-nombre" placeholder="Ej: Juan Pérez" disabled />
                      </div>
                      <div>
                        <Label htmlFor="prop-inquilino">Nombre del Inquilino (Opcional)</Label>
                        <Input id="prop-inquilino" placeholder="Ej: María Luna" disabled />
                      </div>
                      <div>
                        <Label htmlFor="prop-correo">Correo Electrónico</Label>
                        <Input id="prop-correo" type="email" placeholder="Ej: correo@ejemplo.com" disabled />
                      </div>
                      <div>
                        <Label htmlFor="prop-celular">Celular</Label>
                        <Input id="prop-celular" type="tel" placeholder="Ej: 987654321" disabled />
                      </div>
                      <div>
                        <Label htmlFor="depto-m2">Metros Cuadrados (m²)</Label>
                        <Input id="depto-m2" type="number" placeholder="Ej: 75" disabled />
                      </div>
                      <p className="text-sm text-muted-foreground text-center pt-4">
                        Formulario para agregar departamento manualmente (En construcción).
                      </p>
                      <Button disabled className="w-full"><PlusCircle className="mr-2 h-4 w-4" /> Guardar Departamento</Button>
                    </CardContent>
                  </Card>
                </TabsContent>
                <TabsContent value="excel" className="mt-8">
                  <Card className="mb-8">
                    <CardHeader>
                      <CardTitle>Subir Lista desde Excel</CardTitle>
                      <CardDescription className="whitespace-normal">Sube un archivo .xlsx o .xls con la lista de departamentos y propietarios para la Torre {torre.nombre}, Etapa {etapa.nombre}.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="flex flex-col sm:flex-row gap-2 sm:gap-4 items-center">
                        <Button variant="outline" size="sm" className="w-full sm:w-auto h-auto py-2 text-xs sm:text-sm" disabled>
                          <FileDown className="mr-2 h-4 w-4 flex-shrink-0" />
                          <span className="whitespace-normal text-center leading-tight">Descargar Plantilla Excel</span>
                        </Button>
                        <div className="w-full sm:flex-1">
                          <Label htmlFor="excel-file" className="sr-only">Seleccionar archivo Excel</Label>
                          <Input id="excel-file" type="file" accept=".xlsx, .xls" disabled />
                        </div>
                      </div>
                      <Button size="sm" disabled className="w-full text-xs sm:text-sm"><FileUp className="mr-2 h-4 w-4" /> Subir y Procesar Archivo</Button>
                      <p className="text-xs text-muted-foreground text-center">
                        Asegúrate de que el archivo siga el formato de la plantilla. Funcionalidad en construcción.
                      </p>
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-lg w-full mt-6">
          <CardHeader>
            <CardTitle>Departamentos Registrados en {torre.nombre} (Etapa: {etapa.nombre})</CardTitle>
            <CardDescription className="whitespace-normal">
              Esta lista se actualizará a medida que se agreguen departamentos (funcionalidad de guardado en construcción).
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
                      <TableHead className="text-right whitespace-nowrap">m²</TableHead>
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
                        <TableCell className="text-right">{depto.metrosCuadrados}</TableCell>
                        <TableCell>{depto.correo}</TableCell>
                        <TableCell>{depto.celular}</TableCell>
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-2">
                            <Button variant="outline" size="icon" disabled className="h-8 w-8">
                              <Edit className="h-4 w-4" />
                              <span className="sr-only">Editar</span>
                            </Button>
                            <Button variant="destructive" size="icon" disabled className="h-8 w-8">
                              <Trash2 className="h-4 w-4" />
                              <span className="sr-only">Eliminar</span>
                            </Button>
                          </div>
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
