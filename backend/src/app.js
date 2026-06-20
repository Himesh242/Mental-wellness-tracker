import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import apiRouter from "./routes/api.js";
import { isGeminiConfigured } from "./services/aiService.js";

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
    exposedHeaders: ["X-FocusWell-AI-Mode"]
  })
);
if (process.env.NODE_ENV !== "test") {
  app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
}
app.use(express.json({ limit: process.env.JSON_BODY_LIMIT || "256kb" }));
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: Number(process.env.RATE_LIMIT_MAX || 250),
    standardHeaders: "draft-7",
    legacyHeaders: false
  })
);

app.use((req, res, next) => {
  if (!isGeminiConfigured()) {
    res.setHeader("X-FocusWell-AI-Mode", "fallback-mock");
  }
  next();
});

app.use("/api", apiRouter);

app.use((req, res) => {
  res.status(404).json({ error: "Route not found." });
});

app.use((error, req, res, next) => {
  const status = error.status || 500;
  res.status(status).json({
    error: status === 500 ? "Something went wrong on the server." : error.message
  });
});

export default app;
