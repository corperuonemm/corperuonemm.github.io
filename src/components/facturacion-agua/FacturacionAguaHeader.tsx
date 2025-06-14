
"use client";
import type React from 'react';
import { Droplets } from "lucide-react";

const FacturacionAguaHeader: React.FC = () => {
  return (
    <div className="bg-secondary p-4 rounded-2xl shadow-md">
      <div className="flex items-center gap-3">
        <Droplets className="h-7 w-7 text-primary" />
        <h1 className="text-2xl font-bold text-foreground">
          Registro Contómetro de Agua
        </h1>
      </div>
    </div>
  );
};
export default FacturacionAguaHeader;
