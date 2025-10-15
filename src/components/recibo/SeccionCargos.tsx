
"use client";

import type React from 'react';

interface CargoItem {
  concepto: string;
  monto: number;
}

interface SeccionCargosProps {
  cargos: CargoItem[];
  subtotalMes: number; // New prop
}

const SeccionCargos: React.FC<SeccionCargosProps> = ({ cargos, subtotalMes }) => {
  return (
    <div className="min-w-0">
      <h3 className="text-xs font-bold uppercase text-primary mb-1 pb-0.5 border-b-2 border-primary/20 print:text-black print:border-black">Detalle de Cargos</h3>
       
      <div className="border border-border rounded-2xl overflow-clip p-2"> 
        <table className="w-full text-left text-[10px] sm:text-xs bg-transparent"> 
          <thead className="bg-accent/5 print:bg-gray-100"> 
            <tr>
              <th className="p-1 sm:p-1.5 font-semibold text-accent-foreground/90 print:text-black border-b border-border">Concepto</th>
              <th className="p-1 sm:p-1.5 font-semibold text-accent-foreground/90 text-right print:text-black border-b border-border">Monto (S/.)</th>
            </tr>
          </thead>
          <tbody>
            {(cargos || []).length > 0 ? (
              cargos.map((cargo, index) => (
                <tr key={index} className={`border-b border-border hover:bg-muted/30 print:border-gray-300 ${index === cargos.length -1 ? 'last:border-b-0' : ''}`}>
                  <td className="p-1 sm:p-1.5 border-r border-border print:border-gray-300">{cargo.concepto}</td>
                  <td className="p-1 sm:p-1.5 text-right">{cargo.monto.toFixed(2)}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={2} className="p-2 text-center text-muted-foreground">No hay cargos para este mes.</td>
              </tr>
            )}
          </tbody>
          {(cargos || []).length > 0 && (
            <tfoot className="bg-primary/5 print:bg-gray-100">
                <tr>
                    <td className="p-1 sm:p-1.5 font-semibold text-primary border-r border-border print:text-black">SUBTOTAL MES ACTUAL</td>
                    <td className="p-1 sm:p-1.5 font-semibold text-primary text-right print:text-black">S/. {subtotalMes.toFixed(2)}</td>
                </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
};

export default SeccionCargos;
