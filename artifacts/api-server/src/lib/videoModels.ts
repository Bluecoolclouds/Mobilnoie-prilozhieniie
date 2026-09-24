import { getApinetConfig } from "./apinet";

export const DEFAULT_VIDEO_TEXT_MODEL_ID = "ByteDance/Seedance-2.5";
export const DEFAULT_VIDEO_REFERENCE_MODEL_ID = "wan2.6-i2v";

export function isVideoGenerationAvailable(modelId: string): boolean {
  return modelId === DEFAULT_VIDEO_TEXT_MODEL_ID
    && getApinetConfig().configured
    && process.env.MEDUHA_GENERATION_ENABLED !== "false";
}

export function isSupportedVideoModel(modelId: string, hasReference: boolean): boolean {
  return !hasReference && modelId === DEFAULT_VIDEO_TEXT_MODEL_ID;
}