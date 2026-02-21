import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export interface EmotionAnalysis {
  emotions: { name: string; score: number }[];
  sentiment: number; // -1 to 1
  summary: string;
  insights: string[];
  explanation: string;
}

export async function analyzeJournalEntry(text: string): Promise<EmotionAnalysis> {
  const model = "gemini-3-flash-preview";
  
  const response = await ai.models.generateContent({
    model,
    contents: `Analyze the following journal entry for emotional content. 
    Provide a list of detected emotions with confidence scores (0-1), 
    a sentiment score from -1 (negative) to 1 (positive), 
    a brief empathetic summary, 
    3 actionable insights for well-being based on the text,
    and an explanation of why these emotions were detected (explainable AI).
    
    Journal Entry: "${text}"`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          emotions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                score: { type: Type.NUMBER }
              },
              required: ["name", "score"]
            }
          },
          sentiment: { type: Type.NUMBER },
          summary: { type: Type.STRING },
          insights: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
          },
          explanation: { type: Type.STRING }
        },
        required: ["emotions", "sentiment", "summary", "insights", "explanation"]
      }
    }
  });

  return JSON.parse(response.text || "{}");
}

export async function getPersonalizedGuidance(logs: any[]): Promise<string> {
  const model = "gemini-3-pro-preview";
  
  const history = logs.map(l => `Date: ${l.created_at}, Mood: ${l.mood}, Intensity: ${l.intensity}, Emotions: ${JSON.stringify(l.emotions)}`).join("\n");
  
  const response = await ai.models.generateContent({
    model,
    contents: `Based on the following emotional history of a user, provide a personalized, empathetic, and encouraging guidance message (approx 100 words). 
    Focus on patterns you see and suggest a small behavioral change or reflection point.
    
    History:
    ${history}`,
  });

  return response.text || "Keep going, you're doing great reflecting on your journey.";
}

export async function analyzeAudioReflection(base64Audio: string, mimeType: string): Promise<EmotionAnalysis> {
  const model = "gemini-2.5-flash-native-audio-preview-09-2025";
  
  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        parts: [
          {
            inlineData: {
              data: base64Audio,
              mimeType: mimeType
            }
          },
          {
            text: `Analyze the emotional tone and content of this audio reflection. 
            Provide a list of detected emotions with confidence scores (0-1), 
            a sentiment score from -1 (negative) to 1 (positive), 
            a brief empathetic summary of what was said, 
            3 actionable insights for well-being based on the audio,
            and an explanation of why these emotions were detected in the voice (pitch, pace, content).
            Return the result in JSON format.`
          }
        ]
      }
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          emotions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                score: { type: Type.NUMBER }
              },
              required: ["name", "score"]
            }
          },
          sentiment: { type: Type.NUMBER },
          summary: { type: Type.STRING },
          insights: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
          },
          explanation: { type: Type.STRING }
        },
        required: ["emotions", "sentiment", "summary", "insights", "explanation"]
      }
    }
  });

  return JSON.parse(response.text || "{}");
}
