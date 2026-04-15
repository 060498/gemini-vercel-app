import { GoogleGenAI } from "@google/genai";

export default async function handler(req: any, res: any) {
  // Chỉ cho phép phương thức POST
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { contents, systemInstruction } = req.body;
    
    // Lấy Key từ Environment Variables của Vercel
    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (!apiKey || apiKey === 'undefined') {
      return res.status(500).json({ error: "Hệ thống chưa cấu hình GEMINI_API_KEY trên Vercel." });
    }

    const ai = new GoogleGenAI({ apiKey });
    
    // Sử dụng model chuẩn
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview", 
      contents,
      config: {
        systemInstruction: systemInstruction,
        temperature: 0.4,
        topP: 0.8,
      }
    });

    return res.status(200).json({ text: response.text });
  } catch (err: any) {
    console.error("Vercel Function Error:", err);
    return res.status(500).json({ 
      error: err.message || "Lỗi xử lý tại Server Vercel",
      details: err.stack
    });
  }
}
