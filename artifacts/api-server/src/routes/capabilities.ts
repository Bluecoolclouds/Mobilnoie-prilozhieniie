import { Router, type IRouter } from "express";
import { getApinetConfig } from "../lib/apinet";

const router: IRouter = Router();

router.get("/capabilities", (_req, res) => {
  res.json({
    generationAvailable: process.env.MEDUHA_GENERATION_ENABLED === "true",
    chatAvailable: getApinetConfig().configured,
    generationMessage: "Генерации фото, видео и музыки будут доступны после подключения провайдера.",
    appVersion: process.env.MEDUHA_APP_VERSION ?? "1.0.0",
  });
});

export default router;