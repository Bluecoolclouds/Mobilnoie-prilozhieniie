import { Router, type IRouter } from "express";
import { getApinetConfig } from "../lib/apinet";
import { DEFAULT_VIDEO_TEXT_MODEL_ID, isVideoGenerationAvailable } from "../lib/videoModels";
import { isSunoAvailable } from "../lib/suno";

const router: IRouter = Router();

router.get("/capabilities", (_req, res) => {
  const generationFlag = process.env.MEDUHA_GENERATION_ENABLED;
  const imageAvailable = generationFlag !== "false" && getApinetConfig().configured;
  const videoAvailable = isVideoGenerationAvailable(DEFAULT_VIDEO_TEXT_MODEL_ID);
  const musicAvailable = isSunoAvailable();
  res.json({
    generationAvailable: imageAvailable || videoAvailable || musicAvailable,
    imageAvailable,
    videoAvailable,
    musicAvailable,
    chatAvailable: getApinetConfig().configured,
    generationMessage: "Недоступная генерация будет включена после подключения проверенной модели.",
    appVersion: process.env.MEDUHA_APP_VERSION ?? "1.0.0",
  });
});

export default router;