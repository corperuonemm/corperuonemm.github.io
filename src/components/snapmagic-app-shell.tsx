'use client';

import * as React from 'react';
import { Download, Info } from 'lucide-react';
import ImageUploadButton from '@/components/image-upload-button';
import ImagePreview from '@/components/image-preview';
import AiSuggestionsDisplay from '@/components/ai-suggestions-display';
import FilterPalette from '@/components/filter-palette';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PREDEFINED_FILTERS, type Filter } from '@/lib/image-filters';
import { suggestImageFiltersAction } from '@/app/actions';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

const SnapMagicAppShell: React.FC = () => {
  const [originalImageSrc, setOriginalImageSrc] = React.useState<string | null>(null);
  const [filterIdeas, setFilterIdeas] = React.useState<string[]>([]);
  const [currentFilter, setCurrentFilter] = React.useState<Filter>(PREDEFINED_FILTERS[0]); 
  const [isLoadingAi, setIsLoadingAi] = React.useState<boolean>(false);
  const [isUploading, setIsUploading] = React.useState<boolean>(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const { toast } = useToast();

  const handleImageSelect = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast({
        title: "Invalid File Type",
        description: "Please upload an image file (e.g., PNG, JPG, GIF).",
        variant: "destructive",
      });
      return;
    }

    setIsUploading(true);
    setErrorMessage(null);
    const reader = new FileReader();
    reader.onloadend = async () => {
      const dataUri = reader.result as string;
      setOriginalImageSrc(dataUri);
      setCurrentFilter(PREDEFINED_FILTERS[0]); 
      setFilterIdeas([]); 
      setIsUploading(false);

      setIsLoadingAi(true);
      try {
        const result = await suggestImageFiltersAction({ photoDataUri: dataUri });
        if (result.error) {
          throw new Error(result.error);
        }
        setFilterIdeas(result.suggestedFilters || []);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown AI error";
        console.error("AI Suggestion Error:", error);
        setErrorMessage(`AI Suggestion Failed: ${message}`);
        setFilterIdeas([]); 
      } finally {
        setIsLoadingAi(false);
      }
    };
    reader.onerror = () => {
      setIsUploading(false);
      setErrorMessage("File Read Error: Could not read the selected file.");
    };
    reader.readAsDataURL(file);
  };

  const handleFilterSelect = (filter: Filter) => {
    setCurrentFilter(filter);
  };

  const handleDownload = () => {
    if (!originalImageSrc) return;

    const image = new Image(); // Using browser's Image constructor
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        toast({ title: "Download Error", description: "Could not create image canvas.", variant: "destructive" });
        return;
      }

      if (currentFilter.css !== 'none') {
        ctx.filter = currentFilter.css;
      }
      
      ctx.drawImage(image, 0, 0);
      ctx.filter = 'none'; 

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `snapmagic_${currentFilter.name.toLowerCase().replace(/\s+/g, '_') || 'filtered'}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
       toast({
        title: "Image Downloaded",
        description: "Your masterpiece is saved!",
      });
    };
    image.onerror = () => {
       toast({ title: "Download Error", description: "Could not load image for download.", variant: "destructive" });
    };
    image.src = originalImageSrc;
  };

  return (
    <div className="container mx-auto max-w-3xl py-4 md:py-8 px-4">
      <header className="text-center mb-6 md:mb-10">
        <h1 className="text-4xl md:text-5xl font-headline font-bold text-primary tracking-tight">
          SnapMagic
        </h1>
        <p className="text-md md:text-lg text-muted-foreground mt-2">
          Upload a photo, get AI filter ideas, and apply cool effects!
        </p>
      </header>

      <Card className="p-4 md:p-8 shadow-xl bg-card">
        <CardContent className="pt-6">
          <div className="flex flex-col gap-6 md:gap-8 items-center">
            <ImageUploadButton 
              onImageSelect={handleImageSelect} 
              isLoading={isUploading} 
            />

            {errorMessage && (
               <Alert variant="destructive" className="w-full">
                 <Info className="h-4 w-4" />
                 <AlertTitle>Error</AlertTitle>
                 <AlertDescription>{errorMessage}</AlertDescription>
               </Alert>
            )}

            <ImagePreview 
              src={originalImageSrc} 
              filterCss={currentFilter.css} 
              altText={currentFilter.name === 'None' ? 'Original image' : `Image with ${currentFilter.name} filter`}
              className="w-full"
            />

            {originalImageSrc && (
              <>
                <AiSuggestionsDisplay ideas={filterIdeas} isLoading={isLoadingAi} />
                <FilterPalette
                  filters={PREDEFINED_FILTERS}
                  activeFilterName={currentFilter.name}
                  onSelectFilter={handleFilterSelect}
                />
                <Button
                  onClick={handleDownload}
                  disabled={!originalImageSrc || isUploading || isLoadingAi}
                  className="w-full max-w-xs mt-4"
                  aria-label="Download the filtered image"
                >
                  <Download className="mr-2 h-5 w-5" />
                  Download Image
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default SnapMagicAppShell;
