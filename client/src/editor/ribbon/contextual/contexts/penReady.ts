/**
 * Pen-Ready UI & Contextual Contract (Future Compatibility Layer)
 *
 * Prepared for future Drawing/Ink Engine integration without exposing
 * non-functional controls in the current phase.
 */

export const PEN_CONTEXT_ID = 'pen';

export type PenToolType = 'ballpoint' | 'fountain' | 'highlighter' | 'eraser' | 'lasso';

export interface PenPreset {
  id: string;
  label: string;
  toolType: PenToolType;
  color: string;
  strokeWidth: number;
  opacity: number;
}

export interface PenCapabilities {
  pressureSensitivity: boolean;
  tiltSupport: boolean;
  supportsOpacity: boolean;
}

export interface PenToolState {
  activeTool: PenToolType;
  activePresetId: string | null;
  presets: PenPreset[];
  color: string;
  strokeWidth: number;
  opacity: number;
  capabilities: PenCapabilities;
}

export const DEFAULT_PEN_CAPABILITIES: PenCapabilities = {
  pressureSensitivity: false,
  tiltSupport: false,
  supportsOpacity: true,
};
