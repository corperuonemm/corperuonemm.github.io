
"use client";

import type React from 'react';
import { Building } from "lucide-react";

interface CondominioHeaderProps {
  title: string;
}

const CondominioHeader: React.FC<CondominioHeaderProps> = ({ title }) => {
  return (
    <div className="bg-secondary p-4 rounded-2xl shadow-md">
      <div className="flex items-center gap-3">
        <Building className="h-7 w-7 text-primary" />
        <h1 className="text-2xl font-bold text-foreground">{title}</h1>
      </div>
    </div>
  );
};

export default CondominioHeader;

