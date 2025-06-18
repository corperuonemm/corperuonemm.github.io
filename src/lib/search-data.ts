
// src/lib/search-data.ts
import type React from "react";
import {
  LayoutDashboard,
  CalendarDays,
  Droplets,
  FileText,
  ScrollText,
  CreditCard,
  Receipt,
  BookCopy,
  Store,
  Users,
  Briefcase, // Gerente
  UserCog, // Administrador
  Eye, // Supervisor
  User as UserIcon, // Agente Lecturas / Propietario
  // TestTube, // No longer needed as /prueba is removed
  Layers,
  Building2 as TowerIcon,
  PlusCircle,
  Settings2,
  Search
} from "lucide-react";


export interface SearchablePage {
  path: string;
  title: string;
  keywords: string[];
  parentPath?: string;
  icon?: React.ElementType;
}

export const searchablePages: SearchablePage[] = [
  // Gestión
  { path: "/condominio", title: "Gestión de Condominios", keywords: ["condominio", "crear", "editar", "seleccionar", "administrar", "lista", "general"], parentPath: "Gestión", icon: LayoutDashboard },
  { path: "/condominio/crear", title: "Crear Nuevo Condominio", keywords: ["condominio", "nuevo", "registrar", "añadir", "formulario"], parentPath: "Gestión / Condominio", icon: PlusCircle },
  // Nota: Las rutas dinámicas como /condominio/[nombre]/etapas son accedidas desde la página de gestión de condominios.
  // Se pueden añadir entradas más genéricas si es necesario, por ejemplo:
  // { path: "/condominio", title: "Configurar Estructura (Etapas, Torres, Deptos)", keywords: ["etapas", "torres", "departamentos", "estructura", "organización"], parentPath: "Gestión / Condominio", icon: Layers },


  // Principal
  { path: "/mi-edificio", title: "Configurar Fechas de Facturación", keywords: ["facturación", "fechas", "vencimiento", "mora", "ciclo", "configuración", "parámetros", "cobros", "plazos", "calendario"], parentPath: "Principal", icon: CalendarDays },
  { path: "/facturacion-agua", title: "Registro Contómetro de Agua", keywords: ["agua", "contómetro", "lectura", "consumo", "medidor", "registro", "fotos"], parentPath: "Principal", icon: Droplets },
  { path: "/facturacion-individual", title: "Facturación Individual y Conceptos de Gasto", keywords: ["conceptos", "gasto", "individual", "cobros recurrentes", "servicios fijos", "cuotas", "plantillas"], parentPath: "Principal", icon: FileText },
  { path: "/recibo-usuario", title: "Visualizar Recibo de Usuario", keywords: ["recibo", "pdf", "descargar", "visualizar", "comprobante", "individual", "detalle"], parentPath: "Principal", icon: ScrollText },
  { path: "/otros-abonos", title: "Emisión General de Recibos (Cierre Mes)", keywords: ["cierre de mes", "emisión general", "recibos masivos", "procesar facturación", "abonos", "consolidado", "generar todos"], parentPath: "Principal", icon: CreditCard },
  { path: "/mis-recibos", title: "Pago de Recibos", keywords: ["pagar", "recibos", "deudas", "pendientes", "historial de pagos", "estado de cuenta", "pasarela"], parentPath: "Principal", icon: Receipt },

  // Servicios Adicionales
  { path: "/contable", title: "Módulo Contable y Estado Económico", keywords: ["contabilidad", "estado económico", "ingresos", "egresos", "deudas por etapa", "balance financiero", "reportes"], parentPath: "Servicios Adicionales", icon: BookCopy },
  { path: "/alquiler-locales", title: "Alquiler de Locales Comerciales", keywords: ["locales", "comerciales", "alquiler", "renta", "contratos", "ingresos adicionales", "tiendas"], parentPath: "Servicios Adicionales", icon: Store },

  // Otros
  { path: "/zona-sum", title: "Reservas de Áreas Comunes (SUM)", keywords: ["reservas", "sum", "salón de usos múltiples", "eventos", "parrillas", "gimnasio", "yoga", "áreas comunes", "calendario"], parentPath: "Otros", icon: Users }, // Icono genérico Users, podría ser CalendarDays también
  { path: "/admin-dashboard", title: "Panel de Administración General", keywords: ["administrador", "dashboard", "sistema", "configuración global", "panel principal"], parentPath: "Admin", icon: UserCog },
  { path: "/manager-dashboard", title: "Central de Operaciones (Gerencia)", keywords: ["gerente", "supervisor", "dashboard", "gestión principal", "aprobaciones usuarios", "tutorial", "inicio"], parentPath: "Gerencia", icon: Briefcase },

  // { path: "/prueba", title: "Página de Prueba", keywords: ["test", "desarrollo", "experimental", "demo"], parentPath: "Otros", icon: TestTube }, // Eliminado
  
  // Rutas de autenticación (generalmente no se buscan estando logueado, pero por completitud)
  { path: "/login", title: "Inicio de Sesión", keywords: ["login", "entrar", "acceder", "ingresar"], parentPath: "Autenticación", icon: UserIcon},
  { path: "/signup", title: "Crear Cuenta", keywords: ["signup", "registro", "nueva cuenta", "unirse"], parentPath: "Autenticación", icon: UserIcon},
  { path: "/forgot-password", title: "Restablecer Contraseña", keywords: ["olvidé contraseña", "recuperar acceso", "password reset"], parentPath: "Autenticación", icon: UserIcon},
];

