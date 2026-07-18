import OpenAI from 'openai'
import { GoogleGenAI } from '@google/genai'

type ClassificationResult = 'IN_SCOPE' | 'OUT_OF_SCOPE'

const SYSTEM_PROMPT = `Bạn là bộ phân loại tin nhắn cho chatbot của tiệm nail.
Nhiệm vụ: xác định xem tin nhắn của khách có nằm trong phạm vi xử lý của bot không.

Phạm vi bot CÓ THỂ xử lý (IN_SCOPE):
- Đặt lịch làm nail (dịch vụ, ngày, giờ, thợ)
- Hỏi về giờ mở cửa / địa chỉ tiệm
- Hỏi về danh sách dịch vụ và giá
- Cung cấp tên và số điện thoại khi được hỏi
- Trả lời yes/no cho các câu hỏi của bot
- Chào hỏi thông thường

Nằm NGOÀI phạm vi (OUT_OF_SCOPE):
- Khiếu nại, phàn nàn về chất lượng dịch vụ
- Yêu cầu hoàn tiền
- Hỏi về kỹ thuật nail chuyên sâu
- Câu hỏi không liên quan đến tiệm nail
- Yêu cầu thay đổi/hủy lịch đã đặt (cần người thật xử lý)
- Bất kỳ câu hỏi phức tạp nào cần tư vấn cá nhân

Trả lời CHỈ bằng một trong hai từ: IN_SCOPE hoặc OUT_OF_SCOPE
Không giải thích gì thêm.`

let openaiClient: OpenAI | null = null
let geminiClient: GoogleGenAI | null = null

function getOpenAIClient(): OpenAI {
  if (!openaiClient) {
    if (!process.env.AI_API_KEY) {
      throw new Error('[AI Classifier] AI_API_KEY is not configured')
    }
    openaiClient = new OpenAI({ apiKey: process.env.AI_API_KEY })
  }
  return openaiClient
}

function getGeminiClient(): GoogleGenAI {
  if (!geminiClient) {
    if (!process.env.AI_API_KEY) {
      throw new Error('[AI Classifier] AI_API_KEY is not configured')
    }
    // Dùng SDK mới @google/genai
    geminiClient = new GoogleGenAI({ apiKey: process.env.AI_API_KEY })
  }
  return geminiClient
}

/**
 * Phân loại tin nhắn của khách hàng thành IN_SCOPE hoặc OUT_OF_SCOPE.
 * Hỗ trợ cả OpenAI (gpt-4o-mini) và Google Gemini (gemini-1.5-flash).
 */
export async function classifyMessage(
  message: string
): Promise<ClassificationResult> {
  const provider = process.env.AI_PROVIDER || 'gemini'

  try {
    if (provider === 'openai') {
      const client = getOpenAIClient()
      const response = await client.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: message },
        ],
        max_tokens: 10,
        temperature: 0,
      })

      const result = response.choices[0]?.message?.content?.trim().toUpperCase()
      if (result === 'IN_SCOPE' || result === 'OUT_OF_SCOPE') {
        return result
      }
      console.warn('[AI Classifier - OpenAI] Unexpected response:', result)
    } else {
      // Mặc định dùng Gemini
      const ai = getGeminiClient()
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: [
          {
            role: 'user',
            parts: [{ text: `${SYSTEM_PROMPT}\n\nTin nhắn của khách hàng:\n"${message}"` }]
          }
        ],
        config: {
          maxOutputTokens: 10,
          temperature: 0,
        }
      })

      const result = response.text?.trim().toUpperCase()
      if (result?.includes('IN_SCOPE')) {
        return 'IN_SCOPE'
      }
      if (result?.includes('OUT_OF_SCOPE')) {
        return 'OUT_OF_SCOPE'
      }
      console.warn('[AI Classifier - Gemini] Unexpected response:', result)
    }

    return 'OUT_OF_SCOPE'
  } catch (err) {
    console.error(`[AI Classifier] Error calling ${provider}:`, err)
    // Fail-safe: Chuyển cho người xử lý khi gặp lỗi
    return 'OUT_OF_SCOPE'
  }
}
