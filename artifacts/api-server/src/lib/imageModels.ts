export type ImageModelVerificationStatus = "tested" | "pending" | "unavailable";

export type ImageModel = {
  id: string;
  name: string;
  role: string;
  verificationStatus: ImageModelVerificationStatus;
  credits?: number;
  supportsSourceImage?: boolean;
  qualityOptions?: { quality: "standard" | "medium" | "high"; label: string; credits: number }[];
};

export const DEFAULT_IMAGE_MODEL_ID = "gpt-image-2";
export const NANO_BANANA_2_MODEL_ID = "nano-banana-2";
export const NANO_BANANA_PRO_4K_MODEL_ID = "nano-banana-pro-4k";
// APINet public tariff: tier("base", p*3.45 + c*20.7 + img_o*207).
// The verified 4K result used 2,000 image tokens. Meduha charges its own fixed credits.
export const NANO_BANANA_PRO_4K_CREDITS = 6;

export const IMAGE_MODEL_CATALOG: readonly ImageModel[] = [
  {
    id: NANO_BANANA_2_MODEL_ID,
    name: "Nano Banana 2",
    role: "Выберите качество: 1K, 2K или 4K",
    verificationStatus: "tested",
    credits: 3,
    supportsSourceImage: true,
    qualityOptions: [
      { quality: "standard", label: "1K", credits: 3 },
      { quality: "medium", label: "2K", credits: 4 },
      { quality: "high", label: "4K", credits: 6 },
    ],
  },
  {
    id: "gpt-image-2",
    name: "GPT Image 2",
    role: "Основная модель",
    verificationStatus: "tested",
    credits: 2,
    supportsSourceImage: true,
  },
  {
    id: "google/imagen-4.0-ultra",
    name: "Imagen 4 Ultra",
    role: "Максимальное качество",
    verificationStatus: "unavailable",
  },
  {
    id: "black-forest-labs/FLUX.2-max",
    name: "FLUX.2 Max",
    role: "Стиль и качество",
    verificationStatus: "pending",
  },
  {
    id: "google/imagen-4.0-fast",
    name: "Imagen 4 Fast",
    role: "Быстрый черновик",
    verificationStatus: "pending",
  },
  {
    id: "black-forest-labs/FLUX.1-kontext-pro",
    name: "FLUX.1 Kontext Pro",
    role: "Редактирование по референсу",
    verificationStatus: "pending",
  },
  {
    id: "qwen-image-edit",
    name: "Qwen Image Edit",
    role: "Редактирование изображения",
    verificationStatus: "pending",
  },
  {
    id: "Qwen/Qwen-Image-2.0-Pro",
    name: "Qwen Image 2.0 Pro",
    role: "Текст и детали в кадре",
    verificationStatus: "pending",
  },
  {
    id: NANO_BANANA_PRO_4K_MODEL_ID,
    name: "Nano Banana Pro 4K",
    role: "4096×4096 · генерация и правка по фото",
    verificationStatus: "tested",
    credits: NANO_BANANA_PRO_4K_CREDITS,
    supportsSourceImage: true,
  },
  {
    id: "black-forest-labs/FLUX.1-schnell",
    name: "FLUX.1 Schnell",
    role: "Альтернативный быстрый draft",
    verificationStatus: "pending",
  },
  {
    id: "doubao-seededit-3-0-i2i-250628",
    name: "SeedEdit 3.0",
    role: "Редактирование по входному изображению",
    verificationStatus: "pending",
  },
  {
    id: "gemini-3.1-flash-image-2k",
    name: "Gemini 3.1 Flash Image 2K",
    role: "Быстрый image-вариант",
    verificationStatus: "pending",
  },
  {
    id: "black-forest-labs/FLUX.2-pro",
    name: "FLUX.2 Pro",
    role: "Гибкая генерация изображений",
    verificationStatus: "pending",
  },
] as const;

export function isSupportedImageModel(modelId: string): boolean {
  return IMAGE_MODEL_CATALOG.some(
    (model) => model.id === modelId && model.verificationStatus === "tested",
  );
}

export function imageCreditCost(modelId: string, quality?: string): number {
  const model = IMAGE_MODEL_CATALOG.find((candidate) => candidate.id === modelId && candidate.verificationStatus === "tested");
  if (!model) throw new Error("Image model is not available");
  if (model.id === NANO_BANANA_2_MODEL_ID) {
    const option = model.qualityOptions?.find((candidate) => candidate.quality === (quality ?? "standard"));
    if (!option) throw new Error("Nano Banana 2 quality is not available");
    return option.credits;
  }
  return model.credits ?? 2;
}

export function imageProviderModelId(modelId: string, quality?: string): string {
  if (modelId !== NANO_BANANA_2_MODEL_ID) return modelId;
  switch (quality ?? "standard") {
    case "standard": return "nano-banana-2";
    case "medium": return "nano-banana-2-2k";
    case "high": return "nano-banana-2-4k";
    default: throw new Error("Nano Banana 2 quality is not available");
  }
}