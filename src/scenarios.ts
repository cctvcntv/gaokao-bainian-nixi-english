// 英语情景对话场景（AI 助学 - 英语对话、听说训练 - AI 陪练共用）
export const SCENARIOS = [
  {
    id: 'campus', title: '校园生活', level: 'B1', tag: '最常用', desc: '和交换生聊社团、课程、午餐与放学后的安排。',
    opening: "Hi! I'm Alex, an exchange student here. I'm still trying to find my way around the school. What do you usually do after class?",
    hints: ["I usually go to the library after class.", "I'm a bit nervous about the English test.", "What clubs are you in?"],
  },
  {
    id: 'cafe', title: '点餐购物', level: 'A2–B1', tag: '生活场景', desc: '在咖啡店点单、问尺寸、聊菜单。',
    opening: 'Good afternoon! Welcome to Sunny Café. What can I get for you today?',
    hints: ['Could I have a medium iced latte, please?', 'What would you recommend?', 'Can I pay by phone?'],
  },
  {
    id: 'travel', title: '旅行问路', level: 'B1', tag: '问路', desc: '在伦敦街头向当地人问路、聊景点。',
    opening: "Hello! You look a little lost. Are you trying to find the National Museum? I can help you.",
    hints: ['Yes, could you tell me how to get there?', 'Is it within walking distance?', 'Where is the nearest bus stop?'],
  },
  {
    id: 'future', title: '面试与规划', level: 'B1–B2', tag: '写作素材', desc: '参加暑期项目面试，聊兴趣、优势与未来计划。',
    opening: "Nice to meet you. I'm Ms. Lin, and I'll be interviewing you for the summer programme. Could you start by telling me a little about yourself?",
    hints: ['I am a senior high student who enjoys...', 'My biggest strength is...', 'In five years, I hope to...'],
  },
  {
    id: 'free', title: '自由聊天', level: 'B1', tag: '随便聊聊', desc: '聊音乐、电影、书、心情或任何你想说的话题。',
    opening: "Hey! Good to see you. How has your week been so far?",
    hints: ['My week has been busy but productive.', 'I have been reading a book about...', 'What do you like to do to relax?'],
  },
];
export type Scenario = typeof SCENARIOS[number];
