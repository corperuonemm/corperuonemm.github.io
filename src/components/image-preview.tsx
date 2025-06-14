'use client';

import * as React from 'react';
import NextImage from 'next/image'; // Renamed to avoid conflict with HTMLImageElement
import { ImageIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface ImagePreviewProps {
  src: string | null;
  filterCss: string;
  altText?: string;
  className?: string;
}

const ImagePreview: React.FC<ImagePreviewProps> = ({ src, filterCss, altText = "Preview", className }) => {
  const [imageError, setImageError] = React.useState(false);

  React.useEffect(() => {
    setImageError(false);
  }, [src]);

  if (!src || imageError) {
    return (
      <Card className={cn("w-full aspect-video flex flex-col items-center justify-center bg-muted/50 border-dashed shadow-none", className)}>
        <CardContent className="flex flex-col items-center justify-center text-center p-6">
          <ImageIcon className="h-16 w-16 text-muted-foreground mb-4" strokeWidth={1} />
          <p className="text-lg font-medium text-muted-foreground">
            {imageError ? "Could not load image." : "Upload an image to see the magic!"}
          </p>
          {!imageError && <p className="text-sm text-muted-foreground">Your photo will appear here.</p>}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className={cn("relative w-full overflow-hidden rounded-lg shadow-lg bg-card aspect-video flex items-center justify-center", className)}>
      <NextImage
        key={src + filterCss} 
        src={src}
        alt={altText}
        width={800} 
        height={600}
        className="object-contain w-full h-full max-h-[70vh] transition-all duration-300 ease-in-out"
        style={{ filter: filterCss }}
        priority 
        onError={() => setImageError(true)}
        unoptimized={src.startsWith('data:')} 
      />
    </div>
  );
};

export default ImagePreview;
