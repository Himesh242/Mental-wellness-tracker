import "dotenv/config";
import app from "./app.js";
import { isGeminiConfigured } from "./services/aiService.js";

const port = process.env.PORT || 5000;
const host = process.env.HOST || "127.0.0.1";

if (!isGeminiConfigured()) {
  console.warn("GEMINI_API_KEY is missing. FocusWell AI backend is running in fallback mock mode.");
}

app.listen(port, host, () => {
  console.log(`FocusWell AI backend running on http://${host}:${port}`);
});
