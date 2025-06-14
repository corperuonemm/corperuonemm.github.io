
"use client";

import type React from 'react';
import Lottie, { type LottieComponentProps } from "lottie-react";
import { cn } from '@/lib/utils';

interface LottieAnimationProps {
  animationData: string | object; // URL path (string) or pre-loaded JSON object
  className?: string;
  loop?: boolean;
  autoplay?: boolean;
}

const LottieAnimation: React.FC<LottieAnimationProps> = ({
  animationData,
  className,
  loop = true,
  autoplay = true,
}) => {
  const baseProps: Omit<LottieComponentProps, 'animationData' | 'path'> = {
    loop,
    autoplay,
    style: { width: '100%', height: '100%' },
    onDOMLoaded: () => {
      console.log("Lottie DOM Loaded (from path or object data)");
    },
    onDataReady: () => {
      console.log("Lottie Data Ready (from path or object data)");
    },
    onError: (error) => {
      console.error("Lottie internal error:", error);
    },
    onDataFailed: () => {
      console.error("Lottie data failed to load (onDataFailed). This can happen if the path is incorrect or the server responds with an error.");
    },
  };

  let lottiePlayerProps: LottieComponentProps;

  if (typeof animationData === 'string') {
    lottiePlayerProps = { ...baseProps, path: animationData };
  } else if (typeof animationData === 'object' && animationData !== null) {
    lottiePlayerProps = { ...baseProps, animationData: animationData };
  } else {
    return (
      <div className={cn("flex h-full w-full items-center justify-center text-muted-foreground", className)}>
        Fuente de animación inválida o no proporcionada.
      </div>
    );
  }

  if (!lottiePlayerProps.animationData && !lottiePlayerProps.path) {
    return (
      <div className={cn("flex h-full w-full items-center justify-center text-muted-foreground", className)}>
        Datos de animación no disponibles.
      </div>
    );
  }

  return (
    <div className={className}>
      <Lottie
        animationData={lottiePlayerProps.animationData}
        path={lottiePlayerProps.path}
        loop={lottiePlayerProps.loop}
        autoplay={lottiePlayerProps.autoplay}
        style={lottiePlayerProps.style}
        onDOMLoaded={lottiePlayerProps.onDOMLoaded}
        onDataReady={lottiePlayerProps.onDataReady}
        onError={lottiePlayerProps.onError}
        onDataFailed={lottiePlayerProps.onDataFailed}
        lottieRef={lottiePlayerProps.lottieRef}
        key={typeof animationData === 'string' ? animationData : undefined} // Add key if path is used
      />
    </div>
  );
};

export default LottieAnimation;
