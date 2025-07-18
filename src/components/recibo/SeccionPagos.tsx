
"use client";

import type React from 'react';

interface DatosPagoParaRecibo {
  nombreTitularCuenta?: string | null;
  bancoRecaudacion?: string | null;
  cuentaRecaudacion?: string | null;
  cci?: string | null;
}

interface SeccionPagosProps {
  datos: DatosPagoParaRecibo | null;
  lugaresDePago?: string[]; // Changed to array of strings
}

const SeccionPagos: React.FC<SeccionPagosProps> = ({ datos, lugaresDePago }) => {
  
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-3 mb-4">
      <div className="min-w-0">
        <h3 className="text-sm font-bold uppercase text-primary mb-1 pb-0.5 border-b-2 border-primary/20 print:text-black print:border-black">Lugar de Pago</h3>
        <div className="text-xs text-muted-foreground whitespace-pre-wrap">
          {(lugaresDePago && lugaresDePago.length > 0) ? (
            lugaresDePago.map((lugar, index) => <p key={index}>{lugar}</p>)
          ) : (
            <p>No especificado</p>
          )}
        </div>
      </div>
      <div className="border-2 border-primary rounded-2xl p-2 sm:p-3 text-center bg-card shadow-sm print:border-black print:bg-gray-100 min-w-0">
        <h3 className="text-xs font-bold uppercase text-primary mb-1 print:text-black">Datos para Pago</h3>
        <p className="text-xs"><span className="font-semibold">Titular:</span> <span className="font-medium text-foreground">{datos?.nombreTitularCuenta || "N/A"}</span></p>
        <p className="text-xs"><span className="font-semibold">Banco:</span> <span className="font-medium text-foreground">{datos?.bancoRecaudacion || "N/A"}</span></p>
        <p className="text-xs"><span className="font-semibold">Cuenta:</span> <span className="font-medium text-foreground">{datos?.cuentaRecaudacion || "N/A"}</span></p>
        <p className="text-xs"><span className="font-semibold">CCI:</span> <span className="font-medium text-foreground">{datos?.cci || "N/A"}</span></p>
      </div>
    </div>
  );
};

export default SeccionPagos;
