
"use client";

import ProtectedRouteClient from "@/components/auth/ProtectedRouteClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { User, ShieldAlert, UserCheck, UserX, Building, Coins, Droplets, FileCog, UsersRound, Settings2, AlertTriangle, LayoutGrid, BarChart3, Megaphone, HelpCircle, BookOpenText, ExternalLink } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import * as React from "react";
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, updateDoc, Timestamp } from 'firebase/firestore';
import Link from "next/link";
import { useCondominio } from "@/contexts/CondominioContext"; 
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";

interface PendingAdmin {
  id: string;
  email: string;
  name?: string;
  requestDate?: string;
}

interface DashboardCardProps {
  title: string;
  description: string;
  icon: React.ElementType;
  link?: string;
  buttonText?: string;
  className?: string;
  action?: () => void;
  buttonVariant?: "default" | "outline" | "secondary" | "ghost" | "link" | "destructive";
}

const DashboardCard: React.FC<DashboardCardProps> = ({ title, description, icon: Icon, link, buttonText, className, action, buttonVariant = "outline" }) => (
  <Card className={cn("shadow-lg rounded-xl hover:shadow-2xl transition-shadow duration-300 flex flex-col", className)}>
    <CardHeader className="flex flex-row items-center justify-between pb-3 pt-4 px-4">
      <CardTitle className="text-base font-semibold text-foreground">{title}</CardTitle>
      <Icon className="h-5 w-5 text-primary" />
    </CardHeader>
    <CardContent className="px-4 pb-4 flex-grow">
      <p className="text-xs text-muted-foreground text-justify">{description}</p>
    </CardContent>
    {(link || action) && (
      <CardFooter className="px-4 pb-4 pt-0 mt-auto">
        {link && !action ? (
          <Link href={link} className="w-full">
            <Button variant={buttonVariant} size="sm" className="w-full rounded-lg text-xs py-1 h-auto">
              {buttonText || "Ir a la sección"}
            </Button>
          </Link>
        ) : action ? (
          <Button variant={buttonVariant} size="sm" className="w-full rounded-lg text-xs py-1 h-auto" onClick={action}>
            {buttonText || "Realizar acción"}
          </Button>
        ) : null}
      </CardFooter>
    )}
  </Card>
);


