
"use client";

import type { SVGProps } from "react";
import { useState, useEffect, useRef } from "react";

interface CatSVGProps extends SVGProps<SVGSVGElement> {
  blinkOnPasswordFocus?: boolean;
  isEmailFieldFocused?: boolean;
  emailInputLength?: number;
  emailInputVCenterPosition?: number | null;
}

export default function CatSVG(props: CatSVGProps) {
  const {
    blinkOnPasswordFocus = false,
    isEmailFieldFocused = false,
    emailInputLength = 0,
    emailInputVCenterPosition = null,
    ...svgProps
  } = props;

  const svgRef = useRef<SVGSVGElement>(null);
  const mousePositionRef = useRef({ x: 0, y: 0 });

  const originalLeftPupil = { x: 100, y: 170 };
  const originalRightPupil = { x: 200, y: 170 };
  const maxPupilDisplacement = 12;
  const SCAN_RANGE_PER_EYE = 24; // Total horizontal scan range
  const MAX_TEXT_LENGTH_FOR_SCAN = 30;
  const ARC_CURVATURE_AMOUNT = 3; // How much the pupil moves up at the horizontal extremes of a scan

  const [leftPupilPosition, setLeftPupilPosition] = useState(originalLeftPupil);
  const [rightPupilPosition, setRightPupilPosition] = useState(originalRightPupil);
  const [lastMouseTargetedPupilOffset, setLastMouseTargetedPupilOffset] = useState({ x: 0, y: 0 });

  const [internalIsBlinking, setInternalIsBlinking] = useState(false);
  const [headTransform, setHeadTransform] = useState("");
  const [noseTransform, setNoseTransform] = useState("");

  const headScaleAmplitude = 0.02;
  const noseTranslateAmplitude = 1.5;
  const animationSpeed = 0.001;

  const actualIsBlinking = blinkOnPasswordFocus || internalIsBlinking;

  useEffect(() => {
    let blinkTimeoutId: NodeJS.Timeout | null = null;
    let mainBlinkCycleTimeoutId: NodeJS.Timeout | null = null;
    const blinkDuration = 150;
    const interBlinkDelay = 100;

    const performAutoBlink = (isDouble: boolean) => {
      setInternalIsBlinking(true);
      blinkTimeoutId = setTimeout(() => {
        setInternalIsBlinking(false);
        if (isDouble) {
          blinkTimeoutId = setTimeout(() => {
            setInternalIsBlinking(true);
            blinkTimeoutId = setTimeout(() => {
              setInternalIsBlinking(false);
            }, blinkDuration);
          }, interBlinkDelay);
        }
      }, blinkDuration);
    };

    const scheduleNextAutoBlink = () => {
      if (blinkOnPasswordFocus) {
        if (mainBlinkCycleTimeoutId) clearTimeout(mainBlinkCycleTimeoutId);
        if (blinkTimeoutId) clearTimeout(blinkTimeoutId);
        setInternalIsBlinking(false);
        return;
      }

      mainBlinkCycleTimeoutId = setTimeout(() => {
        const isDouble = Math.random() < 0.3;
        performAutoBlink(isDouble);
        scheduleNextAutoBlink();
      }, 3000 + (Math.random() * 1500 - 750));
    };

    if (!blinkOnPasswordFocus) {
      scheduleNextAutoBlink();
    } else {
      if (mainBlinkCycleTimeoutId) clearTimeout(mainBlinkCycleTimeoutId);
      if (blinkTimeoutId) clearTimeout(blinkTimeoutId);
      setInternalIsBlinking(false);
    }

    return () => {
      if (blinkTimeoutId) clearTimeout(blinkTimeoutId);
      if (mainBlinkCycleTimeoutId) clearTimeout(mainBlinkCycleTimeoutId);
    };
  }, [blinkOnPasswordFocus]);

  useEffect(() => {
    const handleMouseMove = (event: MouseEvent) => {
      mousePositionRef.current = { x: event.clientX, y: event.clientY };
    };
    window.addEventListener("mousemove", handleMouseMove);

    let animationFrameId: number;
    let startTime: number | null = null;

    const animate = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const elapsedTime = timestamp - startTime;

      let pupilTargetX = 0;
      let pupilTargetY = 0;

      if (svgRef.current && !actualIsBlinking) {
        // Condition 1: Email field focused, HAS TEXT, and we have VCenter -> SCAN TEXT & LOOK AT INPUT
        if (isEmailFieldFocused && emailInputLength > 0 && emailInputVCenterPosition !== null) {
          const svgRect = svgRef.current.getBoundingClientRect();
          const svgCenterY = svgRect.top + svgRect.height / 2;

          const deltaYToInput = emailInputVCenterPosition - svgCenterY;
          const angleToInputY = Math.atan2(deltaYToInput, 300);
          // Make the cat look more downwards
          const distanceToInputY = Math.min(Math.abs(deltaYToInput) / 1, maxPupilDisplacement);
          const pupilTargetY_for_input_gaze = Math.sin(angleToInputY) * distanceToInputY;
          
          const normalizedLength = Math.max(0, emailInputLength - 1);
          const denominator = Math.max(1, MAX_TEXT_LENGTH_FOR_SCAN - 1);
          const textProgress = Math.min(normalizedLength / denominator, 1.0);
          pupilTargetX = (textProgress - 0.5) * SCAN_RANGE_PER_EYE;
          
          // Arc calculation
          const normalizedHorizontalScan = pupilTargetX / (SCAN_RANGE_PER_EYE / 2); // -1 to 1
          // Use squared value for a more pronounced curve at extremes, and negative to move upwards
          const pupilTargetY_arc_offset = -(normalizedHorizontalScan ** 2) * ARC_CURVATURE_AMOUNT;

          pupilTargetY = pupilTargetY_for_input_gaze + pupilTargetY_arc_offset;


        } else {
          // Condition 2: ALL OTHER CASES (not focused OR focused but empty OR no VCenter) -> FOLLOW MOUSE
          const svgRect = svgRef.current.getBoundingClientRect();
          const svgCenterX = svgRect.left + svgRect.width / 2;
          const svgCenterY = svgRect.top + svgRect.height / 2;

          const deltaXMouse = mousePositionRef.current.x - svgCenterX;
          const deltaYMouse = mousePositionRef.current.y - svgCenterY;
          const angleMouse = Math.atan2(deltaYMouse, deltaXMouse);
          const mouseFollowSensitivity = 20; 
          const distanceMouse = Math.min(
            Math.sqrt(deltaXMouse * deltaXMouse + deltaYMouse * deltaYMouse) / mouseFollowSensitivity,
            maxPupilDisplacement
          );
          pupilTargetX = Math.cos(angleMouse) * distanceMouse;
          pupilTargetY = Math.sin(angleMouse) * distanceMouse;
          setLastMouseTargetedPupilOffset({ x: pupilTargetX, y: pupilTargetY });
        }

        // Apply displacement limits
        const finalPupilDisplacementX = Math.max(-maxPupilDisplacement, Math.min(maxPupilDisplacement, pupilTargetX));
        const finalPupilDisplacementY = Math.max(-maxPupilDisplacement, Math.min(maxPupilDisplacement, pupilTargetY));
        
        setLeftPupilPosition({
          x: originalLeftPupil.x + finalPupilDisplacementX,
          y: originalLeftPupil.y + finalPupilDisplacementY,
        });
        setRightPupilPosition({
          x: originalRightPupil.x + finalPupilDisplacementX,
          y: originalRightPupil.y + finalPupilDisplacementY,
        });

      } else if (actualIsBlinking) {
        // Reset pupil position when blinking
        setLeftPupilPosition(originalLeftPupil);
        setRightPupilPosition(originalRightPupil);
      }

      const headScaleY = 1 + headScaleAmplitude * Math.sin(animationSpeed * elapsedTime);
      const headOriginX = 150;
      const headOriginY = 175;
      setHeadTransform(`translate(${headOriginX} ${headOriginY}) scale(1 ${headScaleY}) translate(-${headOriginX} -${headOriginY})`);

      const noseTranslateY = noseTranslateAmplitude * Math.sin(animationSpeed * elapsedTime * 1.5);
      setNoseTransform(`translate(0 ${noseTranslateY})`);

      animationFrameId = requestAnimationFrame(animate);
    };

    animationFrameId = requestAnimationFrame(animate);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      cancelAnimationFrame(animationFrameId);
    };
  }, [
      actualIsBlinking, isEmailFieldFocused, emailInputLength, emailInputVCenterPosition,
      headScaleAmplitude, noseTranslateAmplitude, animationSpeed,
      maxPupilDisplacement, SCAN_RANGE_PER_EYE, MAX_TEXT_LENGTH_FOR_SCAN, ARC_CURVATURE_AMOUNT
  ]);

  return (
    <svg ref={svgRef} viewBox="0 0 300 300" xmlns="http://www.w3.org/2000/svg" {...svgProps}>
      <g>
        <g transform={headTransform}>
          <path d="M40 280 V100 C40 70, 70 50, 95 70 L150 120 L205 70 C230 50, 260 70, 260 100 V280 Z" fill="#1c1c1c"/>
          <path d="M95 70 L45 25 C35 15, 10 30, 10 60 V100 Z" fill="#1c1c1c"/>
          <path d="M205 70 L255 25 C265 15, 290 30, 290 60 V100 Z" fill="#1c1c1c"/>
        </g>

        {actualIsBlinking ? (
          <>
            <line x1="70" y1="170" x2="130" y2="170" stroke="#4A4A4A" strokeWidth="10" strokeLinecap="round" />
            <line x1="170" y1="170" x2="230" y2="170" stroke="#4A4A4A" strokeWidth="10" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="100" cy="170" r="45" fill="#FFD700"/>
            <circle cx="200" cy="170" r="45" fill="#FFD700"/>
            <circle cx={leftPupilPosition.x} cy={leftPupilPosition.y} r="30" fill="#1c1c1c"/>
            <circle cx={rightPupilPosition.x} cy={rightPupilPosition.y} r="30" fill="#1c1c1c"/>
          </>
        )}

        <g transform={noseTransform}>
          <ellipse cx="150" cy="225" rx="15" ry="10" fill="gray"/>
        </g>
      </g>
    </svg>
  );
}

