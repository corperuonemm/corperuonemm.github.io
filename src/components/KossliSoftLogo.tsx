
import type React from 'react';
import { cn } from '@/lib/utils';

interface KossliSoftLogoProps {
  textSize?: string; // Tailwind text size class e.g., "text-2xl"
  className?: string;
  textClassName?: string; // This will apply to the overall span container for text
}

const KossliSoftLogo: React.FC<KossliSoftLogoProps> = ({
  textSize = 'text-2xl',
  className,
  textClassName,
}) => {
  return (
    <div className={cn("flex items-center", className)}>
      <span className={cn(`font-bold font-headline tracking-tight ${textSize}`, textClassName)}>
        <span className="text-primary">Corperu</span>
        <span className="text-accent">One</span>
      </span>
    </div>
  );
};

export default KossliSoftLogo;
