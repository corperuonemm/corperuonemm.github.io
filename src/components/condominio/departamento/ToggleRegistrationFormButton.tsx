
"use client";

import type React from 'react';
import { Button } from "@/components/ui/button";
import { ChevronDown, ChevronUp } from "lucide-react";

interface ToggleRegistrationFormButtonProps {
  isFormVisible: boolean;
  onClick: () => void;
}

const ToggleRegistrationFormButton: React.FC<ToggleRegistrationFormButtonProps> = ({
  isFormVisible,
  onClick,
}) => {
  return (
    <Button
      onClick={onClick}
      variant="outline"
      className="w-full mb-6"
    >
      {isFormVisible ? (
        <>
          <ChevronUp className="mr-2 h-4 w-4" />
          Ocultar Formulario de Registro
        </>
      ) : (
        <>
          <ChevronDown className="mr-2 h-4 w-4" />
          Mostrar Formulario de Registro de Departamento
        </>
      )}
    </Button>
  );
};

export default ToggleRegistrationFormButton;
