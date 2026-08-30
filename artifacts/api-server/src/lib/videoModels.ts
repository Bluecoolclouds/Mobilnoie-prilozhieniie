import { getTogetherConfig, TOGETHER_SEEDANCE_MODEL_ID } from "./together";

export const DEFAULT_VIDEO_TEXT_MODEL_ID = "wan2.6-t2v";
export const DEFAULT_VIDEO_REFERENCE_MODEL_ID = "wan2.6-i2v";
export { TOGETHER_SEEDANCE_MODEL_ID };

export function isTogetherVideoModel(modelId: string): boolean {
  return modelId === TOGETHER_SEEDANCE_MODEL_ID;
}

export function isVideoGenerationAvailable(modelId: string): boolean {
  if (isTogetherVideoModel(modelId)) return getTogetherConfig().videoEnabled;
  return process.env.APINET_VIDEO_GENERATION_ENABLED === "true";
}

export function isSupportedVideoModel(modelId: string, hasReference: boolean): boolean {
  if (isTogetherVideoModel(modelId)) return true;
  return modelId === (
    hasReference ? DEFAULT_VIDEO_REFERENCE_MODEL_ID : DEFAULT_VIDEO_TEXT_MODEL_ID
  );
}