// src/app/actions.ts
'use server';

import { suggestFilters as genAiSuggestFilters, type SuggestFiltersInput, type SuggestFiltersOutput } from '@/ai/flows/suggest-filters';
import { z } from 'zod';

const suggestFiltersActionInputSchema = z.object({
  photoDataUri: z.string().startsWith('data:image/', { message: "Invalid image data URI format." }),
});

// Define a success type for the action output
interface SuggestFiltersSuccessOutput extends SuggestFiltersOutput {
  error?: never; // Explicitly make error undefined for success
}

interface SuggestFiltersErrorOutput {
  error: string;
  suggestedFilters?: never; // Explicitly make suggestedFilters undefined for error
}

export async function suggestImageFiltersAction(
  input: SuggestFiltersInput
): Promise<SuggestFiltersSuccessOutput | SuggestFiltersErrorOutput> {
  const validation = suggestFiltersActionInputSchema.safeParse(input);
  if (!validation.success) {
    return { error: "Invalid input: " + validation.error.issues.map(i => i.message).join(', ') };
  }

  try {
    // The genAiSuggestFilters already returns SuggestFiltersOutput which matches SuggestFiltersSuccessOutput structure.
    const result: SuggestFiltersOutput = await genAiSuggestFilters(validation.data);
    return result; // Automatically fits SuggestFiltersSuccessOutput
  } catch (e) {
    console.error("Error suggesting filters via action:", e);
    // Check if e is an instance of Error to safely access message property
    const errorMessage = e instanceof Error ? e.message : "An unknown error occurred.";
    return { error: `Failed to get filter suggestions: ${errorMessage}` };
  }
}
