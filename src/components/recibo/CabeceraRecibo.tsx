
"use client";

import type React from 'react';

interface CondominioInfoPDF { 
  nombre: string;
  bancoRecaudacion?: string;
  cuentaRecaudacion?: string;
}

interface CabeceraReciboProps {
  condominio: CondominioInfoPDF | null;
  logoUrl?: string; // Added logoUrl prop
}

const CabeceraRecibo: React.FC<CabeceraReciboProps> = ({ condominio, logoUrl }) => {
  return (
    <div className="flex flex-row justify-between items-center bg-primary text-primary-foreground p-2 sm:p-3 md:p-4 rounded-t-md print:bg-transparent print:text-black print:border-black overflow-hidden border-b-2 border-foreground/20">
      <div className="flex items-center space-x-2 sm:space-x-2">
        <div className="w-16 h-16 sm:w-20 sm:h-20 bg-transparent rounded-2xl flex items-center justify-center text-primary-foreground text-sm sm:text-base font-semibold print:bg-gray-200 print:text-black overflow-hidden">
          {logoUrl ? (
            <img src={logoUrl} alt="Logo Condominio" className="max-w-full max-h-full object-contain rounded-2xl" />
          ) : (
            <span>LOGO</span>
          )}
        </div>
        <span className="text-base sm:text-lg md:text-xl font-bold">{condominio?.nombre || "Condominio"}</span>
      </div>
      <div className="text-right min-w-0">
        <p className="text-base sm:text-lg md:text-xl font-semibold truncate">RECIBO DE SERVICIOS</p>
        <p className="text-[10px] sm:text-xs opacity-90 truncate">Corperuone Servicios Generales S.a.C.S.</p>
      </div>
    </div>
  );
};

export default CabeceraRecibo;
