'use client';

import * as React from 'react';
import { Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';

interface AiSuggestionsDisplayProps {
  ideas: string[];
  isLoading: boolean;
}

const AiSuggestionsDisplay: React.FC<AiSuggestionsDisplayProps> = ({ ideas, isLoading }) => {
  if (isLoading) {
    return (
      <div className="w-full space-y-3 mt-6">
        <div className="flex items-center space-x-2 mb-3">
          <Sparkles className="h-6 w-6 text-primary animate-pulse" />
          <h3 className="text-xl font-semibold text-foreground">AI Filter Ideas</h3>
        </div>
        <div className="flex flex-wrap gap-2">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={i} className="h-8 w-24 rounded-full bg-muted" />
          ))}
        </div>
      </div>
    );
  }

  if (ideas.length === 0) {
    return null; 
  }

  return (
    <div className="w-full mt-6">
      <div className="flex items-center space-x-2 mb-3">
         <Sparkles className="h-6 w-6 text-primary" />
        <h3 className="text-xl font-semibold text-foreground">AI Filter Ideas</h3>
      </div>
      <div className="flex flex-wrap gap-3">
        {ideas.map((idea, index) => (
          <Badge key={index} variant="secondary" className="text-sm px-4 py-2 shadow-sm border-border hover:bg-accent/20 cursor-default">
            {idea}
          </Badge>
        ))}
      </div>
      <p className="text-xs text-muted-foreground mt-2 italic">These are AI-generated suggestions. Pick a filter from the palette below to apply it.</p>
    </div>
  );
};

export default AiSuggestionsDisplay;
