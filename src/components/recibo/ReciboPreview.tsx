
"use client";

import type React from 'react';
import CabeceraRecibo from './CabeceraRecibo';
import SeccionCliente from './SeccionCliente';
import SeccionDetallesRecibo from './SeccionDetallesRecibo';
import SeccionUnidades from './SeccionUnidades';
import SeccionConsumoAgua from './SeccionConsumoAgua';
import SeccionCargos from './SeccionCargos';
import SeccionVerificacionLectura from './SeccionVerificacionLectura';
import SeccionVerificacionLecturaAnterior from './SeccionVerificacionLecturaAnterior';
import BarraTotal from './BarraTotal';
import SeccionPagos from './SeccionPagos';
import FooterRecibo from './FooterRecibo';

// Interfaces de props para los datos que vienen de la página principal
interface UnidadInmobiliariaPDF {
  tipo: string;
  numero: string;
  area: number;
}

export interface DepartamentoInfoPDF {
  id: string;
  nombreCliente: string;
  numeroDepto: string;
  unidades: UnidadInmobiliariaPDF[];
  etapaId?: string;
  torreId?: string;
  etapaNombre?: string;
  torreNombre?: string;
  correo?: string;
  celular?: string;
  participacion?: string;
  url_foto_lectura_actual?: string | null;
  url_foto_lectura_anterior?: string | null;
  lectura_actual_contometro?: number | null;
  lectura_anterior_contometro?: number | null;
  // Campos para datos bancarios de etapa/torre
  etapaNombreTitularCuenta?: string | null;
  etapaBancoRecaudacion?: string | null;
  etapaCuentaRecaudacion?: string | null;
  etapaCci?: string | null;
  torreNombreTitularCuenta?: string | null;
  torreBancoRecaudacion?: string | null;
  torreCuentaRecaudacion?: string | null;
  torreCci?: string | null;
}

export interface CondominioInfoPDF {
  nombre: string;
  nombreTitularCuenta?: string | null;
  bancoRecaudacion?: string | null;
  cuentaRecaudacion?: string | null;
  cci?: string | null;
  direccion?: string | null;
  logoReciboUrl?: string | null;
  nivelCobroBancario?: 'condominio' | 'etapa' | 'torre';
}

export interface CalculatedReceiptDates {
  currentMonthEmissionDate?: string;
  currentMonthDueDate?: string;
}

export interface ConsumoData {
  anterior: string;
  actual: string;
  total: string;
}

export interface CargoItem {
  concepto: string;
  monto: string;
}

export interface ReciboPreviewProps {
  id?: string;
  selectedCondominio: CondominioInfoPDF | null;
  currentDepartamento: DepartamentoInfoPDF | undefined;
  calculatedReceiptDates: CalculatedReceiptDates | null;
  isLoadingBillingConfig: boolean;
  totalAreaPropiedadesCliente: number;
  consumoData: ConsumoData;
  cargosData: CargoItem[];
  totalAPagarData: string;
  verificacionImagenUrl?: string | null; 
  verificacionImagenUrlAnterior?: string | null; 
  precioAguaM3: number | null;
}

