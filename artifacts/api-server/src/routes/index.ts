import { Router, type IRouter } from "express";
import assetsRouter from "./assets";
import feedRouter from "./feed";
import generationsRouter from "./generations";
import creditsRouter from "./credits";
import adminRouter from "./admin";
import adminAiRouter from "./admin-ai";
import healthRouter from "./health";
import meRouter from "./me";
import projectsRouter from "./projects";
import aiRouter from "./ai";
import capabilitiesRouter from "./capabilities";
import videoTemplatesRouter from "./video-templates";

const router: IRouter = Router();

router.use(healthRouter);
router.use(capabilitiesRouter);
router.use(meRouter);
router.use(projectsRouter);
router.use(aiRouter);
router.use(assetsRouter);
router.use(generationsRouter);
router.use(feedRouter);
router.use(videoTemplatesRouter);
router.use(creditsRouter);
router.use(adminRouter);
router.use(adminAiRouter);

export default router;
