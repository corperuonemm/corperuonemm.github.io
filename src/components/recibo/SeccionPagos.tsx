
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
  lugaresDePago?: string[]; // Make it optional
}

const SeccionPagos: React.FC<SeccionPagosProps> = ({ datos, lugaresDePago }) => {
  const defaultLugares = ["Administración del Condominio", "Banca por Internet (BCP, Interbank, etc.)"];
  const lugaresAMostrar = (lugaresDePago && lugaresDePago.length > 0) ? lugaresDePago : defaultLugares;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-3 mb-4">
      <div className="min-w-0">
        <h3 className="text-sm font-bold uppercase text-primary mb-1 pb-0.5 border-b-2 border-primary/20 print:text-black print:border-black">Lugares de Pago</h3>
        <ul className="list-disc list-inside pl-1 space-y-0.5 text-xs text-muted-foreground">
           {lugaresAMostrar.map((lugar, index) => (
             <li key={index}>{lugar}</li>
           ))}
        </ul>
        <p className="text-[10px] text-muted-foreground/80 mt-2">Conserva este recibo para cualquier reclamo.</p>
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