export default function ManagerDashboardPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { selectedCondominio, isLoadingCondominio } = useCondominio(); 
  const [pendingAdmins, setPendingAdmins] = React.useState<PendingAdmin[]>([]);
  const [isLoadingAdmins, setIsLoadingAdmins] = React.useState(true);
  const [isTutorialOpen, setIsTutorialOpen] = React.useState(false);

  const fetchPendingAdmins = React.useCallback(async () => {
    setIsLoadingAdmins(true);
    try {
      const q = query(collection(db, "users"), where("role", "==", "pending_approval"));
      const querySnapshot = await getDocs(q);
      const fetchedAdmins: PendingAdmin[] = [];
      querySnapshot.forEach((docSnap) => {
        const data = docSnap.data();
        fetchedAdmins.push({
          id: docSnap.id,
          email: data.email,
          name: data.name || data.email.split('@')[0],
          requestDate: data.createdAt instanceof Timestamp ? data.createdAt.toDate().toLocaleDateString() : 'N/A',
        });
      });
      setPendingAdmins(fetchedAdmins);
    } catch (error) {
      console.error("Error loading pending admins from Firestore:", error);
      toast({
        title: "Error al Cargar Aprobaciones",
        description: "No se pudieron cargar las solicitudes pendientes desde Firestore.",
        variant: "destructive",
      });
      setPendingAdmins([]);
    } finally {
      setIsLoadingAdmins(false);
    }
  }, [toast]);

  React.useEffect(() => {
    fetchPendingAdmins();
  }, [fetchPendingAdmins]);

  const handleApproveAdmin = async (adminId: string, adminEmail: string) => {
    try {
      const adminDocRef = doc(db, "users", adminId);
      await updateDoc(adminDocRef, { role: "admin" });
      setPendingAdmins(prevAdmins => prevAdmins.filter(admin => admin.id !== adminId));
      toast({
        title: "Administrador Aprobado",
        description: `El administrador ${adminEmail} ha sido aprobado. Ahora podrá iniciar sesión.`,
      });
    } catch (error) {
      console.error("Error approving admin in Firestore:", error);
      toast({
        title: "Error al Aprobar",
        description: "No se pudo aprobar al administrador en Firestore.",
        variant: "destructive",
      });
    }
  };

  const handleRejectAdmin = async (adminId: string, adminEmail: string) => {
     try {
      const adminDocRef = doc(db, "users", adminId);
      await updateDoc(adminDocRef, { role: "rejected" });
      setPendingAdmins(prevAdmins => prevAdmins.filter(admin => admin.id !== adminId));
      toast({
        title: "Solicitud Rechazada",
        description: `La solicitud del administrador ${adminEmail} ha sido rechazada.`,
        variant: "default",
      });
    } catch (error) {
      console.error("Error rejecting admin in Firestore:", error);
      toast({
        title: "Error al Rechazar",
        description: "No se pudo rechazar la solicitud del administrador en Firestore.",
        variant: "destructive",
      });
    }
  };

  return (
    <ProtectedRouteClient expectedRole="manager">
      <div className="flex flex-col gap-6">
        <div className="bg-secondary p-4 rounded-2xl shadow-md">
          <div className="flex items-center gap-3">
            <LayoutGrid className="h-7 w-7 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">Central de Operaciones</h1>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Bienvenido, {user?.email?.split('@')[0] || 'Gerente'}. Desde aquí puedes supervisar y gestionar los condominios.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {isLoadingCondominio ? (
            <Card className="shadow-lg rounded-2xl p-6 text-center lg:col-span-1">
              <UserX className="mx-auto h-10 w-10 text-muted-foreground animate-pulse" />
              <p className="text-muted-foreground mt-2">Cargando estado del condominio...</p>
            </Card>
          ) : selectedCondominio ? (
            <Card className="shadow-lg rounded-2xl border-2 border-primary/50 bg-primary/5 lg:col-span-1">
              <CardHeader>
                <CardTitle className="text-xl text-primary flex items-center gap-2">
                  <Building className="h-6 w-6" />
                  Condominio Activo: {selectedCondominio.nombre}
                </CardTitle>
                <CardDescription className="text-primary/80">
                  {selectedCondominio.direccion}. Actualmente gestionando este condominio.
                </CardDescription>
              </CardHeader>
              <CardFooter>
                <Link href="/condominio">
                  <Button variant="outline" size="sm" className="rounded-lg border-primary/50 text-primary hover:bg-primary/10">Cambiar / Ver Detalles</Button>
                </Link>
              </CardFooter>
            </Card>
          ) : (
            <Card className="shadow-lg rounded-2xl p-6 text-center bg-amber-50 border-amber-300 lg:col-span-1">
              <AlertTriangle className="mx-auto h-10 w-10 text-amber-600" />
              <p className="mt-2 font-semibold text-amber-700">Ningún condominio activo seleccionado</p>
              <p className="text-sm text-amber-600">Selecciona un condominio para activar todas las funciones.</p>
              <Link href="/condominio" className="mt-3 inline-block">
                  <Button variant="outline" className="rounded-lg border-amber-500 text-amber-700 hover:bg-amber-100">
                      Ir a Gestión de Condominios
                  </Button>
              </Link>
            </Card>
          )}

          <Card className="shadow-lg rounded-2xl lg:col-span-1">
            <CardHeader>
                <CardTitle className="text-xl text-accent-foreground flex items-center gap-2">
                    <BookOpenText className="h-6 w-6 text-accent" />
                    Guía Rápida
                </CardTitle>
                <CardDescription className="text-accent-foreground/80">
                    Aprende a usar las funciones principales de CorperuOne.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <p className="text-xs text-muted-foreground text-justify mb-3">
                    Consulta el tutorial paso a paso para configurar tu condominio, registrar consumos, gestionar la facturación y personalizar la aplicación.
                </p>
            </CardContent>
            <CardFooter>
                <Button onClick={() => setIsTutorialOpen(true)} variant="outline" size="sm" className="w-full rounded-lg">
                    <HelpCircle className="mr-2 h-4 w-4" /> Abrir Tutorial
                </Button>
            </CardFooter>
          </Card>
        </div>


        <Dialog open={isTutorialOpen} onOpenChange={setIsTutorialOpen}>
            <DialogContent className="sm:max-w-3xl max-h-[90vh] flex flex-col">
                <DialogHeader>
                    <DialogTitle className="text-2xl">Guía Rápida de CorperuOne</DialogTitle>
                    <DialogDescription>Sigue estos pasos para gestionar tu condominio eficientemente.</DialogDescription>
                </DialogHeader>
                <ScrollArea className="flex-grow basis-0 pr-4 -mr-2">
                  <div className="space-y-6 text-sm text-foreground/90 py-4">
                    <section>
                      <h3 className="text-lg font-semibold text-primary mb-2">1. Configuración Inicial del Condominio</h3>
                      <ol className="list-decimal list-inside space-y-3 pl-4">
                        <li>
                          <strong>Crear un Condominio:</strong>
                          <ul className="list-disc list-inside pl-4 mt-1 text-xs text-muted-foreground space-y-0.5">
                            <li>Ve a <strong className="text-foreground/80">Gestión de Condominios</strong> (desde el menú lateral o el acceso directo del panel).</li>
                            <li>Haz clic en <strong className="text-foreground/80">Crear Nuevo Condominio</strong>.</li>
                            <li>Completa los detalles: nombre (único), dirección. Opcionalmente: datos bancarios (cuenta, CCI, titular, banco), email del administrador designado, y opciones de cálculo (porcentaje o mancomunado). Si activas "Cálculo por Porcentaje", debes ingresar el metraje total del condominio.</li>
                            <li>Guarda. El condominio recién creado se volverá el activo.</li>
                          </ul>
                        </li>
                        <li>
                          <strong>Definir Estructura (Etapas, Torres, Departamentos):</strong>
                          <p className="text-xs text-muted-foreground mt-1 mb-1">Tienes dos opciones: manual o carga masiva.</p>
                          
                          <p className="text-sm text-foreground/90 mt-2 mb-1"><strong>Opción A: Configuración Manual</strong></p>
                          <ul className="list-disc list-inside pl-4 mt-1 text-xs text-muted-foreground space-y-0.5">
                            <li>En <strong className="text-foreground/80">Gestión de Condominios</strong>, para el condominio activo, haz clic en <strong className="text-foreground/80">Gestionar Etapas</strong>.</li>
                            <li><strong>Crear Etapa:</strong> Ingresa un identificador (ej: "1", "A") para la etapa. El sistema le antepondrá "Etapa ". Haz clic en <strong className="text-foreground/80">Añadir Etapa</strong>.</li>
                            <li><strong>Crear Torres:</strong> En la lista de etapas, para la etapa deseada, haz clic en <strong className="text-foreground/80">Gestionar Torres</strong>. Ingresa un identificador para la torre (ej: "A", "Norte"). El sistema le antepondrá "Torre ". Haz clic en <strong className="text-foreground/80">Añadir Torre</strong>.</li>
                            <li><strong>Crear Departamentos:</strong> En la lista de torres, para la torre deseada, haz clic en <strong className="text-foreground/80">Gestionar Departamentos</strong>.
                              <ul className="list-circle list-inside pl-4 mt-1 space-y-0.5">
                                <li>Muestra el formulario de registro.</li>
                                <li>Ingresa el número del departamento (ej: "101"; se combinará con el identificador de la torre para el ID final, ej: "A-101"), datos del propietario (nombre, correo, celular), y opcionalmente nombre del inquilino.</li>
                                <li>En "Unidades Inmobiliarias Adicionales", <strong className="text-foreground/80">debes registrar el área del departamento principal como una unidad de tipo "departamento"</strong>. También puedes añadir otras unidades como estacionamientos o depósitos con sus respectivas áreas y números.</li>
                                <li>Guarda. Repite para todos los departamentos de la torre.</li>
                              </ul>
                            </li>
                          </ul>
                          
                          <p className="text-sm text-foreground/90 mt-3 mb-1"><strong>Opción B: Carga Masiva con Excel</strong></p>
                          <ul className="list-disc list-inside pl-4 mt-1 text-xs text-muted-foreground space-y-0.5">
                            <li>En <strong className="text-foreground/80">Gestión de Condominios</strong> {"->"} <strong className="text-foreground/80">Gestionar Etapas</strong> del condominio activo.</li>
                            <li>Haz clic en <strong className="text-foreground/80">Descargar Plantilla Excel (Estructura Completa)</strong>.</li>
                            <li>Abre el archivo Excel. Las columnas son: Etapa, Torre, Numero de departamento, Propietario, Inquilino, Correo electrónico, Celular, y hasta 3 bloques para unidades adicionales (Tipo Unidad X, Numero Unidad X, m2 Unidad X).</li>
                            <li><strong className="text-foreground/80">Importante:</strong>
                              <ul className="list-circle list-inside pl-4 mt-0.5">
                                <li>Para "Etapa" y "Torre", solo ingresa el identificador (ej: "1", "A"). El sistema antepondrá "Etapa " o "Torre ".</li>
                                <li>El "Numero de departamento" se combinará con el identificador de la torre para el ID único (ej: Si Torre es "A" y Numero depto es "101", el ID será "A-101").</li>
                                <li><strong className="text-destructive-foreground bg-destructive/70 px-1 rounded">El área del departamento principal DEBE registrarse como la primera "Unidad Adicional" con Tipo "departamento"</strong>.</li>
                                <li>Los tipos de unidad válidos son: `departamento`, `estacionamiento`, `deposito`.</li>
                              </ul>
                            </li>
                            <li>Completa la plantilla con toda la información.</li>
                            <li>Vuelve a la página "Gestionar Etapas" y en la sección "Carga Masiva de Estructura", selecciona tu archivo Excel y haz clic en <strong className="text-foreground/80">Subir y Procesar Archivo de Estructura</strong>.</li>
                            <li>El sistema creará las etapas, torres y departamentos según el archivo. Los elementos duplicados (por nombre/ID) se omitirán.</li>
                          </ul>
                        </li>
                      </ol>
                    </section>

                    <section>
                      <h3 className="text-lg font-semibold text-primary mb-2">2. Registro de Consumos y Facturación</h3>
                      <ol className="list-decimal list-inside space-y-3 pl-4">
                        <li>
                          <strong>Configurar Días de Facturación (Importante):</strong>
                          <ul className="list-disc list-inside pl-4 mt-1 text-xs text-muted-foreground">
                            <li>Ve a <strong className="text-foreground/80">Mi Condominio</strong> desde el menú lateral (o "Configurar Ciclo de Facturación" desde el panel de gerente).</li>
                            <li>Establece el "DÍA DE EMISIÓN DE RECIBOS", "DÍA DE VENCIMIENTO DE RECIBOS", "DÍA DE INICIO DE MOROSIDAD" y el "PLAZO CORTE DE SERVICIOS".</li>
                            <li>Haz clic en <strong className="text-foreground/80">Establecer Días</strong>. Esta configuración es crucial para el cálculo automático de fechas en los recibos y en la creación de conceptos de gasto.</li>
                          </ul>
                        </li>
                        <li>
                          <strong>Registro de Contómetro (Consumo de Agua):</strong>
                          <ul className="list-disc list-inside pl-4 mt-1 text-xs text-muted-foreground">
                            <li>Ve a <strong className="text-foreground/80">Registro Contómetro</strong>.</li>
                            <li>Selecciona el departamento de la lista desplegable.</li>
                            <li>En la sección "Lectura Actual", ingresa la lectura del medidor (ej: 123.456) y opcionalmente adjunta una foto (subiendo o tomando con la cámara).</li>
                            <li>Opcionalmente, en "Lectura Anterior", ingresa la lectura anterior, su fecha y una foto.</li>
                            <li>Haz clic en <strong className="text-foreground/80">Guardar Lectura(s)</strong>. Repite para todos los departamentos con medidor.</li>
                          </ul>
                        </li>
                        <li>
                          <strong>Facturación Individual (Conceptos de Gasto):</strong>
                          <ul className="list-disc list-inside pl-4 mt-1 text-xs text-muted-foreground">
                            <li>Ve a <strong className="text-foreground/80">Facturación Individual</strong>.</li>
                            <li>Para crear un nuevo concepto de gasto para el mes actual:
                              <ul className="list-circle list-inside pl-4 mt-1 space-y-0.5">
                                <li><strong>Nombre y Tipo:</strong> Ingresa un nombre descriptivo (ej: "Mantenimiento General Enero", "Cuota Extraordinaria Pintado"). Selecciona el "Tipo de Concepto" (Suministro, Cuota Fija, Otros). Si eliges "Otros", especifica el tipo en el campo que aparece.</li>
                                <li><strong>Alcance:</strong> Define si el concepto aplica a "Todo Condominio", a una "Etapa" específica (seleccionándola) o a una "Torre" específica (seleccionando primero la etapa y luego la torre).</li>
                                <li><strong>Monto:</strong> Ingresa el "Monto Total Gasto". Si este gasto se va a dividir equitativamente entre varios departamentos, ingresa el "N° Deptos. para División". El sistema calculará y mostrará el "S/. por Depto. (Calculado)". Si el monto es por departamento, deja "N° Deptos." vacío o en 0, y el monto total será el monto por departamento.</li>
                                <li><strong>Frecuencia:</strong> Elige si el concepto se "Eliminará al Facturar" (para gastos únicos) o se "Renovará Mensual" (para gastos recurrentes). La fecha estimada de procesamiento (eliminación o renovación) se mostrará según la configuración de días de facturación que estableciste en "Mi Condominio".</li>
                                <li>Haz clic en <strong className="text-foreground/80">Crear Concepto</strong>. Aparecerá en la tabla "Conceptos de Gasto Guardados (Mes Actual)".</li>
                              </ul>
                            </li>
                          </ul>
                        </li>
                      </ol>
                    </section>
                    
                    <section>
                      <h3 className="text-lg font-semibold text-primary mb-2">3. Generación y Envío de Recibos</h3>
                      <ol className="list-decimal list-inside space-y-3 pl-4">
                        <li>
                          <strong>Procesar Recibos / Emisión (Funcionalidad futura):</strong>
                           <ul className="list-disc list-inside pl-4 mt-1 text-xs text-muted-foreground">
                              <li>(Esta funcionalidad aún está en desarrollo). La idea es que haya una sección para "Procesar Recibos" donde seleccionarías el mes a facturar.</li>
                              <li>El sistema tomaría los conceptos de gasto activos, consumos de agua registrados y generaría automáticamente los recibos para cada departamento.</li>
                           </ul>
                        </li>
                        <li>
                          <strong>Visualización y Descarga de Recibo (jsPDF):</strong>
                          <ul className="list-disc list-inside pl-4 mt-1 text-xs text-muted-foreground">
                            <li>Ve a <strong className="text-foreground/80">Recibo Usuario</strong>.</li>
                            <li>Selecciona el departamento de la lista desplegable para el cual deseas ver o generar el recibo.</li>
                            <li>Se mostrará una vista previa del recibo con los datos actuales del condominio, departamento, fechas configuradas, y ejemplos de consumo y cargos. Las fotos de contómetro (si existen) también se mostrarán.</li>
                            <li>Haz clic en <strong className="text-foreground/80">Descargar PDF</strong> para generar y bajar el recibo en formato PDF. Este PDF es generado usando la librería jsPDF.</li>
                            <li>Opcionalmente, puedes usar <strong className="text-foreground/80">Enviar por Correo</strong> para abrir tu cliente de correo predeterminado con un borrador (deberás adjuntar el PDF manualmente).</li>
                          </ul>
                        </li>
                      </ol>
                    </section>

                    <section>
                      <h3 className="text-lg font-semibold text-primary mb-2">4. Personalización de la Aplicación</h3>
                       <ol className="list-decimal list-inside space-y-3 pl-4">
                        <li>
                          <strong>Cambiar Tema (Claro/Oscuro/Sistema):</strong>
                          <ul className="list-disc list-inside pl-4 mt-1 text-xs text-muted-foreground">
                            <li>En la barra lateral izquierda, en la parte inferior, encontrarás un botón con un ícono de sol (tema claro) o luna (tema oscuro).</li>
                            <li>Haz clic en él para desplegar las opciones: "Claro", "Oscuro" o "Sistema" (que sigue la configuración de tu sistema operativo).</li>
                          </ul>
                        </li>
                        <li>
                          <strong>Cambiar Paletas de Colores:</strong>
                          <ul className="list-disc list-inside pl-4 mt-1 text-xs text-muted-foreground">
                            <li>En la barra lateral, haz clic en "Ajustes Menú" (el ícono de engranaje <Settings2 className="inline h-3 w-3"/>).</li>
                            <li>Se abrirá un diálogo. En la sección "Paleta de Colores", verás varias opciones (Kossli Original, Oceánico, Bosque, etc.).</li>
                            <li>Selecciona tu paleta preferida. Los colores de la interfaz cambiarán instantáneamente para previsualizar.</li>
                            <li>Haz clic en <strong className="text-foreground/80">Aplicar Ajustes</strong> para guardar tu selección (aunque el cambio es visualmente inmediato, "Aplicar" confirma la persistencia).</li>
                          </ul>
                        </li>
                         <li>
                          <strong>Ancho de Barra Lateral:</strong>
                          <ul className="list-disc list-inside pl-4 mt-1 text-xs text-muted-foreground">
                            <li>Dentro de "Ajustes Menú", también puedes modificar el ancho de la barra lateral cuando está expandida y cuando está colapsada.</li>
                            <li>Usa los deslizadores o ingresa valores numéricos en píxeles (px). El equivalente en 'rem' se muestra.</li>
                            <li>Haz clic en <strong className="text-foreground/80">Aplicar Ajustes</strong> para guardar los cambios.</li>
                          </ul>
                        </li>
                        <li>
                          <strong>Subir Logo para Recibos:</strong>
                          <ul className="list-disc list-inside pl-4 mt-1 text-xs text-muted-foreground">
                            <li>Asegúrate de tener un condominio seleccionado como activo.</li>
                            <li>En "Ajustes Menú", busca la sección "Logo para Recibos".</li>
                            <li>Haz clic en <strong className="text-foreground/80">Seleccionar Archivo</strong> y elige una imagen desde tu computadora (formatos comunes como PNG, JPG, SVG, GIF son aceptados; tamaño máximo recomendado 2MB). Se recomienda una relación de aspecto de 2:1 (ancho:alto) o 1:1 para mejor visualización.</li>
                            <li>Una vez seleccionado, haz clic en <strong className="text-foreground/80">Guardar Logo</strong>. Este logo aparecerá en la cabecera de los PDF de los recibos.</li>
                            <li>Si ya existe un logo, puedes eliminarlo con <strong className="text-foreground/80">Eliminar Logo Actual</strong>.</li>
                          </ul>
                        </li>
                      </ol>
                    </section>
                     <p className="text-xs text-center text-muted-foreground pt-4">
                      ¡Explora las demás secciones como "Pago Recibos" y las "Zonas de Reserva" (Gimnasio, SUM, Parrillas, Yoga) a medida que se completen y habiliten todas sus funcionalidades!
                    </p>
                  </div>
                </ScrollArea>
                <DialogFooter className="pt-2">
                    <DialogClose asChild>
                        <Button variant="outline" className="rounded-lg">Cerrar Tutorial</Button>
                    </DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <DashboardCard
            title="Gestión de Condominios"
            description="Crea, edita, elimina y selecciona el condominio activo para la gestión."
            icon={Building}
            link="/condominio"
            buttonText="Administrar Condominios"
          />
          <DashboardCard
            title="Configurar Estructura"
            description="Define etapas, torres y departamentos para el condominio activo."
            icon={UsersRound}
            link={selectedCondominio ? `/condominio/${encodeURIComponent(selectedCondominio.id || selectedCondominio.nombre)}/etapas` : "/condominio"}
            buttonText="Gestionar Estructura"
          />
          <DashboardCard
            title="Configuración de Recibos"
            description="Establece las fechas de emisión, vencimiento y otros parámetros para la facturación."
            icon={FileCog}
            link="/mi-edificio"
            buttonText="Configurar Ciclo de Facturación"
          />
          <DashboardCard
            title="Registro de Consumos"
            description="Ingresa las lecturas de los contometros de agua para cada departamento."
            icon={Droplets}
            link="/facturacion-agua"
            buttonText="Registrar Lecturas"
          />
          <DashboardCard
            title="Conceptos de Gasto"
            description="Define y gestiona los conceptos de gasto recurrentes o únicos para la facturación."
            icon={Coins}
            link="/facturacion-individual"
            buttonText="Gestionar Conceptos"
          />
           <DashboardCard
            title="Emitir y Ver Recibos"
            description="Genera, visualiza y descarga los recibos de los residentes."
            icon={Settings2} 
            link="/recibo-usuario" 
            buttonText="Procesar Recibos"
          />
        </div>
        
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mt-1">
            <DashboardCard
              title="Reportes y Estadísticas"
              description="Visualiza informes sobre pagos, morosidad, consumos y más. (Próximamente)"
              icon={BarChart3}
              buttonText="Ver Reportes"
              buttonVariant="outline"
            />
            <DashboardCard
              title="Comunicados"
              description="Envía anuncios y notificaciones a los residentes del condominio. (Próximamente)"
              icon={Megaphone}
              buttonText="Gestionar Comunicados"
              buttonVariant="outline"
            />
        </div>


        <Card className="shadow-lg w-full rounded-2xl">
          <CardHeader className="flex flex-row items-center gap-2 px-4 pt-4 pb-3">
            <ShieldAlert className="h-5 w-5 text-primary" />
            <CardTitle className="text-base font-semibold">Aprobaciones de Administradores Pendientes</CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            {isLoadingAdmins ? (
              <p className="text-xs text-muted-foreground text-center py-3">Cargando solicitudes...</p>
            ) : pendingAdmins.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-3">
                No hay solicitudes de aprobación de administrador pendientes en este momento.
              </p>
            ) : (
              <div className="space-y-3">
                {pendingAdmins.map((admin) => (
                  <Card key={admin.id} className="p-3 shadow-sm rounded-lg">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                      <div>
                        <p className="text-sm font-medium text-foreground">{admin.name || 'Sin nombre asignado'}</p>
                        <p className="text-xs text-muted-foreground">{admin.email}</p>
                        {admin.requestDate && (
                          <p className="text-[10px] text-muted-foreground/80">Solicitado: {admin.requestDate}</p>
                        )}
                      </div>
                      <div className="flex gap-2 mt-2 sm:mt-0 flex-shrink-0">
                        <Button onClick={() => handleApproveAdmin(admin.id, admin.email)} size="sm" className="rounded-md text-xs py-1 h-auto">
                          <UserCheck className="mr-1.5 h-3.5 w-3.5" />
                          Aprobar
                        </Button>
                        <Button onClick={() => handleRejectAdmin(admin.id, admin.email)} size="sm" variant="outline" className="rounded-md text-xs py-1 h-auto">
                          <UserX className="mr-1.5 h-3.5 w-3.5" />
                          Rechazar
                        </Button>
                      </div>
                    </div>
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

// Helper cn function if not already globally available
// You can put this in your lib/utils.ts
import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

