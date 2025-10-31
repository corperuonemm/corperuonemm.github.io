
"use client";

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DollarSign, Hash, AlertTriangle, CheckCircle, XCircle, Gift, Ban, Clock } from 'lucide-react';
import { cn } from "@/lib/utils";

type StatusFilterOption = 'all' | 'Pendiente' | 'Pagado' | 'Vencido' | 'Moroso' | 'Corte' | 'Al día' | 'Refinanciado' | 'aFavor' | 'Anulado';

interface SummaryData {
  count: number;
  totalAmount: number;
  status: StatusFilterOption;
}

interface EstadoSummaryCardProps {
  summary: SummaryData;
}

const statusConfig: Record<StatusFilterOption, { title: string; icon: React.ElementType; colorClasses: string }> = {
  'all': { title: '', icon: () => null, colorClasses: '' },
  'Pendiente': { title: 'Deptos. con Recibos Pendientes', icon: Clock, colorClasses: 'bg-amber-100 dark:bg-amber-900/40 border-amber-400/50 text-amber-800 dark:text-amber-300' },
  'Pagado': { title: 'Deptos. con Recibos Pagados', icon: CheckCircle, colorClasses: 'bg-green-100 dark:bg-green-900/40 border-green-400/50 text-green-800 dark:text-green-300' },
  'Vencido': { title: 'Deptos. con Deuda Vencida', icon: AlertTriangle, colorClasses: 'bg-destructive/10 border-destructive/50 text-destructive-foreground' },
  'Moroso': { title: 'Deptos. en Morosidad', icon: AlertTriangle, colorClasses: 'bg-orange-100 dark:bg-orange-900/40 border-orange-400/50 text-orange-800 dark:text-orange-300' },
  'Corte': { title: 'Deptos. en Proceso de Corte', icon: AlertTriangle, colorClasses: 'bg-red-800/20 border-red-800/50 text-red-100' },
  'Al día': { title: 'Deptos. al Día', icon: CheckCircle, colorClasses: 'bg-blue-100 dark:bg-blue-900/40 border-blue-400/50 text-blue-800 dark:text-blue-300' },
  'Refinanciado': { title: 'Deptos. con Deuda Refinanciada', icon: CheckCircle, colorClasses: 'bg-gray-200 dark:bg-gray-700/40 border-gray-400/50 text-gray-800 dark:text-gray-300' },
  'aFavor': { title: 'Deptos. con Saldo a Favor', icon: Gift, colorClasses: 'bg-teal-100 dark:bg-teal-900/40 border-teal-400/50 text-teal-800 dark:text-teal-300' },
  'Anulado': { title: 'Deptos. con Recibos Anulados', icon: Ban, colorClasses: 'bg-slate-200 dark:bg-slate-700/40 border-slate-400/50 text-slate-800 dark:text-slate-300' },
};

const EstadoSummaryCard: React.FC<EstadoSummaryCardProps> = ({ summary }) => {
  const config = statusConfig[summary.status];
  if (!config) return null;

  const { title, icon: Icon, colorClasses } = config;

  const shouldShowAmount = ['Vencido', 'Moroso', 'Corte', 'aFavor'].includes(summary.status);
  const amountLabel = summary.status === 'aFavor' ? 'Saldo Total a Favor' : 'Monto Total Adeudado';
  const amountColor = summary.status === 'aFavor' ? 'text-teal-600 dark:text-teal-300' : 'text-destructive';

  return (
    <Card className={cn("shadow-md rounded-2xl", colorClasses)}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 pt-4 px-4">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent className="px-4 pb-4">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <div className="flex items-baseline">
            <Hash className="h-5 w-5 mr-1" />
            <div>
              <p className="text-2xl font-bold">{summary.count}</p>
              <p className="text-xs text-muted-foreground">Departamentos</p>
            </div>
          </div>
          {shouldShowAmount && (
            <div className="flex items-baseline">
              <span className="text-2xl font-bold mr-1">S/.</span>
              <div>
                <p className="text-2xl font-bold">{Math.abs(summary.totalAmount).toFixed(2)}</p>
                <p className="text-xs text-muted-foreground">{amountLabel}</p>
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default EstadoSummaryCard;
