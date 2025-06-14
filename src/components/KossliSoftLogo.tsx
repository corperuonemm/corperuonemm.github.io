
import { Cpu } from 'lucide-react';
import type React from 'react';
import { cn } from '@/lib/utils';

interface KossliSoftLogoProps {
  iconSize?: number;
  textSize?: string; // Tailwind text size class e.g., "text-2xl"
  className?: string;
  iconClassName?: string;
  textClassName?: string; // This will apply to the overall span container for text
}

const KossliSoftLogo: React.FC<KossliSoftLogoProps> = ({
  iconSize = 32,
  textSize = 'text-2xl',
  className,
  iconClassName,
  textClassName,
}) => {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Cpu size={iconSize} className={cn("stroke-accent", iconClassName)} />
      <span className={cn(`font-bold font-headline tracking-tight ${textSize}`, textClassName)}>
        <span className="text-primary">Corperu</span>
        <span className="text-accent">One</span>
      </span>
    </div>
  );
};

export default KossliSoftLogo;
