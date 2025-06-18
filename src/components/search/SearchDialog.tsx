
"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  // DialogHeader, // No se usa DialogHeader directamente, se usa Command con input
  // DialogTitle, // No se usa
  // DialogDescription, // No se usa
} from "@/components/ui/dialog";
import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem, CommandSeparator } from "@/components/ui/command";
import { Search as SearchIcon, CornerDownLeft, X as ClearIcon } from "lucide-react";
import { searchablePages, type SearchablePage } from "@/lib/search-data";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button"; // For a potential clear button

interface SearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function SearchDialog({ open, onOpenChange }: SearchDialogProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1); // -1 para que nada esté activo al inicio
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  const filteredResults = useMemo(() => {
    if (!searchTerm.trim()) {
      return [];
    }
    const lowerSearchTerm = searchTerm.toLowerCase();
    return searchablePages.filter(
      (page) =>
        page.title.toLowerCase().includes(lowerSearchTerm) ||
        page.keywords.some((keyword) => keyword.toLowerCase().includes(lowerSearchTerm)) ||
        (page.parentPath && page.parentPath.toLowerCase().includes(lowerSearchTerm)) ||
        page.path.toLowerCase().includes(lowerSearchTerm)
    );
  }, [searchTerm]);

  // Efecto para resetear el índice activo cuando los resultados cambian o el término de búsqueda se limpia
  useEffect(() => {
    setActiveIndex(filteredResults.length > 0 ? 0 : -1);
  }, [filteredResults]);
  
  // Efecto para enfocar el input cuando el diálogo se abre
  useEffect(() => {
    if (open) {
      // Pequeño delay para asegurar que el diálogo esté renderizado y el input sea enfocable
      const timeoutId = setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
      return () => clearTimeout(timeoutId);
    } else {
      setSearchTerm(""); // Limpiar término al cerrar
    }
  }, [open]);


  const handleSelectResult = useCallback((path: string) => {
    router.push(path);
    onOpenChange(false);
    setSearchTerm("");
    setActiveIndex(-1);
  }, [router, onOpenChange]);

  // Efecto para manejar la navegación por teclado
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!open || filteredResults.length === 0) return;

      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveIndex((prevIndex) => (prevIndex + 1) % filteredResults.length);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex((prevIndex) => (prevIndex - 1 + filteredResults.length) % filteredResults.length);
      } else if (event.key === "Enter") {
        event.preventDefault();
        if (activeIndex >= 0 && activeIndex < filteredResults.length) {
          handleSelectResult(filteredResults[activeIndex].path);
        }
      } else if (event.key === "Escape") {
        onOpenChange(false);
      }
    };

    if (open) {
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, filteredResults, activeIndex, handleSelectResult, onOpenChange]);

  return (
    <Dialog open={open} onOpenChange={(newOpenState) => { onOpenChange(newOpenState); if (!newOpenState) setSearchTerm(""); setActiveIndex(-1); }}>
      <DialogContent className="p-0 sm:max-w-xl md:max-w-2xl overflow-hidden shadow-2xl rounded-xl top-[20%] sm:top-[15%] transform-none sm:translate-y-0">
        <Command shouldFilter={false} className="[&>[cmdk-group]]:px-1.5">
          <div className="flex items-center border-b px-3">
            <SearchIcon className="mr-2 h-4 w-4 shrink-0 opacity-50" />
            <CommandInput
              ref={inputRef}
              value={searchTerm}
              onValueChange={setSearchTerm}
              placeholder="Busca páginas, configuraciones, secciones..."
              className="flex h-11 w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 border-0 focus-visible:ring-0 focus-visible:ring-transparent focus-visible:ring-offset-0"
            />
            {searchTerm && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0 ml-1"
                onClick={() => { setSearchTerm(""); inputRef.current?.focus(); }}
                aria-label="Limpiar búsqueda"
              >
                <ClearIcon className="h-4 w-4 text-muted-foreground" />
              </Button>
            )}
          </div>
          <ScrollArea className="max-h-[calc(70vh-120px)] min-h-[100px]"> {/* Altura mínima y máxima */}
            <CommandList>
              {!searchTerm.trim() && (
                <div className="py-6 text-center text-sm text-muted-foreground">
                  Escribe para empezar a buscar...
                </div>
              )}
              {searchTerm.trim() && filteredResults.length === 0 && (
                <CommandEmpty>No se encontraron resultados para "{searchTerm}".</CommandEmpty>
              )}
              {filteredResults.length > 0 && (
                <CommandGroup heading={`Resultados (${filteredResults.length})`}>
                  {filteredResults.map((page, index) => {
                    const PageIcon = page.icon;
                    return (
                      <CommandItem
                        key={page.path}
                        value={page.title + " " + page.keywords.join(" ") + " " + page.parentPath + " " + page.path}
                        onSelect={() => handleSelectResult(page.path)}
                        className={cn(
                          "flex items-center justify-between cursor-pointer rounded-lg px-2 py-2.5 text-sm", // Aumentado padding
                          index === activeIndex && "bg-accent text-accent-foreground"
                        )}
                        data-active={index === activeIndex}
                      >
                        <div className="flex items-center gap-2.5"> {/* Aumentado gap */}
                          {PageIcon && <PageIcon className="h-4 w-4 text-muted-foreground" />}
                          <div className="flex flex-col">
                            <span className="font-medium text-foreground">{page.title}</span>
                            {page.parentPath && (
                              <span className="text-xs text-muted-foreground">
                                {page.parentPath}
                              </span>
                            )}
                          </div>
                        </div>
                        {index === activeIndex && <CornerDownLeft className="h-4 w-4 text-muted-foreground" />}
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              )}
            </CommandList>
          </ScrollArea>
          <CommandSeparator />
          <div className="p-2 text-xs text-muted-foreground text-center border-t">
            Navega con <kbd className="pointer-events-none inline-flex h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium opacity-100">↑</kbd> <kbd className="pointer-events-none inline-flex h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium opacity-100">↓</kbd> y <kbd className="pointer-events-none inline-flex h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium opacity-100">↵</kbd> para seleccionar.
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

