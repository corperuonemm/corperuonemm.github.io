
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
  participacionCondominio?: number | null;
  participacionEtapa?: number | null;
  participacionTorre?: number | null;
}

const SeccionUnidades: React.FC<SeccionUnidadesProps> = ({ 
  unidades, 
  totalArea, 
  participacionCondominio,
  participacionEtapa,
  participacionTorre
}) => {
  const formatParticipacion = (p: number | null | undefined): string | null => {
    if (p === null || p === undefined || p === 0) return null;
    return `${parseFloat(p.toFixed(4))}%`;
  };

  const displayCondominio = formatParticipacion(participacionCondominio);
  const displayEtapa = formatParticipacion(participacionEtapa);
  const displayTorre = formatParticipacion(participacionTorre);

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
            <tfoot className="bg-primary/5 print:bg-gray-100">
              <tr>
                <td colSpan={2} className="p-1 sm:p-1.5 font-semibold text-primary border-r border-border print:text-black">TOTAL ÁREA PROPIEDADES:</td>
                <td className="p-1 sm:p-1.5 font-semibold text-primary text-right print:text-black">{totalArea.toFixed(2)} m²</td>
              </tr>
              {displayCondominio && (
                <tr>
                  <td colSpan={2} className="p-1 sm:p-1.5 font-semibold text-primary border-r border-border print:text-black uppercase">PORCENTAJE CONDOMINIO:</td>
                  <td className="p-1 sm:p-1.5 font-semibold text-primary text-right print:text-black">{displayCondominio}</td>
                </tr>
              )}
              {displayEtapa && (
                <tr>
                  <td colSpan={2} className="p-1 sm:p-1.5 font-semibold text-primary border-r border-border print:text-black uppercase">PORCENTAJE ETAPA:</td>
                  <td className="p-1 sm:p-1.5 font-semibold text-primary text-right print:text-black">{displayEtapa}</td>
                </tr>
              )}
              {displayTorre && (
                <tr>
                  <td colSpan={2} className="p-1 sm:p-1.5 font-semibold text-primary border-r border-border print:text-black uppercase">PORCENTAJE TORRE:</td>
                  <td className="p-1 sm:p-1.5 font-semibold text-primary text-right print:text-black">{displayTorre}</td>
                </tr>
              )}
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};

export default SeccionUnidades;
