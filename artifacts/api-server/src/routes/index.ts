import { Router, type IRouter } from "express";
import healthRouter from "./health";
import openaiRouter from "./openai";
import weatherRouter from "./weather";
import emergencyRouter from "./emergency";
import searchRouter from "./search";
import geocodeRouter from "./search/geocode";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/openai", openaiRouter);
router.use("/weather", weatherRouter);
router.use("/emergency", emergencyRouter);
router.use("/search", searchRouter);
router.use("/geocode", geocodeRouter);

export default router;
