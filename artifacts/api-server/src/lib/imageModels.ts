export type ImageModelVerificationStatus = "tested" | "pending" | "unavailable";

export type ImageModel = {
  id: string;
  name: string;
  role: string;
  verificationStatus: ImageModelVerificationStatus;
};

export const DEFAULT_IMAGE_MODEL_ID = "gpt-image-2";

export const IMAGE_MODEL_CATALOG: readonly ImageModel[] = [
  {
    id: "gpt-image-2",
    name: "GPT Image 2",
    role: "Основная модель",
    verificationStatus: "tested",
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
    id: "nano-banana-pro-4k",
    name: "Nano Banana Pro 4K",
    role: "Премиальный high-resolution",
    verificationStatus: "pending",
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