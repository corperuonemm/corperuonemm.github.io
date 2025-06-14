
"use client";

import type React from 'react';

interface SeccionVerificacionLecturaProps {
  imagenUrl?: string; // Placeholder for now
}

const SeccionVerificacionLectura: React.FC<SeccionVerificacionLecturaProps> = ({ imagenUrl }) => {
  return (
    <div className="min-w-0">
      <h3 className="text-sm font-bold uppercase text-primary mb-1 pb-0.5 border-b-2 border-primary/20 print:text-black print:border-black">Lectura Actual</h3>
      <p className="text-[10px] text-muted-foreground mb-1">Foto contómetro mes Actual</p>
      <div className="w-full aspect-[4/3] bg-muted rounded-2xl flex items-center justify-center border-2 border-foreground/10 shadow-sm print:bg-gray-200 print:border-black">
        {imagenUrl ? (
          <img src={imagenUrl} alt="Verificación de lectura" className="object-contain w-full h-full rounded-2xl" />
        ) : (
          <span className="text-xl sm:text-2xl md:text-3xl text-muted-foreground/60">FOTO ACTUAL</span>
        )}
      </div>
    </div>
  );
};

export default SeccionVerificacionLectura;
