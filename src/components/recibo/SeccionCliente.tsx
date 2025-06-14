
"use client";

import type React from 'react';

interface UnidadInmobiliariaPDF {
  tipo: string;
  numero: string;
  area: number;
}

interface DepartamentoInfoPDF {
  id: string;
  nombreCliente: string;
  numeroDepto: string;
  unidades: UnidadInmobiliariaPDF[];
  etapaNombre?: string;
  torreNombre?: string;
  correo?: string;
  celular?: string;
}

interface SeccionClienteProps {
  departamento: DepartamentoInfoPDF | undefined;
}

const SeccionCliente: React.FC<SeccionClienteProps> = ({ departamento }) => {
  const ubicacionParts: string[] = [];

  if (departamento?.etapaNombre && departamento.etapaNombre !== 'N/A') {
    ubicacionParts.push(`Etapa - ${departamento.etapaNombre}`);
  }
  if (departamento?.torreNombre && departamento.torreNombre !== 'N/A') {
    ubicacionParts.push(`Torre - ${departamento.torreNombre}`);
  }
  
  const ubicacionString = ubicacionParts.join(' / ');

  return (
    <div className="min-w-0">
      <h3 className="text-sm font-bold uppercase text-primary mb-1 pb-0.5 border-b border-primary/20 print:text-black print:border-black">Cliente</h3>
      <p className="text-xs text-foreground"><span className="font-semibold text-foreground/80">Nombre:</span> <span className="font-medium">{departamento?.nombreCliente || "N/A"}</span></p>
      
      {ubicacionString && (
        <p className="text-xs text-foreground">
          <span className="font-semibold text-foreground/80">Ubicación:</span> <span className="font-medium">{ubicacionString}</span>
        </p>
      )}
      
      <p className="text-xs text-foreground"><span className="font-semibold text-foreground/80">Dpto:</span> <span className="font-medium">{departamento?.numeroDepto || "N/A"}</span></p>
    </div>
  );
};

export default SeccionCliente;
