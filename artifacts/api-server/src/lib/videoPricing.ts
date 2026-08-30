import { TOGETHER_SEEDANCE_MODEL_ID } from "./together";

export type SeedanceResolution = "480p" | "720p";

// Provider reference costs are intentionally server-only and never serialized.
// Keep these values current for internal margin reviews.
export const TOGETHER_SEEDANCE_PROVIDER_USD_PER_SECOND: Record<SeedanceResolution, number> = {
  "480p": 0.115,
  "720p": 0.249,
};

const INTERNAL_CREDITS_PER_FIVE_SECONDS: Record<SeedanceResolution, number> = {
  "480p": 1,
  "720p": 2,
};

export function seedanceCreditCost(durationSeconds: number, resolution: SeedanceResolution): number {
  if (!Number.isInteger(durationSeconds) || durationSeconds < 4 || durationSeconds > 30) {
    throw new Error("Seedance duration must be an integer between 4 and 30 seconds");
  }
  return 1 + Math.ceil(durationSeconds / 5) * INTERNAL_CREDITS_PER_FIVE_SECONDS[resolution];
}

export function videoCreditCost(input: {
  modelId: string;
  durationSeconds: number;
  resolution?: SeedanceResolution;
}): number {
  if (input.modelId === TOGETHER_SEEDANCE_MODEL_ID) {
    return seedanceCreditCost(input.durationSeconds, input.resolution ?? "720p");
  }
  return 3;
}

export function seedanceCreditOptions() {
  return (["480p", "720p"] as const).flatMap((resolution) => (
    Array.from({ length: 27 }, (_, index) => {
      const durationSeconds = index + 4;
      return {
        resolution,
        durationSeconds,
        credits: seedanceCreditCost(durationSeconds, resolution),
      };
    })
  ));
}