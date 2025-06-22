"use client";

import type React from 'react';

interface BarraTotalProps {
  total: string;
}

const BarraTotal: React.FC<BarraTotalProps> = ({ total }) => {
  return (
    <div className="bg-primary text-primary-foreground flex justify-between items-center p-2 sm:p-3 rounded-2xl my-4 shadow-md print:bg-gray-700 print:text-white">
      <span className="text-sm sm:text-base uppercase font-bold">TOTAL A PAGAR</span>
      <span className="text-sm sm:text-base font-bold">S/. {total}</span>
    </div>
  );
};

export default BarraTotal;
