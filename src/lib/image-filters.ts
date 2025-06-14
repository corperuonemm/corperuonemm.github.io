export interface Filter {
  name: string;
  css: string;
}

export const PREDEFINED_FILTERS: Filter[] = [
  { name: "None", css: "none" },
  { name: "Grayscale", css: "grayscale(100%)" },
  { name: "Sepia", css: "sepia(100%)" },
  { name: "Invert", css: "invert(100%)" },
  { name: "Brightness Boost", css: "brightness(140%)" },
  { name: "Contrast Boost", css: "contrast(180%)" },
  { name: "Saturate", css: "saturate(200%)" },
  { name: "Vintage", css: "sepia(60%) contrast(90%) brightness(110%) saturate(120%) hue-rotate(-10deg)" },
  { name: "Cool Blue", css: "hue-rotate(-20deg) saturate(150%) contrast(110%) brightness(105%)" },
  { name: "Warm Glow", css: "sepia(40%) saturate(160%) brightness(110%) contrast(105%)" },
  { name: "Dramatic B&W", css: "contrast(160%) grayscale(100%) brightness(90%)" },
  { name: "Soft Focus", css: "blur(2px) opacity(95%) brightness(105%)" },
  { name: "Pop Art", css: "saturate(300%) contrast(150%)" },
  { name: "Ethereal", css: "opacity(80%) brightness(120%) saturate(120%) blur(1px)" },
  { name: "Technicolor", css: "hue-rotate(45deg) saturate(250%) contrast(130%)" },
];
