export const DEFAULT_VIDEO_TEXT_MODEL_ID = "wan2.6-t2v";
export const DEFAULT_VIDEO_REFERENCE_MODEL_ID = "wan2.6-i2v";

export function isSupportedVideoModel(modelId: string, hasReference: boolean): boolean {
  return modelId === (
    hasReference ? DEFAULT_VIDEO_REFERENCE_MODEL_ID : DEFAULT_VIDEO_TEXT_MODEL_ID
  );
}