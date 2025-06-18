
"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Building, PlusCircle, Home, Loader2, AlertTriangle, Building2, FileUp, FileDown, Layers, Hash } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth"; // Import useAuth
import { db } from '@/lib/firebase';
import { doc, getDoc, collection, addDoc, getDocs, query, orderBy, Timestamp, setDoc, deleteDoc } from 'firebase/firestore';
import type { CondominioDisplayData } from "@/app/(authenticated)/condominio/page";
import type { EtapaData } from "@/app/(authenticated)/condominio/[nombre]/etapas/page";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import * as XLSX from 'xlsx';

const createTorreSchema = z.object({
  nombreTorre: z.string().min(1, { message: "El nombre de la torre es obligatorio." }).max(50, { message: "El nombre no puede exceder los 50 caracteres." }),
});
type CreateTorreFormValues = z.infer<typeof createTorreSchema>;

export interface TorreData {
  id: string; 
  nombre: string;
  createdAt?: Timestamp;
}

export default function GestionarTorresPorEtapaPage() {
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

  const [condominio, setCondominio] = React.useState<CondominioDisplayData | null>(null);
  const [etapa, setEtapa] = React.useState<EtapaData | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [notFound, setNotFound] = React.useState(false);

  const [torresList, setTorresList] = React.useState<TorreData[]>([]);
  const [isLoadingTorres, setIsLoadingTorres] = React.useState(true);

  const [selectedExcelFile, setSelectedExcelFile] = React.useState<File | null>(null);
  const [isProcessingUpload, setIsProcessingUpload] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);


  const form = useForm<CreateTorreFormValues>({
    resolver: zodResolver(createTorreSchema),
    defaultValues: { nombreTorre: "" },
  });

  const fetchData = React.useCallback(async () => {
    if (!condominioNombre || !etapaNombre) {
      toast({ title: "Error", description: "Falta información del condominio o etapa.", variant: "destructive" });
      router.push("/condominio");
      return;
    }
    setIsLoading(true);
    try {
      const condominioDocRef = doc(db, "condominios", condominioNombre);
      const condominioSnap = await getDoc(condominioDocRef);
      if (!condominioSnap.exists()) {
        setNotFound(true);
        toast({ title: "Condominio no Encontrado", description: `Condominio "${condominioNombre}" no existe.`, variant: "destructive" });
        router.push("/condominio");
        return;
      }
      setCondominio({ id: condominioSnap.id, ...condominioSnap.data() } as CondominioDisplayData);

      const etapaDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre);
      const etapaSnap = await getDoc(etapaDocRef);
      if (!etapaSnap.exists()) {
        setNotFound(true);
        toast({ title: "Etapa no Encontrada", description: `Etapa "${etapaNombre}" no existe en ${condominioNombre}.`, variant: "destructive" });
        router.push(`/condominio/${encodeURIComponent(condominioNombre)}/etapas`);
        return;
      }
      setEtapa({ id: etapaSnap.id, ...etapaSnap.data() } as EtapaData);
      setNotFound(false);

    } catch (error) {
      console.error("Error loading condominio/etapa data:", error);
      setNotFound(true);
      toast({ title: "Error al Cargar Datos", description: "No se pudo cargar la información del condominio o la etapa.", variant: "destructive" });
      router.push("/condominio");
    } finally {
      setIsLoading(false);
    }
  }, [condominioNombre, etapaNombre, router, toast]);

  const fetchTorres = React.useCallback(async () => {
    if (!condominioNombre || !etapaNombre) return;
    setIsLoadingTorres(true);
    try {
      const torresCollectionRef = collection(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres");
      const q = query(torresCollectionRef, orderBy("createdAt", "asc"));
      const querySnapshot = await getDocs(q);
      const fetchedTorres: TorreData[] = [];
      querySnapshot.forEach((docSnap) => {
        fetchedTorres.push({ id: docSnap.id, ...docSnap.data() } as TorreData);
      });
      setTorresList(fetchedTorres);
    } catch (error) {
      console.error("Error fetching torres:", error);
      toast({ title: "Error al Cargar Torres", description: "No se pudieron cargar las torres de la etapa.", variant: "destructive" });
    } finally {
      setIsLoadingTorres(false);
    }
  }, [condominioNombre, etapaNombre, toast]);

  React.useEffect(() => {
    fetchData();
  }, [fetchData]);

  React.useEffect(() => {
    if (condominio && etapa && !notFound) {
      fetchTorres();
    }
  }, [condominio, etapa, notFound, fetchTorres]);

  async function onSubmitTorre(data: CreateTorreFormValues) {
    if (isSupervisor) {
      toast({ title: "Acción no permitida", description: "Los supervisores no pueden crear torres.", variant: "destructive"});
      return;
    }
    if (!condominioNombre || !etapaNombre) return;
    try {
      const torreDocRef = doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", data.nombreTorre);
      const torreDocSnap = await getDoc(torreDocRef);
      if (torreDocSnap.exists()) {
        toast({ title: "Torre Duplicada", description: `La torre "${data.nombreTorre}" ya existe en esta etapa.`, variant: "destructive" });
        return;
      }

      await setDoc(torreDocRef, {
        nombre: data.nombreTorre,
        createdAt: Timestamp.fromDate(new Date()),
      });
      toast({ title: "Torre Creada", description: `La torre "${data.nombreTorre}" ha sido creada en la etapa ${etapaNombre}.` });
      form.reset();
      fetchTorres(); 
    } catch (error) {
      console.error("Error creating torre:", error);
      toast({ title: "Error al Crear Torre", description: "No se pudo crear la torre.", variant: "destructive" });
    }
  }
  
  const handleDeleteTorre = async (torreId: string) => {
    if (isSupervisor) {
      toast({ title: "Acción no permitida", description: "Los supervisores no pueden eliminar torres.", variant: "destructive"});
      return;
    }
    if (!condominioNombre || !etapaNombre || !torreId) return;
    // TODO: Add confirmation, potentially with manager key
    if (confirm(`¿Estás seguro de que quieres eliminar la torre "${torreId}" de la etapa "${etapaNombre}"? Esta acción no se puede deshacer y también eliminará todos los departamentos asociados (funcionalidad futura).`)) {
      try {
        await deleteDoc(doc(db, "condominios", condominioNombre, "etapas", etapaNombre, "torres", torreId));
        toast({ title: "Torre Eliminada", description: `La torre "${torreId}" ha sido eliminada.` });
        fetchTorres(); 
      } catch (error) {
        console.error("Error deleting torre:", error);
        toast({ title: "Error al Eliminar Torre", description: "No se pudo eliminar la torre.", variant: "destructive" });
      }
    }
  };

  const handleDownloadTemplate = () => {
    const worksheetData = [
      ["Torre", "Departamento", "Cochera", "Nombre titular", "Nombre inquilino", "correo", "celular", "m2 departamento"],
    ];
    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
    worksheet['!cols'] = [
        { wch: 20 }, 
        { wch: 15 }, 
        { wch: 10 }, 
        { wch: 25 }, 
        { wch: 25 }, 
        { wch: 30 }, 
        { wch: 15 }, 
        { wch: 15 }  
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "PlantillaTorresDeptos");
    
    const fileName = `Plantilla_Torres_Departamentos${condominio ? `_${condominio.nombre.replace(/\s+/g, '_')}` : ''}${etapa ? `_Etapa_${etapa.nombre.replace(/\s+/g, '_')}`: ''}.xlsx`;
    XLSX.writeFile(workbook, fileName);
    toast({
      title: "Plantilla Descargada",
      description: `Se ha descargado el archivo "${fileName}".`
    });
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      setSelectedExcelFile(event.target.files[0]);
      toast({ title: "Archivo Seleccionado", description: event.target.files[0].name });
    } else {
      setSelectedExcelFile(null);
    }
  };

  const handleProcessUpload = async () => {
    if (isSupervisor) {
      toast({ title: "Acción no permitida", description: "Los supervisores no pueden cargar archivos masivos.", variant: "destructive"});
      return;
    }
    if (!selectedExcelFile) {
      toast({ title: "Error", description: "No se ha seleccionado ningún archivo.", variant: "destructive" });
      return;
    }
    if (!condominioNombre || !etapaNombre) {
      toast({ title: "Error", description: "No se ha cargado la información del condominio o etapa.", variant: "destructive" });
      return;
    }

    setIsProcessingUpload(true);
    toast({ title: "Procesando Archivo...", description: "Por favor espera." });

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const data = event.target?.result;
        if (!data) {
          throw new Error("No se pudo leer el archivo.");
        }
        const workbook = XLSX.read(data, { type: "array" });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: "" }); 

        if (jsonData.length < 1) { 
          toast({ title: "Archivo Vacío", description: "El archivo no contiene datos.", variant: "destructive" });
          setIsProcessingUpload(false);
          return;
        }
        
        const headers = (jsonData[0] as string[]).map(h => h.trim());
        const expectedHeaders = ["Torre", "Departamento", "Cochera", "Nombre titular", "Nombre inquilino", "correo", "celular", "m2 departamento"];
        
        const missingHeaders = expectedHeaders.filter((eh, i) => headers[i] !== eh);
        if (missingHeaders.length > 0 || headers.length < expectedHeaders.length) {
           toast({ 
             title: "Encabezados Incorrectos o Faltantes", 
             description: `El archivo no tiene los encabezados esperados en el orden correcto. Faltan o son incorrectos: ${missingHeaders.join(", ")}. Los esperados son: ${expectedHeaders.join(", ")}. Por favor, revise la plantilla.`, 
             variant: "destructive",
             duration: 10000 
           });
           setIsProcessingUpload(false);
           return;
        }

        const rows = jsonData.slice(1).filter(row => (row as any[]).some(cell => cell !== null && cell !== undefined && cell !== "")); 
        
        if (rows.length === 0) {
           toast({ title: "Sin Datos", description: "El archivo no contiene filas de datos después de los encabezados.", variant: "destructive" });
           setIsProcessingUpload(false);
           return;
        }

        console.log("Datos del Excel (Filas) para Etapa:", etapaNombre, "Condominio:", condominioNombre, rows);
        console.log("Encabezados Detectados:", headers);
        
        // TODO: Implement Firestore batch write to create/update torres and their departments within this etapa
        // For now, just logging the data.
        toast({ 
            title: "Procesamiento Preliminar Completo", 
            description: `Se ${rows.length === 1 ? 'extrajo 1 fila' : `extrajeron ${rows.length} filas`} del Excel. Revisa la consola del navegador para ver los datos. El guardado en base de datos es un paso futuro.` 
        });
        
        setSelectedExcelFile(null); 
        if (fileInputRef.current) fileInputRef.current.value = "";

      } catch (parseError: any) {
        console.error("Error parsing Excel file:", parseError);
        toast({ title: "Error al Procesar Archivo", description: `Hubo un problema al leer el archivo Excel: ${parseError.message}`, variant: "destructive" });
      } finally {
        setIsProcessingUpload(false);
      }
    };
    reader.onerror = () => {
      toast({ title: "Error", description: "No se pudo leer el archivo seleccionado.", variant: "destructive" });
      setIsProcessingUpload(false);
    };
    reader.readAsArrayBuffer(selectedExcelFile);
  };


  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-screen">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">Cargando datos de la etapa...</p>
      </div>
    );
  }

  if (notFound || !condominio || !etapa) {
    return (
      <div className="flex flex-col items-center justify-center h-screen text-center">
        <AlertTriangle className="h-16 w-16 text-destructive mb-4" />
        <h2 className="text-2xl font-semibold mb-2">Información no Encontrada</h2>
        <p className="text-muted-foreground mb-6">
          No se pudo cargar la información del condominio o la etapa especificada.
        </p>
        <Link href="/condominio" passHref><Button variant="outline"><ArrowLeft className="mr-2 h-4 w-4" /> Volver a Gestión de Condominios</Button></Link>
      </div>
    );
  }

  return (
    <ProtectedRouteClient expectedRole={role === 'supervisor' ? "supervisor" : "gerente"}>
      <div className="flex flex-col gap-3 sm:gap-4 md:gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3">
          <div className="bg-secondary p-1.5 sm:p-2 md:p-3 rounded-lg shadow-md flex-grow min-w-0 w-full">
            <div className="flex items-center gap-1 sm:gap-2">
              <Building2 className="h-5 w-5 sm:h-6 md:h-7 text-primary flex-shrink-0" />
              <h1 className="text-lg sm:text-xl md:text-2xl font-bold text-foreground whitespace-normal" title={`Gestionar Torres: ${etapa.nombre} (Condominio: ${condominio.nombre})`}>
                Torres en Etapa: {etapa.nombre} (Condominio: {condominio.nombre})
              </h1>
            </div>
          </div>
          <Link href={`/condominio/${encodeURIComponent(condominio.nombre)}/etapas`} passHref className="flex-shrink-0 w-full sm:w-auto">
            <Button variant="outline" className="w-full sm:w-auto"><ArrowLeft className="mr-2 h-4 w-4" /> Volver a Etapas</Button>
          </Link>
        </div>

        <Card className="shadow-lg w-full">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><FileUp className="h-5 w-5 text-primary"/>Carga Masiva desde Excel</CardTitle>
            <CardDescription className="text-justify whitespace-normal">
              Sube un archivo Excel (.xlsx, .xls) con la lista de torres y sus departamentos para la etapa actual: <span className="font-semibold">{etapa.nombre}</span>. 
              Usa la plantilla descargada para asegurar el formato correcto.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <fieldset disabled={isSupervisor}>
              <div className="flex flex-col sm:flex-row gap-4 items-center">
                  <Button variant="outline" className="w-full sm:w-auto" onClick={handleDownloadTemplate} disabled={isSupervisor}>
                      <FileDown className="mr-2 h-4 w-4" /> Descargar Plantilla Excel
                  </Button>
                  <div className="w-full sm:flex-1">
                      <Label htmlFor="excel-file-torres" className="sr-only">Seleccionar archivo Excel</Label>
                      <Input 
                        id="excel-file-torres" 
                        ref={fileInputRef}
                        type="file" 
                        accept=".xlsx, .xls" 
                        onChange={handleFileChange}
                        disabled={isSupervisor || isProcessingUpload}
                      />
                  </div>
              </div>
              <Button onClick={handleProcessUpload} disabled={isSupervisor || isProcessingUpload || !selectedExcelFile} className="w-full mt-4">
                  {isProcessingUpload ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileUp className="mr-2 h-4 w-4" />}
                  {isProcessingUpload ? "Procesando..." : "Subir y Procesar Archivo"}
              </Button>
            </fieldset>
            {isSupervisor && (
                <p className="text-xs text-destructive mt-2 text-center">Los supervisores no pueden realizar cargas masivas.</p>
            )}
            <p className="text-xs text-muted-foreground text-center whitespace-normal">
              El procesamiento cargará las torres y departamentos para la etapa <span className="font-semibold">{etapa.nombre}</span>. El guardado en base de datos es un paso futuro.
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-lg w-full">
          <CardHeader>
            <CardTitle>Añadir Nueva Torre Manualmente a Etapa: {etapa.nombre}</CardTitle>
            <CardDescription className="whitespace-normal">Ingresa el nombre para una nueva torre en {condominio.nombre}, Etapa {etapa.nombre}.</CardDescription>
          </CardHeader>
          <CardContent>
            <fieldset disabled={isSupervisor}>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmitTorre)} className="flex flex-col sm:flex-row gap-4 items-start">
                  <FormField
                    control={form.control}
                    name="nombreTorre"
                    render={({ field }) => (
                      <FormItem className="flex-grow w-full sm:w-auto">
                        <FormLabel htmlFor="nombreTorre" className="sr-only">Nombre de la Torre</FormLabel>
                        <FormControl>
                          <Input id="nombreTorre" placeholder="Ej: Torre A, Torre Norte" {...field} disabled={isSupervisor} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button type="submit" disabled={isSupervisor || form.formState.isSubmitting} className="w-full sm:w-auto flex-shrink-0">
                    {form.formState.isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlusCircle className="mr-2 h-4 w-4" />}
                    Añadir Torre
                  </Button>
                </form>
              </Form>
            </fieldset>
             {isSupervisor && (
                <p className="text-xs text-destructive mt-2">Los supervisores no pueden añadir torres manualmente.</p>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-lg w-full mt-4 sm:mt-6">
          <CardHeader>
            <CardTitle>Torres Existentes en Etapa: {etapa.nombre}</CardTitle>
             <CardDescription className="whitespace-normal">
              Condominio: {condominio.nombre}
              {condominio.numeroEtapas && (
                <span className="ml-2">
                  <Layers className="inline-block h-4 w-4 mr-1 text-muted-foreground" />
                  Total Etapas: {condominio.numeroEtapas}
                </span>
              )}
              {condominio.numeroTorres && (
                <span className="ml-2">
                  <Building2 className="inline-block h-4 w-4 mr-1 text-muted-foreground" />
                  Total Torres (Condominio): {condominio.numeroTorres}
                </span>
              )}
              <span className="ml-2">
                <Hash className="inline-block h-4 w-4 mr-1 text-muted-foreground" />
                Total Unidades (Condominio): {condominio.numeroUnidades}
              </span>
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoadingTorres ? (
              <div className="flex justify-center items-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <p className="ml-3 text-muted-foreground">Cargando torres...</p>
              </div>
            ) : torresList.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                No hay torres creadas para esta etapa aún.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {torresList.map((torre) => (
                  <Card key={torre.id} className="shadow-md flex flex-col">
                    <CardHeader className="flex-grow">
                      <CardTitle className="flex items-center gap-2">
                        <Building2 className="h-5 w-5 text-primary flex-shrink-0" />
                        <span title={torre.nombre} className="whitespace-normal">{torre.nombre}</span>
                      </CardTitle>
                    </CardHeader>
                    <CardFooter className="flex flex-col gap-2 pt-4 mt-auto">
                       <Link href={`/condominio/${encodeURIComponent(condominioNombre!)}/etapas/${encodeURIComponent(etapaNombre!)}/torres/${encodeURIComponent(torre.id)}/departamentos`} passHref className="w-full">
                        <Button 
                            variant="outline" 
                            size="sm" 
                            className="w-full h-auto py-1.5 text-xs flex items-center justify-center whitespace-normal text-center leading-tight"
                        >
                          Gestionar Departamentos
                        </Button>
                      </Link>
                      <Button 
                        variant="destructive" 
                        size="sm"
                        onClick={() => handleDeleteTorre(torre.id)} 
                        className="w-full h-auto py-1.5 text-xs flex items-center justify-center whitespace-normal text-center leading-tight"
                        disabled={isSupervisor}
                      >
                        Eliminar Torre
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </ProtectedRouteClient>
  );
}
