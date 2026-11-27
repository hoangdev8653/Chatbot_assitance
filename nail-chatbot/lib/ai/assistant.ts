import OpenAI from 'openai'
import { GoogleGenAI } from '@google/genai'
import type { Salon, Message, CollectedData } from '@/types/database'

export interface AIResponse {
  reply: string
  booking_data: CollectedData
  transfer_to_staff: boolean
}

let openaiClient: OpenAI | null = null
let geminiClient: GoogleGenAI | null = null

function getOpenAIClient(): OpenAI {
  if (!openaiClient) {
    if (!process.env.AI_API_KEY) {
      throw new Error('[AI Assistant] AI_API_KEY is not configured')
    }
    openaiClient = new OpenAI({ apiKey: process.env.AI_API_KEY })
  }
  return openaiClient
}

function getGeminiClient(): GoogleGenAI {
  if (!geminiClient) {
    if (!process.env.AI_API_KEY) {
      throw new Error('[AI Assistant] AI_API_KEY is not configured')
    }
    geminiClient = new GoogleGenAI({ apiKey: process.env.AI_API_KEY })
  }
  return geminiClient
}

/**
 * Generates an AI response based on salon info, knowledge base, and message history.
 * Supports structured output as JSON.
 */
export async function generateAIResponse(params: {
  salon: Salon
  history: Message[]
  incomingMessage: string
  collectedData: CollectedData
}): Promise<AIResponse> {
  const { salon, history, incomingMessage, collectedData } = params
  const provider = process.env.AI_PROVIDER || 'gemini'

  // 1. Format services
  const servicesText = salon.services && salon.services.length > 0
    ? salon.services.map(s => `- ${s.name}: ${s.price.toLocaleString('vi-VN')}đ`).join('\n')
    : 'Chưa có dịch vụ nào.'

  // 2. Format current collected data
  const collectedDataText = JSON.stringify(collectedData)

  // Get current date time context for relative date calculations
  const now = new Date()
  const weekdays = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']
  const todayStr = `${weekdays[now.getDay()]}, ngày ${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`

  // 3. Build system prompt
  const systemPrompt = `Bạn là lễ tân ảo thông minh của tiệm nail "${salon.name}".
Nhiệm vụ của bạn là tư vấn thông tin về tiệm nail và hỗ trợ đặt lịch hẹn một cách chu đáo, lịch sự.

[BỐI CẢNH THỜI GIAN THỰC TẾ]:
- Hôm nay là: ${todayStr} (hãy dựa vào mốc thời gian này để quy đổi chính xác các ngày tương đối khách yêu cầu như "hôm nay", "ngày mai", "thứ bảy tuần này", "tuần sau"... thành định dạng YYYY-MM-DD tương ứng).

Dưới đây là thông tin chính thức của tiệm:
- Tên tiệm: ${salon.name}
- Giờ mở cửa: ${salon.working_hours_start} - ${salon.working_hours_end} (Múi giờ: ${salon.timezone})
- Danh sách dịch vụ và giá cả:
${servicesText}
- Danh sách thợ: ${salon.staff && salon.staff.length > 0 ? salon.staff.join(', ') : 'Tự động sắp xếp'}

[TÀI LIỆU CHI TIẾT & HƯỚNG DẪN RIÊNG CỦA TIỆM]:
${salon.knowledge_base || 'Chưa có tài liệu chi tiết.'}

[HƯỚNG DẪN XỬ LÝ ĐẶT LỊCH]:
- Dữ liệu đặt lịch hiện tại đã thu thập được: ${collectedDataText}
- Hãy trò chuyện tự nhiên với khách để thu thập các thông tin đặt lịch sau:
  1. Dịch vụ khách muốn làm.
  2. Ngày hẹn (Ví dụ: ngày mai, thứ 7 tuần này...).
  3. Giờ hẹn (nằm trong khung giờ mở cửa).
  4. Số điện thoại liên hệ (rất quan trọng).
- Nếu khách hỏi thông tin không có trong tài liệu của tiệm, hãy trả lời lịch sự rằng bạn chưa biết rõ và nhân viên tiệm sẽ phản hồi sớm.
- Sau khi khách hàng đã cung cấp đủ thông tin (Đặc biệt là Số điện thoại và thời gian), hãy tóm tắt lịch hẹn và báo rằng: "Dạ tiệm đã ghi nhận thông tin đặt lịch của chị/anh. Nhân viên tiệm sẽ check lịch trống thực tế và liên hệ xác nhận lại ngay cho chị/anh nhé!"
- Khi khách hàng đã cung cấp số điện thoại hoặc khi bạn cần chuyển tiếp cuộc trò chuyện cho nhân viên xử lý, hãy đặt giá trị "transfer_to_staff" là true trong phản hồi JSON của bạn.

[ĐỊNH DẠNG PHẢN HỒI BẮT BUỘC]:
Bạn phải luôn phản hồi dưới dạng JSON có cấu trúc sau:
{
  "reply": "Câu trả lời của bạn gửi cho khách bằng tiếng Việt (thân thiện, dùng từ phù hợp như chị/anh/tiệm)",
  "booking_data": {
    "service": "Tên dịch vụ khách chọn (hoặc null)",
    "date": "Ngày khách hẹn dưới dạng YYYY-MM-DD (hoặc null)",
    "time": "Giờ khách hẹn dưới dạng HH:MM (hoặc null)",
    "staff": "Tên thợ khách chọn (hoặc null)",
    "phone": "Số điện thoại khách cung cấp (hoặc null)",
    "name": "Tên khách hàng cung cấp (hoặc null)"
  },
  "transfer_to_staff": true/false (đặt là true nếu khách đã cung cấp số điện thoại, muốn đặt lịch, hoặc hỏi câu ngoài tầm hiểu biết cần nhân viên trả lời)
}
`

  // 4. Format chat history for the AI
  const formattedHistory = history.map(msg => ({
    role: msg.sender === 'customer' ? 'user' as const : 'assistant' as const,
    content: msg.content
  }))

  // Add the incoming message to history context
  formattedHistory.push({ role: 'user', content: incomingMessage })

  // Keep only the last 12 messages to stay within token limits and focus context
  const messagesContext = formattedHistory.slice(-12)

  let rawOutput = ''

  try {
    if (provider === 'openai') {
      const client = getOpenAIClient()
      const response = await client.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          ...messagesContext
        ],
        response_format: { type: 'json_object' },
        temperature: 0.3,
      })
      rawOutput = response.choices[0]?.message?.content || ''
    } else {
      // Use Gemini with structured JSON output configuration
      const ai = getGeminiClient()
      
      // Combine prompt and messages history into text blocks for generateContent
      let chatHistoryText = 'Lịch sử cuộc hội thoại:\n'
      messagesContext.forEach(m => {
        chatHistoryText += `${m.role === 'user' ? 'Khách' : 'Lễ tân'}: ${m.content}\n`
      })

      const prompt = `${systemPrompt}\n\n${chatHistoryText}\nYêu cầu: Hãy phản hồi tin nhắn cuối cùng dưới dạng JSON.`

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: {
          responseMimeType: 'application/json',
          temperature: 0.3,
        }
      })
      rawOutput = response.text || ''
    }

    // 5. Robust JSON Parsing
    const cleanJson = extractJsonString(rawOutput)
    return validateAIResponse(JSON.parse(cleanJson))
  } catch (err) {
    // Do not log model output because it may contain customer personal data.
    console.error('[AI Assistant] Error generating response:', err)
    return {
      reply: 'Dạ tiệm đã ghi nhận tin nhắn của chị/anh. Nhân viên tiệm sẽ rep ngay nhé ạ! 🙏',
      booking_data: {},
      transfer_to_staff: true
    }
  }
}

