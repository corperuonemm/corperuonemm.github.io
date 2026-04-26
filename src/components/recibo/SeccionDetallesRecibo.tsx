
"use client";

import type React from 'react';

interface CalculatedReceiptDates {
  currentMonthEmissionDate?: string;
  currentMonthDueDate?: string;
}

interface SeccionDetallesReciboProps {
  reciboDates: CalculatedReceiptDates | null;
  isLoadingBillingConfig: boolean;
  participacion?: string; // Nueva prop opcional
  porcentajeCondominio?: boolean; // Nueva prop
}

const SeccionDetallesRecibo: React.FC<SeccionDetallesReciboProps> = ({ reciboDates, isLoadingBillingConfig, participacion, porcentajeCondominio }) => {
  const formatParticipacion = (p: string | undefined): string => {
    if (!p) return "N/A";
    const num = parseFloat(p);
    if (isNaN(num)) return "N/A";
    // Mostramos hasta 4 decimales para mayor precisión en porcentajes pequeños
    return `${parseFloat(num.toFixed(4))}%`;
  };

  const displayParticipacion = formatParticipacion(participacion);
  
  return (
    <div className="min-w-0 md:text-right">
      <h3 className="text-sm font-bold uppercase text-primary mb-1 pb-0.5 border-b border-primary/20 print:text-black print:border-black">Detalles del Recibo</h3>
      <p className="text-xs text-foreground">
        <span className="font-semibold text-foreground/80">Fecha Emisión:</span>
        <span className="font-medium"> {isLoadingBillingConfig ? "Cargando..." : reciboDates?.currentMonthEmissionDate || 'N/A'}</span>
      </p>
      <p className="text-xs text-foreground">
        <span className="font-semibold text-foreground/80">Vence:</span>
        <span className="font-medium text-destructive"> {isLoadingBillingConfig ? "Cargando..." : reciboDates?.currentMonthDueDate || 'N/A'}</span>
      </p>
      {porcentajeCondominio && (
        <p className="text-xs text-foreground">
          <span className="font-semibold text-foreground/80">Participación:</span>
          <span className="font-medium"> {displayParticipacion}</span>
        </p>
      )}
    </div>
  );
};

export default SeccionDetallesRecibo;
