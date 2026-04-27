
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

import type {
  DepartamentoInfoPDF,
  CondominioInfoPDF,
  CalculatedReceiptDates,
  ConsumoData,
  CargoItem
} from '@/app/(authenticated)/recibo-usuario/page';


export interface ReciboPreviewProps {
  id?: string;
  selectedCondominio: CondominioInfoPDF | null;
  currentDepartamento: DepartamentoInfoPDF | undefined;
  calculatedReceiptDates: CalculatedReceiptDates | null;
  isLoadingBillingConfig: boolean;
  totalAreaPropiedadesCliente: number;
  consumoData: ConsumoData;
  cargosDelMes: CargoItem[]; // Renamed from cargosData
  subtotalMes: number; // New prop
  deudaAnterior: number; // New prop
  saldoAFavor: number; // New prop
  totalAPagarData: string;
  verificacionImagenUrl?: string | null; 
  verificacionImagenUrlAnterior?: string | null; 
  precioAguaM3: number | null;
  isHistorical?: boolean;
  lugaresDePago?: string[];
}

const ReciboPreview: React.FC<ReciboPreviewProps> = ({
  id,
  selectedCondominio,
  currentDepartamento,
  calculatedReceiptDates,
  isLoadingBillingConfig,
  totalAreaPropiedadesCliente,
  consumoData,
  cargosDelMes, // Using new prop
  subtotalMes, // Using new prop
  deudaAnterior, // Using new prop
  saldoAFavor, // Using new prop
  totalAPagarData,
  verificacionImagenUrl,
  verificacionImagenUrlAnterior,
  precioAguaM3,
  isHistorical = false,
  lugaresDePago,
}) => {

  const getDatosPago = () => {
    if (!selectedCondominio || !currentDepartamento) return null;
    const nivel = selectedCondominio.cobros;

    if (nivel === 'etapa') {
      return {
          nombreTitularCuenta: currentDepartamento.etapaNombreTitularCuenta,
          bancoRecaudacion: currentDepartamento.etapaBancoRecaudacion,
          cuentaRecaudacion: currentDepartamento.etapaCuentaRecaudacion,
          cci: currentDepartamento.etapaCci,
      };
    }
    
    if (nivel === 'torre') {
      return {
          nombreTitularCuenta: currentDepartamento.torreNombreTitularCuenta,
          bancoRecaudacion: currentDepartamento.torreBancoRecaudacion,
          cuentaRecaudacion: currentDepartamento.torreCuentaRecaudacion,
          cci: currentDepartamento.torreCci,
      };
    }
    
    // Default to condominio level if nivel is 'condominio' or not set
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
            porcentajeCondominio={selectedCondominio?.porcentaje}
          />
        </div>

        {/* Fila 2: Verificaciones de Lectura (Conditional) */}
        {!isHistorical && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-3 mb-6">
            <SeccionVerificacionLecturaAnterior imagenUrlAnterior={verificacionImagenUrlAnterior} />
            <SeccionVerificacionLectura imagenUrl={verificacionImagenUrl} />
          </div>
        )}

        {/* Fila 3: Principal de Contenido (Consumo/Unidades y Cargos) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-4 mb-6">
          {/* Columna Izquierda: Consumo y Unidades */}
          <div className="flex flex-col gap-4">
            <SeccionConsumoAgua consumo={consumoData} precioAguaM3={precioAguaM3} />
            {!selectedCondominio?.mancomunado && (
              <SeccionUnidades
                unidades={currentDepartamento?.unidades}
                totalArea={totalAreaPropiedadesCliente}
                participacionCondominio={currentDepartamento?.participacionCondominio}
                participacionEtapa={currentDepartamento?.participacionEtapa}
                participacionTorre={currentDepartamento?.participacionTorre}
              />
            )}
          </div>

          {/* Columna Derecha: Cargos */}
          <div className="flex flex-col gap-4">
            <SeccionCargos cargos={cargosDelMes || []} subtotalMes={subtotalMes} />
          </div>
        </div>
        
        {/* New rows for Deuda/Saldo a Favor */}
        {(deudaAnterior > 0 || saldoAFavor > 0) && (
          <div className="flex justify-end mb-4">
            <div className="w-full md:w-1/2 space-y-1">
              {deudaAnterior > 0 && (
                <div className="flex justify-between items-center text-xs p-1.5 bg-destructive/10 rounded-md">
                  <span className="font-semibold text-destructive">DEUDA ANTERIOR</span>
                  <span className="font-semibold text-destructive">S/. {deudaAnterior.toFixed(2)}</span>
                </div>
              )}
              {saldoAFavor > 0 && (
                 <div className="flex justify-between items-center text-xs p-1.5 bg-green-100 dark:bg-green-900/40 rounded-md">
                  <span className="font-semibold text-green-700 dark:text-green-300">SALDO A FAVOR</span>
                  <span className="font-semibold text-green-700 dark:text-green-300">- S/. {saldoAFavor.toFixed(2)}</span>
                </div>
              )}
            </div>
          </div>
        )}

        <BarraTotal total={totalAPagarData} />
        
        {!isHistorical && (
          <SeccionPagos datos={datosPagoParaSeccion} lugaresDePago={lugaresDePago} />
        )}

        <FooterRecibo />
      </div>
    </div>
  );
};

export default ReciboPreview;