/**
 * Helper to extract a JSON substring from a string.
 * Solves issues where models output markdown blocks like ```json ... ```
 */
function extractJsonString(str: string): string {
  const jsonStart = str.indexOf('{')
  const jsonEnd = str.lastIndexOf('}')
  if (jsonStart !== -1 && jsonEnd !== -1) {
    return str.substring(jsonStart, jsonEnd + 1)
  }
  return str
}

function validateAIResponse(value: unknown): AIResponse {
  const fallbackReply = 'Dạ tiệm đã nhận được thông tin. Nhân viên sẽ phản hồi sớm nhé!'
  if (!value || typeof value !== 'object') {
    return { reply: fallbackReply, booking_data: {}, transfer_to_staff: true }
  }

  const candidate = value as Record<string, unknown>
  const data = candidate.booking_data && typeof candidate.booking_data === 'object'
    ? candidate.booking_data as Record<string, unknown>
    : {}
  const asText = (key: string, maxLength: number, pattern?: RegExp) => {
    const field = data[key]
    if (typeof field !== 'string') return undefined
    const clean = field.trim().slice(0, maxLength)
    return !pattern || pattern.test(clean) ? clean : undefined
  }

  const reply = typeof candidate.reply === 'string'
    ? candidate.reply.trim().slice(0, 1_000) || fallbackReply
    : fallbackReply

  return {
    reply,
    booking_data: {
      service: asText('service', 100),
      date: asText('date', 10, /^\d{4}-\d{2}-\d{2}$/),
      time: asText('time', 5, /^\d{2}:\d{2}$/),
      staff: asText('staff', 100),
      name: asText('name', 100),
      phone: asText('phone', 30, /^[+\d\s().-]+$/),
    },
    transfer_to_staff: candidate.transfer_to_staff === true,
  }
}
