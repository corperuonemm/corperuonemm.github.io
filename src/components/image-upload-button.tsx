'use client';

import * as React from 'react';
import { UploadCloud } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface ImageUploadButtonProps {
  onImageSelect: (file: File) => void;
  isLoading?: boolean;
  className?: string;
}

const ImageUploadButton: React.FC<ImageUploadButtonProps> = ({ onImageSelect, isLoading, className }) => {
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onImageSelect(file);
    }
    // Reset file input to allow uploading the same file again
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleButtonClick = () => {
    fileInputRef.current?.click();
  };

  return (
    <>
      <Button
        onClick={handleButtonClick}
        disabled={isLoading}
        className={cn("w-full max-w-xs", className)}
        aria-label="Upload an image"
      >
        <UploadCloud className="mr-2 h-5 w-5" />
        {isLoading ? 'Processing...' : 'Upload Image'}
      </Button>
      <input
        type="file"
        ref={fileInputRef}
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
        aria-hidden="true"
        id="image-upload-input"
      />
    </>
  );
};

export default ImageUploadButton;
