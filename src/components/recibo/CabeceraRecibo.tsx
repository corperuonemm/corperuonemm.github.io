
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
    <div className="flex flex-row justify-between items-center bg-card text-foreground border-2 border-primary p-2 sm:p-3 md:p-4 rounded-t-md print:bg-transparent print:text-black print:border-black overflow-hidden">
      <div className="flex items-center space-x-2 sm:space-x-3">
        <div className="w-16 h-16 sm:w-20 sm:h-20 bg-transparent rounded-2xl flex items-center justify-center text-primary-foreground text-sm sm:text-base font-semibold print:bg-gray-200 print:text-black overflow-hidden">
          {logoUrl ? (
            <img src={logoUrl} alt="Logo Condominio" className="max-w-full max-h-full object-contain rounded-2xl" />
          ) : (
            <span className="text-primary print:text-black">LOGO</span>
          )}
        </div>
        <div className="flex flex-col">
          <span className="text-base sm:text-lg md:text-xl font-bold leading-tight text-primary print:text-black">CORPERUONE</span>
          <span className="text-xs sm:text-sm md:text-base font-semibold leading-tight opacity-90">ADMINISTRACION</span>
          <span className="text-[10px] sm:text-xs opacity-80 leading-tight">EDIFICIOS Y CONDOMINIOS</span>
        </div>
      </div>
      <div className="text-right min-w-0">
        <p className="text-sm sm:text-base font-bold truncate">{condominio?.nombre || "Nombre del Condominio"}</p>
        <p className="text-base sm:text-lg md:text-xl font-semibold truncate text-primary print:text-black">RECIBO DE SERVICIOS</p>
      </div>
    </div>
  );
};

export default CabeceraRecibo;
