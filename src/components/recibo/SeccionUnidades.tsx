
"use client";

import type React from 'react';

interface UnidadInmobiliariaPDF {
  tipo: string;
  numero: string;
  area: number;
}

interface SeccionUnidadesProps {
  unidades: UnidadInmobiliariaPDF[] | undefined;
  totalArea: number;
  participacion?: string; // Added participacion prop
}

const SeccionUnidades: React.FC<SeccionUnidadesProps> = ({ unidades, totalArea, participacion }) => {
  const formatParticipacion = (p: string | undefined): string => {
    if (!p) return "N/A";
    const num = parseFloat(p);
    if (isNaN(num)) return "N/A";
    // Mostramos hasta 4 decimales para mayor precisión (ej: 0.0004%)
    // parseFloat remueve ceros a la derecha innecesarios
    return `${parseFloat(num.toFixed(4))}%`;
  };
  
  const displayParticipacion = formatParticipacion(participacion);

  return (
    <div className="space-y-1 min-w-0"> 
      <div>
        <h3 className="text-xs font-bold uppercase text-primary mb-1 pb-0.5 border-b-2 border-primary/20 print:text-black print:border-black">Unidades Inmobiliarias</h3>
        
        <div className="border border-border rounded-2xl overflow-clip p-2"> 
          <table className="w-full min-w-[280px] text-left text-[10px] sm:text-xs bg-transparent"> 
            <thead className="bg-primary/5 print:bg-gray-100">  
              <tr>
                <th className="p-1 sm:p-1.5 font-semibold text-primary print:text-black border-b border-border">Tipo</th>
                <th className="p-1 sm:p-1.5 font-semibold text-primary print:text-black border-b border-r border-border">Número</th>
                <th className="p-1 sm:p-1.5 font-semibold text-primary text-right print:text-black border-b border-border">Área (m²)</th>
              </tr>
            </thead>
            <tbody>
              {unidades && unidades.length > 0 ? (
                unidades.map((unidad, index) => (
                  <tr key={index} className="border-b border-border last:border-b-0 hover:bg-muted/30 print:border-gray-300">
                    <td className="p-1 sm:p-1.5 capitalize border-r border-border print:border-gray-300">{unidad.tipo}</td>
                    <td className="p-1 sm:p-1.5 border-r border-border print:border-gray-300">{unidad.numero}</td>
                    <td className="p-1 sm:p-1.5 text-right">{Number(unidad.area).toFixed(2)}</td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={3} className="p-2 text-center text-muted-foreground border-b border-border last:border-b-0">No hay unidades.</td></tr>
              )}
            </tbody>
            {unidades && unidades.length > 0 && (
              <tfoot className="bg-primary/5 print:bg-gray-100">
                <tr>
                  <td colSpan={2} className="p-1 sm:p-1.5 font-semibold text-primary border-r border-border print:text-black">TOTAL ÁREA PROPIEDADES:</td>
                  <td className="p-1 sm:p-1.5 font-semibold text-primary text-right print:text-black">{totalArea.toFixed(2)} m²</td>
                </tr>
                <tr>
                  <td colSpan={2} className="p-1 sm:p-1.5 font-semibold text-primary border-r border-border print:text-black">PORCENTAJE DE PARTICIPACIÓN:</td>
                  <td className="p-1 sm:p-1.5 font-semibold text-primary text-right print:text-black">{displayParticipacion}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
};

export default SeccionUnidades;
