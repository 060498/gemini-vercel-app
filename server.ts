import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config({ override: true });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json({ limit: '50mb' }));

  // API routes FIRST
  app.post("/api/chat", async (req, res) => {
    try {
      const { contents, systemInstruction } = req.body;
      const apiKey = process.env.GEMINI_API_KEY?.trim();

      console.log(`[Server] Nhận yêu cầu chat. Số tin nhắn trong lịch sử: ${contents?.length}`);

      if (!apiKey || apiKey === 'undefined') {
        console.error("[Server] Lỗi: GEMINI_API_KEY chưa cấu hình.");
        return res.status(500).json({ error: "GEMINI_API_KEY chưa được cấu hình trên Server." });
      }

      const ai = new GoogleGenAI({ apiKey });
      
      console.log("[Server] Đang gọi Gemini API...");
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents,
        config: {
          systemInstruction: systemInstruction,
          temperature: 0.4,
          topP: 0.8,
        }
      });

      console.log("[Server] Gemini phản hồi thành công.");
      res.json({ text: response.text });
    } catch (err: any) {
      console.error("[Server] Lỗi xử lý:", err);
      res.status(500).json({ error: `[SERVER_ERROR]: ${err.message || "Internal Server Error"}` });
    }
  });

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
