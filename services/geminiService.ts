import { BotConfig, Message, KnowledgeSnippet } from '../types';
import { GoogleGenAI } from "@google/genai";

export const generateResponse = async (
  prompt: string,
  images: string[] = [],
  knowledgeBase: KnowledgeSnippet[] = [],
  config: BotConfig,
  history: Message[] = []
): Promise<string> => {
  
  const kbRules = knowledgeBase.length > 0 
    ? knowledgeBase.map((s, index) => `QUY TẮC ${index + 1} [${s.title}]: ${s.content}`).join('\n')
    : "Không có dữ liệu đặc biệt.";

  const systemInstruction = `
    BẠN LÀ: ${config.name}, chuyên gia vận hành hệ thống cho chủ đề "${config.topic}".
    PHONG CÁCH: ${config.tone}.

    NHIỆM VỤ TỐI THƯỢNG:
    Bạn phải tuân thủ TUYỆT ĐỐI các QUY TẮC TRONG BỘ NHỚ (KNOWLEDGE BASE) dưới đây. Đây là mệnh lệnh cao nhất, quan trọng hơn mọi logic mặc định của bạn.

    DỮ LIỆU BỘ NHỚ ĐÀO TẠO (KNOWLEDGE BASE):
    ${kbRules}

    BỔ SUNG CẤU HÌNH HỆ THỐNG:
    ${config.systemPrompt}

    QUY ĐỊNH VỀ CẤU TRÚC PHẢN HỒI (BẮT BUỘC):
    1. SONG NGỮ: Phải có cả tiếng Anh và tiếng Việt. 
       - Phần 1: Nội dung tiếng Anh.
       - Phần 2: Ngăn cách bằng từ khóa duy nhất: ---TRANSLATION---
       - Phần 3: Nội dung tiếng Việt.
    2. TRÌNH BÀY HÀNG DỌC: Mọi thông tin liệt kê (Họ tên, Địa chỉ, Sản phẩm, link, số điện thoại...) PHẢI VIẾT XUỐNG DÒNG. Tuyệt đối không viết dính chùm trên một hàng.
    3. XỬ LÝ MAIL INFLUENCER: Nếu đây là mail xác nhận influencer đã chọn mẫu, KHÔNG ĐƯỢC yêu cầu chọn lại hay chọn thêm mẫu dự phòng (Tuân thủ logic quy trình hợp tác trong Bộ nhớ).
    4. KHÔNG TRẢ LỜI NGOÀI LỀ: Chỉ tập trung vào yêu cầu của người dùng dựa trên Bộ nhớ.

    LƯU Ý: Nếu người dùng gửi ảnh, hãy phân tích ảnh thật kỹ dựa trên QUY TẮC 1 trong bộ nhớ.
  `;

  try {
    const contents: any[] = history.map(msg => ({
      role: msg.role === 'user' ? 'user' : 'model',
      parts: [{ text: msg.text }]
    }));

    const currentParts: any[] = [];
    if (images && images.length > 0) {
      for (const image of images) {
        const splitData = image.split(',');
        if (splitData.length >= 2) {
          const mimeTypeMatch = splitData[0].match(/:(.*?);/);
          currentParts.push({
            inlineData: {
              data: splitData[1],
              mimeType: mimeTypeMatch ? mimeTypeMatch[1] : "image/png"
            }
          });
        }
      }
    }
    currentParts.push({ text: prompt || "Phân tích và phản hồi dựa trên Bộ nhớ." });
    contents.push({ role: 'user', parts: currentParts });

    // Gọi đến Vercel Serverless Function (Trạm trung chuyển bảo mật)
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ 
        contents,
        systemInstruction
      })
    });

    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || `Lỗi Vercel (${res.status})`);
    }

    const data = await res.json();
    return data.text;
  } catch (error: any) {
    console.error("Lỗi AI:", error);
    throw error;
  }
};
