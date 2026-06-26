import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import productsRouter from "./products";
import categoriesRouter from "./categories";
import reviewsRouter from "./reviews";
import settingsRouter from "./settings";
import homepageRouter from "./homepage";
import uploadRouter from "./upload";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/auth", authRouter);
router.use("/products", productsRouter);
router.use("/categories", categoriesRouter);
router.use("/reviews", reviewsRouter);
router.use("/settings", settingsRouter);
router.use("/homepage", homepageRouter);
router.use("/upload", uploadRouter);

export default router;