const ReciboPreview: React.FC<ReciboPreviewProps> = ({
  id,
  selectedCondominio,
  currentDepartamento,
  calculatedReceiptDates,
  isLoadingBillingConfig,
  totalAreaPropiedadesCliente,
  consumoData,
  cargosData,
  totalAPagarData,
  verificacionImagenUrl,
  verificacionImagenUrlAnterior,
  precioAguaM3,
}) => {

  const getDatosPago = () => {
    if (!selectedCondominio || !currentDepartamento) return null;
    const nivel = selectedCondominio.nivelCobroBancario;

    if (nivel === 'etapa' && currentDepartamento.etapaId) {
        // Check if etapa-specific details exist and are non-empty
        if (currentDepartamento.etapaNombreTitularCuenta || currentDepartamento.etapaBancoRecaudacion || currentDepartamento.etapaCuentaRecaudacion || currentDepartamento.etapaCci) {
            return {
                nombreTitularCuenta: currentDepartamento.etapaNombreTitularCuenta,
                bancoRecaudacion: currentDepartamento.etapaBancoRecaudacion,
                cuentaRecaudacion: currentDepartamento.etapaCuentaRecaudacion,
                cci: currentDepartamento.etapaCci,
            };
        }
        // If etapa details are expected but empty, return N/A or empty object to signal that
        return { nombreTitularCuenta: null, bancoRecaudacion: null, cuentaRecaudacion: null, cci: null };

    } else if (nivel === 'torre' && currentDepartamento.torreId) {
        // Check if torre-specific details exist and are non-empty
        if (currentDepartamento.torreNombreTitularCuenta || currentDepartamento.torreBancoRecaudacion || currentDepartamento.torreCuentaRecaudacion || currentDepartamento.torreCci) {
            return {
                nombreTitularCuenta: currentDepartamento.torreNombreTitularCuenta,
                bancoRecaudacion: currentDepartamento.torreBancoRecaudacion,
                cuentaRecaudacion: currentDepartamento.torreCuentaRecaudacion,
                cci: currentDepartamento.torreCci,
            };
        }
        // If torre details are expected but empty, return N/A or empty object
        return { nombreTitularCuenta: null, bancoRecaudacion: null, cuentaRecaudacion: null, cci: null };
    }
    
    // Default to condominio level if nivel is 'condominio' or not set, or if specific level details were missing
    return {
        nombreTitularCuenta: selectedCondominio.nombreTitularCuenta,
        bancoRecaudacion: selectedCondominio.bancoRecaudacion,
        cuentaRecaudacion: selectedCondominio.cuentaRecaudacion,
        cci: selectedCondominio.cci,
    };
  };

  const datosPagoParaSeccion = getDatosPago();

  return (
    <div
      id={id}
      className="border-2 border-foreground/20 bg-card text-card-foreground shadow-xl rounded-lg text-sm leading-relaxed print:border-none print:shadow-none print:p-0 overflow-hidden"
    >
      <CabeceraRecibo
        condominio={selectedCondominio}
        logoUrl={selectedCondominio?.logoReciboUrl}
      />

      <div className="p-3 sm:p-4 md:p-5 flow-root">
        {/* Fila 1: Cliente y Detalles del Recibo */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-4 mb-6">
          <SeccionCliente departamento={currentDepartamento} />
          <SeccionDetallesRecibo
            reciboDates={calculatedReceiptDates}
            isLoadingBillingConfig={isLoadingBillingConfig}
            participacion={currentDepartamento?.participacion}
          />
        </div>

        {/* Fila 2: Verificaciones de Lectura */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-3 mb-6">
          <SeccionVerificacionLecturaAnterior imagenUrlAnterior={verificacionImagenUrlAnterior} />
          <SeccionVerificacionLectura imagenUrl={verificacionImagenUrl} />
        </div>

        {/* Fila 3: Principal de Contenido (Consumo/Unidades y Cargos) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-4 mb-6">
          {/* Columna Izquierda: Consumo y Unidades */}
          <div className="flex flex-col gap-4">
            <SeccionConsumoAgua consumo={consumoData} precioAguaM3={precioAguaM3} />
            <SeccionUnidades
              unidades={currentDepartamento?.unidades}
              totalArea={totalAreaPropiedadesCliente}
              participacion={currentDepartamento?.participacion}
            />
          </div>

          {/* Columna Derecha: Cargos */}
          <div className="flex flex-col gap-4">
            <SeccionCargos cargos={cargosData} />
          </div>
        </div>

        <BarraTotal total={totalAPagarData} />
        <SeccionPagos datos={datosPagoParaSeccion} />
        <FooterRecibo />
      </div>
    </div>
  );
};

export default ReciboPreview;

