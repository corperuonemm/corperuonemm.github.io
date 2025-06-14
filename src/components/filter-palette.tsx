'use client';

import * as React from 'react';
import { Palette } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Filter } from '@/lib/image-filters';
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { cn } from '@/lib/utils';

interface FilterPaletteProps {
  filters: Filter[];
  activeFilterName: string;
  onSelectFilter: (filter: Filter) => void;
}

const FilterPalette: React.FC<FilterPaletteProps> = ({ filters, activeFilterName, onSelectFilter }) => {
  return (
    <div className="w-full mt-6">
      <div className="flex items-center space-x-2 mb-3">
        <Palette className="h-6 w-6 text-primary" />
        <h3 className="text-xl font-semibold text-foreground">Apply a Filter</h3>
      </div>
      <ScrollArea className="w-full whitespace-nowrap rounded-md pb-4">
        <div className="flex space-x-3 py-1">
          {filters.map((filter) => (
            <Button
              key={filter.name}
              variant={activeFilterName === filter.name ? 'default' : 'outline'}
              onClick={() => onSelectFilter(filter)}
              className={cn(
                "transition-all duration-200 ease-in-out transform hover:scale-105 shadow-md text-sm px-4 py-2 h-auto",
                activeFilterName === filter.name ? "ring-2 ring-primary-foreground ring-offset-2 ring-offset-primary scale-105" : "hover:bg-accent/10"
              )}
              aria-pressed={activeFilterName === filter.name}
              aria-label={`Apply ${filter.name} filter`}
            >
              {filter.name}
            </Button>
          ))}
        </div>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    </div>
  );
};

export default FilterPalette;
