
"use client";

import type React from 'react';

interface ConsumoData {
  anterior: string;
  actual: string;
  total: string;
}

interface SeccionConsumoAguaProps {
  consumo: ConsumoData;
  precioAguaM3: number | null; // Added
}

const SeccionConsumoAgua: React.FC<SeccionConsumoAguaProps> = ({ consumo, precioAguaM3 }) => {
  const displayPrecioAguaM3 = precioAguaM3 !== null && precioAguaM3 > 0 
    ? `S/. ${precioAguaM3.toFixed(3)} / m³` 
    : 'N/A';

  return (
    <div className="space-y-1 min-w-0"> 
      <div>
        <h3 className="text-xs font-bold uppercase text-primary mb-1 pb-0.5 border-b-2 border-primary/20 print:text-black print:border-black">Detalle de Consumo (Agua)</h3>
        
        <div className="border border-border rounded-2xl overflow-clip p-2"> 
          <table className="w-full min-w-[280px] text-left text-[10px] sm:text-xs bg-transparent"> 
            <thead className="bg-primary/5 print:bg-gray-100"> 
              <tr>
                <th className="p-1 sm:p-1.5 font-semibold text-primary print:text-black border-b border-border">Concepto</th> 
                <th className="p-1 sm:p-1.5 font-semibold text-primary text-right print:text-black border-b border-border">Valor</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-border hover:bg-muted/30 print:border-gray-300">
                <td className="p-1 sm:p-1.5 border-r border-border print:border-gray-300">LECT. ANTERIOR</td>
                <td className="p-1 sm:p-1.5 text-right">{consumo.anterior}</td>
              </tr>
              <tr className="border-b border-border hover:bg-muted/30 print:border-gray-300 last:border-b-0">
                <td className="p-1 sm:p-1.5 border-r border-border print:border-gray-300">LECT. ACTUAL</td>
                <td className="p-1 sm:p-1.5 text-right">{consumo.actual}</td>
              </tr>
            </tbody>
            <tfoot className="bg-primary/5 print:bg-gray-100">
              <tr>
                <td className="p-1 sm:p-1.5 font-semibold text-primary border-r border-border print:text-black">CONSUMO TOTAL</td>
                <td className="p-1 sm:p-1.5 font-semibold text-primary text-right print:text-black">{consumo.total}</td>
              </tr>
              <tr>
                <td className="p-1 sm:p-1.5 font-semibold text-primary border-r border-border print:text-black">PRECIO POR M³</td>
                <td className="p-1 sm:p-1.5 font-semibold text-primary text-right print:text-black">{displayPrecioAguaM3}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};

export default SeccionConsumoAgua;

