
export interface KnowledgeSnippet {
  id: string;
  title: string;
  content: string;
  createdAt: number;
}

export interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
  imageUrls?: string[];
  timestamp: number;
  sessionId: string;
}

export interface ChatSession {
  id: string;
  title: string;
  lastModified: number;
  botName: string;
}

export interface BotConfig {
  name: string;
  topic: string;
  tone: 'professional' | 'friendly' | 'concise' | 'humorous';
  systemPrompt: string;
}
