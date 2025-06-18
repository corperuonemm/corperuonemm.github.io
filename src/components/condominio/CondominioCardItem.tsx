
"use client";

import type React from 'react';
import Link from 'next/link';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Home, MapPin, Hash, Users as UsersIcon, Edit, Trash2, CheckCircle, CircleDotDashed, Layers, Building2, Landmark, Banknote, KeyRound, UserCircle as UserCircleIcon } from "lucide-react";
import type { CondominioDisplayData } from '@/app/(authenticated)/condominio/page';

interface CondominioCardItemProps {
  condominio: CondominioDisplayData;
  isSelected: boolean;
  onEdit: (condominio: CondominioDisplayData) => void;
  onDelete: (nombre: string) => void;
  onSelect: (condominio: CondominioDisplayData) => void;
  isSupervisor: boolean; // New prop
}

const CondominioCardItem: React.FC<CondominioCardItemProps> = ({ condominio, isSelected, onEdit, onDelete, onSelect, isSupervisor }) => {
  return (
    <Card className={`shadow-md flex flex-col rounded-2xl ${isSelected ? 'border-2 border-primary' : ''}`}>
      <CardHeader className="flex-grow min-w-0">
        <div className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg flex items-center gap-2 flex-grow min-w-0">
                <Home className="h-5 w-5 text-primary flex-shrink-0" />
                <span className="truncate" title={condominio.nombre}>{condominio.nombre}</span>
            </CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-1 text-sm flex-grow">
        <div className="flex items-start gap-2">
          <MapPin className="h-4 w-4 mt-0.5 text-muted-foreground flex-shrink-0" />
          <p className="text-muted-foreground">
             {condominio.direccion}
          </p>
        </div>
        {condominio.cuentaRecaudacion && (
          <div className="flex items-start gap-2">
            <Landmark className="h-4 w-4 mt-0.5 text-muted-foreground flex-shrink-0" />
            <p className="text-muted-foreground truncate" title={condominio.cuentaRecaudacion}>
              Cta: {condominio.cuentaRecaudacion}
            </p>
          </div>
        )}
         {condominio.cci && (
          <div className="flex items-start gap-2">
            <KeyRound className="h-4 w-4 mt-0.5 text-muted-foreground flex-shrink-0" />
            <p className="text-muted-foreground truncate" title={condominio.cci}>
              CCI: {condominio.cci}
            </p>
          </div>
        )}
        {condominio.nombreTitularCuenta && (
          <div className="flex items-start gap-2">
            <UserCircleIcon className="h-4 w-4 mt-0.5 text-muted-foreground flex-shrink-0" />
            <p className="text-muted-foreground truncate" title={condominio.nombreTitularCuenta}>
              Titular: {condominio.nombreTitularCuenta}
            </p>
          </div>
        )}
        {condominio.bancoRecaudacion && (
          <div className="flex items-start gap-2">
            <Banknote className="h-4 w-4 mt-0.5 text-muted-foreground flex-shrink-0" />
            <p className="text-muted-foreground truncate" title={condominio.bancoRecaudacion}>
              Banco: {condominio.bancoRecaudacion}
            </p>
          </div>
        )}
        {condominio.numeroEtapas && (
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-muted-foreground flex-shrink-0" />
            <p className="text-muted-foreground">
              {condominio.numeroEtapas} etapa{condominio.numeroEtapas > 1 ? 's' : ''}
            </p>
          </div>
        )}
        {condominio.numeroTorres && (
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-muted-foreground flex-shrink-0" />
            <p className="text-muted-foreground">
              {condominio.numeroTorres} torre{condominio.numeroTorres > 1 ? 's' : ''}
            </p>
          </div>
        )}
        <div className="flex items-center gap-2">
          <Hash className="h-4 w-4 text-muted-foreground flex-shrink-0" />
          <p className="text-muted-foreground">
            {condominio.numeroUnidades} unidades
          </p>
        </div>
        {condominio.adminEmail && (
          <div className="flex items-center gap-2">
            <UsersIcon className="h-4 w-4 text-muted-foreground flex-shrink-0" />
             <p className="text-muted-foreground truncate" title={condominio.adminEmail}>
               Admin: {condominio.adminEmail}
            </p>
          </div>
        )}
      </CardContent>
      <CardFooter className="flex flex-col items-center gap-2 pt-4">
          <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
              <Button 
                  variant="outline" 
                  size="sm" 
                  className="w-full md:w-auto rounded-md"
                  onClick={() => onEdit(condominio)}
                  disabled={isSupervisor}
              >
                  <Edit className="h-4 w-4 mr-1" /> Editar
              </Button>
              <Button 
                  variant="destructive" 
                  size="sm" 
                  className="w-full md:w-auto rounded-md"
                  onClick={() => condominio.id && onDelete(condominio.id)}
                  disabled={isSupervisor}
              >
                  <Trash2 className="h-4 w-4 mr-1" /> Eliminar
              </Button>
          </div>
          <Button
              variant={isSelected ? "default" : "outline"}
              size="sm"
              className="w-full md:w-auto md:min-w-[180px] rounded-md"
              onClick={() => onSelect(condominio)}
              disabled={isSelected}
          >
              {isSelected ? (
                  <CheckCircle className="h-4 w-4 mr-1" />
              ) : (
                  <CircleDotDashed className="h-4 w-4 mr-1" />
              )}
              {isSelected ? 'Seleccionado' : 'Seleccionar'}
          </Button>
           <Link href={`/condominio/${encodeURIComponent(condominio.id || condominio.nombre)}/etapas`} className="w-full md:w-auto">
              <Button variant="outline" size="sm" className="w-full md:w-auto md:min-w-[180px] h-auto py-2 flex items-center justify-center rounded-md">
                  <Layers className="mr-2 h-4 w-4 flex-shrink-0" />
                  <span className="whitespace-normal text-center leading-tight">Gestionar Etapas</span>
              </Button>
          </Link>
      </CardFooter>
    </Card>
  );
};

export default CondominioCardItem;
