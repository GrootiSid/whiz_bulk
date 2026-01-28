
import { GoogleGenAI, Type } from "@google/genai";
import { Contact } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export async function parseFileContent(content: string, fileName: string): Promise<Contact[]> {
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: `Extract a list of contacts (names and phone numbers) from the following file content: "${fileName}". 
    The content is:
    ${content}
    
    Ensure phone numbers are in international format without spaces or symbols (e.g., 1234567890). 
    If names are missing, use "Customer" as a placeholder. 
    Look for City and Area information if available in the text.
    Also extract any additional fields that might be useful for templating.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            phone: { type: Type.STRING },
            customFields: {
              type: Type.OBJECT,
              properties: {
                city: { type: Type.STRING },
                area: { type: Type.STRING },
                company: { type: Type.STRING },
                orderId: { type: Type.STRING }
              }
            }
          },
          required: ["name", "phone"]
        }
      }
    }
  });

  const rawData = JSON.parse(response.text || "[]");
  return rawData.map((item: any, index: number) => ({
    id: `contact-${Date.now()}-${index}`,
    name: item.name || "Customer",
    phone: item.phone.replace(/[^0-9]/g, ""),
    customFields: item.customFields || {},
    status: 'pending'
  }));
}
