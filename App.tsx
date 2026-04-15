
import React, { useState, useEffect, useRef } from 'react';
import { KnowledgeSnippet, Message, BotConfig, ChatSession } from './types';
import { generateResponse } from './services/geminiService';
import { 
  subscribeToKB, 
  addKBSnippet, 
  deleteKBSnippet, 
  subscribeToBotConfig, 
  saveBotConfig,
  createChatSession,
  subscribeToSessions,
  subscribeToMessages,
  saveMessage,
  deleteSession,
  cleanupOldSessions,
  subscribeToConnectionStatus
} from './services/firebase';
import KnowledgeManager from './components/KnowledgeManager';
import BotSettings from './components/BotSettings';

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'history' | 'knowledge'>(() => {
    return (localStorage.getItem('activeTab') as 'history' | 'knowledge') || 'history';
  });
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(() => {
    return localStorage.getItem('currentSessionId');
  });
  const [isOnline, setIsOnline] = useState(true);
  const [knowledgeBase, setKnowledgeBase] = useState<KnowledgeSnippet[]>([]);
  const [botConfig, setBotConfig] = useState<BotConfig>({
    name: "Cloud Brain AI",
    topic: "Chuyên gia tư vấn",
    tone: "friendly",
    systemPrompt: "Hệ thống đang sẵn sàng trên Cloud...",
  });

  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [selectedImages, setSelectedImages] = useState<string[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    localStorage.setItem('activeTab', activeTab);
  }, [activeTab]);

  useEffect(() => {
    if (currentSessionId) {
      localStorage.setItem('currentSessionId', currentSessionId);
    } else {
      localStorage.removeItem('currentSessionId');
    }
  }, [currentSessionId]);

  const [showSidebar, setShowSidebar] = useState(false);

  useEffect(() => {
    console.log("Initializing App...");
    cleanupOldSessions().catch(err => console.error("Cleanup failed:", err));
    
    const unsubKB = subscribeToKB((data) => {
      console.log(`Knowledge Base updated: ${data.length} items`);
      setKnowledgeBase(data);
    });
    
    const unsubConfig = subscribeToBotConfig((config) => { 
      if (config) {
        console.log("Bot config updated:", config.name);
        setBotConfig(config); 
      }
    });
    
    const unsubStatus = subscribeToConnectionStatus((online) => {
      console.log("Connection status:", online ? "Online" : "Offline");
      setIsOnline(online);
      if (!online) {
        console.warn("App is currently offline. Data might be stale.");
      }
    });
    
    const unsubSessions = subscribeToSessions((data) => {
      console.log(`Sessions updated: ${data.length} items`);
      setSessions(data);
      if (data.length > 0) {
        if (!currentSessionId || !data.find(s => s.id === currentSessionId)) {
          console.log("Setting default session:", data[0].id);
          setCurrentSessionId(data[0].id);
        }
      } else {
        console.log("No sessions found in Firebase.");
      }
    });
    
    return () => { 
      unsubKB(); 
      unsubConfig(); 
      unsubSessions(); 
      unsubStatus(); 
    };
  }, []);

  useEffect(() => {
    if (!currentSessionId) { setMessages([]); return; }
    const unsubMessages = subscribeToMessages(currentSessionId, (msgs) => setMessages(msgs));
    return () => unsubMessages();
  }, [currentSessionId]);

  useEffect(() => {
    if (scrollRef.current) {
      setTimeout(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }, 50);
    }
  }, [messages, isTyping]);

  const handleCopy = (text: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopyFeedback("Đã copy!");
    setTimeout(() => setCopyFeedback(null), 1500);
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData.items;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        const blob = items[i].getAsFile();
        if (blob) {
          const reader = new FileReader();
          reader.onload = (event) => {
            if (event.target?.result) {
              setSelectedImages(prev => [...prev, event.target!.result as string]);
            }
          };
          reader.readAsDataURL(blob);
        }
      }
    }
  };

  const removeImage = (index: number) => {
    setSelectedImages(prev => prev.filter((_, i) => i !== index));
  };

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = (event) => {
          if (event.target?.result) {
            setSelectedImages(prev => [...prev, event.target!.result as string]);
          }
        };
        reader.readAsDataURL(file);
      }
    }
    // Reset input so the same file can be picked again
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSendMessage = async () => {
    const trimmedInput = inputText.trim();
    if (!trimmedInput && selectedImages.length === 0) return;
    if (isTyping) return;
    
    setIsTyping(true);
    const imgs = [...selectedImages];
    const txt = trimmedInput;
    const currentMsgs = [...messages];
    
    try {
      console.log("Sending message...", { txt, imgsCount: imgs.length });
      let sId = currentSessionId;
      if (!sId) {
        console.log("Creating new session...");
        sId = await createChatSession(botConfig.name);
        setCurrentSessionId(sId);
      }
      
      console.log("Saving user message to Firebase...");
      await saveMessage({ 
        role: 'user', 
        text: txt, 
        imageUrls: imgs, 
        timestamp: Date.now(), 
        sessionId: sId! 
      });

      setInputText('');
      setSelectedImages([]);
      
      console.log("Generating AI response...");
      const response = await generateResponse(txt || "Phân tích nội dung này.", imgs, knowledgeBase, botConfig, currentMsgs);
      console.log("AI response received:", response.slice(0, 50) + "...");
      
      console.log("Saving AI message to Firebase...");
      await saveMessage({ 
        role: 'model', 
        text: response, 
        imageUrls: [], 
        timestamp: Date.now(), 
        sessionId: sId! 
      });
    } catch (error: any) {
      console.error("Gửi tin nhắn thất bại:", error);
      // Hiển thị lỗi trực tiếp trong chat thay vì alert
      await saveMessage({
        role: 'model',
        text: `---TRANSLATION--- [LỖI HỆ THỐNG]: ${error.message || "Không thể kết nối với AI. Vui lòng thử lại."}`,
        imageUrls: [],
        timestamp: Date.now(),
        sessionId: currentSessionId || 'error'
      });
    } finally {
      setIsTyping(false);
    }
  };

  const renderMessageContent = (msg: Message) => {
    if (msg.role === 'user') {
      return (
        <div className="relative group">
          <div className="flex justify-between items-start gap-4">
            <p className="whitespace-pre-wrap text-[15px] font-medium leading-relaxed flex-1">{msg.text || "[Hình ảnh]"}</p>
            <button 
              onClick={() => handleCopy(msg.text)} 
              className="shrink-0 p-1.5 bg-white/10 hover:bg-white/20 rounded-lg text-white transition-all lg:opacity-0 lg:group-hover:opacity-100"
              title="Copy"
            >
              <svg className="w-4 h-4 lg:w-5 lg:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3"></path></svg>
            </button>
          </div>
        </div>
      );
    }

    const parts = msg.text.split('---TRANSLATION---');
    if (parts.length < 2) {
      return (
        <div className="relative group">
          <div className="flex justify-between items-start gap-4">
            <p className="whitespace-pre-wrap text-[15px] font-medium leading-relaxed flex-1">{msg.text}</p>
            <button 
              onClick={() => handleCopy(msg.text)} 
              className="shrink-0 p-1.5 bg-slate-50 hover:bg-indigo-50 rounded-lg text-slate-400 hover:text-indigo-600 transition-all border border-slate-100 lg:opacity-0 lg:group-hover:opacity-100 shadow-sm"
              title="Copy"
            >
              <svg className="w-4 h-4 lg:w-5 lg:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3"></path></svg>
            </button>
          </div>
        </div>
      );
    }

    const enText = parts[0].trim();
    const viText = parts[1].trim();

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6">
        <div className="bg-slate-50 p-4 lg:p-5 rounded-2xl border border-slate-100 group relative">
          <div className="flex justify-between items-center mb-2 lg:mb-3">
            <span className="text-[9px] lg:text-[10px] font-black text-indigo-400 uppercase tracking-widest px-2 py-0.5 bg-indigo-50 rounded-md">English</span>
            <button onClick={() => handleCopy(enText)} className="text-indigo-400 hover:text-indigo-700 bg-white hover:bg-indigo-50 border border-indigo-100 rounded-lg p-1.5 lg:p-2 transition-all shadow-sm lg:opacity-0 lg:group-hover:opacity-100">
              <svg className="w-4 h-4 lg:w-5 lg:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3"></path></svg>
            </button>
          </div>
          <p className="text-[14px] lg:text-[15px] leading-relaxed text-slate-600 font-medium whitespace-pre-wrap">{enText}</p>
        </div>
        <div className="bg-emerald-50/20 p-4 lg:p-5 rounded-2xl border border-emerald-100/50 group relative">
          <div className="flex justify-between items-center mb-2 lg:mb-3">
            <span className="text-[9px] lg:text-[10px] font-black text-emerald-500 uppercase tracking-widest px-2 py-0.5 bg-emerald-50 rounded-md">Vietnamese</span>
            <button onClick={() => handleCopy(viText)} className="text-emerald-500 hover:text-emerald-700 bg-white hover:bg-emerald-50 border border-emerald-100 rounded-lg p-1.5 lg:p-2 transition-all shadow-sm lg:opacity-0 lg:group-hover:opacity-100">
              <svg className="w-4 h-4 lg:w-5 lg:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3"></path></svg>
            </button>
          </div>
          <p className="text-[14px] lg:text-[15px] leading-relaxed text-slate-800 font-semibold whitespace-pre-wrap">{viText}</p>
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-full bg-slate-100 overflow-hidden w-full relative">
      {/* Sidebar / Drawer */}
      <aside className={`
        ${showSidebar ? 'translate-x-0' : '-translate-x-full'} 
        lg:translate-x-0 fixed lg:relative z-50 lg:z-0 
        w-72 h-full bg-white border-r border-slate-200 shadow-2xl lg:shadow-sm 
        flex flex-col transition-transform duration-300 ease-in-out
      `}>
        <div className="p-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-black text-xs">B</div>
            <span className="font-black text-xs uppercase tracking-widest text-slate-400">Brain Center</span>
          </div>
          <button onClick={() => setShowSidebar(false)} className="lg:hidden p-2 text-slate-400">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12"></path></svg>
          </button>
        </div>
        <div className="px-6 pb-4">
          <button onClick={() => { setCurrentSessionId(null); setShowSidebar(false); }} className="w-full h-12 bg-indigo-600 text-white rounded-xl font-bold text-[11px] uppercase tracking-wider hover:bg-indigo-700 transition-all flex items-center justify-center gap-2 shadow-lg active:scale-95">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M12 4v16m8-8H4"></path></svg>
            New Session
          </button>
        </div>
        <div className="flex p-1 bg-slate-100 mx-6 rounded-lg text-[10px] font-bold">
          <button onClick={() => setActiveTab('history')} className={`flex-1 py-1.5 rounded-md transition-all ${activeTab === 'history' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400'}`}>History</button>
          <button onClick={() => setActiveTab('knowledge')} className={`flex-1 py-1.5 rounded-md transition-all ${activeTab === 'knowledge' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400'}`}>Memory</button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 mt-2 px-6">
          {activeTab === 'history' ? (
            <div className="space-y-1">
              {sessions.map(s => (
                <div key={s.id} onClick={() => { setCurrentSessionId(s.id); setShowSidebar(false); }} className={`p-3 rounded-xl cursor-pointer transition-all ${currentSessionId === s.id ? 'bg-indigo-50 text-indigo-700 font-bold border-l-4 border-indigo-600' : 'hover:bg-slate-50 text-slate-500'}`}>
                  <div className="text-[13px] truncate">{s.title}</div>
                </div>
              ))}
            </div>
          ) : (
            <KnowledgeManager snippets={knowledgeBase} onAdd={addKBSnippet} onDelete={deleteKBSnippet} />
          )}
        </div>
        <div className="p-4 border-t border-slate-50 text-center">
            <span className="text-[9px] font-bold text-slate-300 uppercase tracking-widest">Cloud Brain AI v1.2.3</span>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {showSidebar && (
        <div 
          className="fixed inset-0 bg-slate-900/20 backdrop-blur-sm z-40 lg:hidden" 
          onClick={() => setShowSidebar(false)}
        />
      )}

      <main className="flex-1 min-w-0 flex flex-col bg-white relative overflow-hidden w-full">
        {copyFeedback && (
          <div className="fixed top-8 left-1/2 -translate-x-1/2 bg-slate-900 text-white px-6 py-2.5 rounded-full text-xs font-black uppercase tracking-widest shadow-2xl z-[100] animate-in fade-in slide-in-from-top-4 duration-300 flex items-center gap-2">
            <svg className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"></path></svg>
            {copyFeedback}
          </div>
        )}

        <header className="h-16 border-b border-slate-100 flex items-center justify-between px-4 lg:px-8 bg-white/90 backdrop-blur-lg sticky top-0 z-10 w-full">
          <div className="flex items-center gap-3 lg:gap-4">
            <button onClick={() => setShowSidebar(true)} className="lg:hidden w-8 h-8 flex items-center justify-center text-slate-400 hover:text-indigo-600 bg-slate-50 rounded-lg">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M4 6h16M4 12h16M4 18h16"></path></svg>
            </button>
            <div className="w-8 h-8 lg:w-10 lg:h-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white font-black text-[10px] lg:text-sm shadow-indigo-200 shadow-lg">{botConfig.name.charAt(0)}</div>
            <div>
              <h1 className="font-bold text-[12px] lg:text-sm text-slate-800">{botConfig.name}</h1>
              <div className="flex items-center gap-1.5">
                <span className={`w-1.5 h-1.5 lg:w-2 lg:h-2 rounded-full ${isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`}></span>
                <span className="text-[8px] lg:text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  {isOnline ? 'Active Sync' : 'Offline'}
                </span>
                <span className="text-[7px] lg:text-[8px] bg-emerald-50 text-emerald-600 px-1 rounded border border-emerald-100">AI READY</span>
              </div>
            </div>
          </div>
          <button onClick={() => setShowSettings(true)} className="w-8 h-8 lg:w-10 lg:h-10 flex items-center justify-center text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all active:scale-90">
            <svg className="w-4 h-4 lg:w-5 lg:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"></path></svg>
          </button>
        </header>

        <div ref={scrollRef} className="flex-1 overflow-y-auto min-h-0 px-4 lg:px-40 py-6 lg:py-10 space-y-6 lg:space-y-10 w-full">
          {messages.map((msg) => (
            <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} message-appear w-full`}>
              <div className={`max-w-[92%] lg:max-w-[90%] ${msg.role === 'user' ? 'bg-indigo-600 text-white rounded-[20px] lg:rounded-[24px] rounded-tr-none shadow-xl' : 'bg-white text-slate-800 rounded-[20px] lg:rounded-[24px] rounded-tl-none border border-slate-100 shadow-sm'} px-4 lg:px-7 py-3 lg:py-5`}>
                {msg.imageUrls?.map((url, i) => <img key={i} src={url} className="rounded-xl lg:rounded-2xl mb-4 lg:mb-5 max-h-[300px] lg:max-h-[400px] w-full object-contain border border-slate-100 shadow-md" alt="input" />)}
                {renderMessageContent(msg)}
              </div>
            </div>
          ))}
          {isTyping && <div className="flex gap-2 p-4 items-center"><div className="w-2.5 h-2.5 bg-indigo-400 rounded-full animate-bounce"></div><div className="w-2.5 h-2.5 bg-indigo-400 rounded-full animate-bounce [animation-delay:-0.15s]"></div><div className="w-2.5 h-2.5 bg-indigo-400 rounded-full animate-bounce [animation-delay:-0.3s]"></div></div>}
        </div>

        {/* Input area */}
        <div className="p-2 lg:p-12 bg-white border-t border-slate-100 w-full pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <div className="max-w-4xl mx-auto flex flex-col bg-slate-100 rounded-[18px] lg:rounded-[28px] border border-slate-200 focus-within:bg-white focus-within:border-indigo-400 focus-within:shadow-2xl focus-within:shadow-indigo-100 transition-all duration-300 w-full">
            
            {/* Image Preview Strip */}
            {selectedImages.length > 0 && (
              <div className="flex flex-wrap gap-2 p-2 pb-0">
                {selectedImages.map((img, idx) => (
                  <div key={idx} className="relative group">
                    <img src={img} className="w-12 h-12 lg:w-20 lg:h-20 object-cover rounded-lg border border-slate-300 shadow-sm" alt="pasted" />
                    <button 
                      onClick={() => removeImage(idx)}
                      className="absolute -top-1.5 -right-1.5 bg-red-500 text-white rounded-full p-1 shadow-lg hover:scale-110 transition-transform z-10"
                    >
                      <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" d="M6 18L18 6M6 6l12 12"></path></svg>
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-1.5 lg:gap-4 items-end p-1.5 lg:p-2.5 w-full">
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileChange} 
                accept="image/*" 
                multiple 
                className="hidden" 
              />
              <button 
                onClick={() => fileInputRef.current?.click()}
                className="w-10 h-10 lg:w-14 lg:h-14 bg-slate-200 text-slate-600 rounded-xl lg:rounded-2xl flex items-center justify-center hover:bg-slate-300 transition-all active:scale-95 mb-0.5 shrink-0"
                title="Tải ảnh lên"
              >
                <svg className="w-5 h-5 lg:w-7 lg:h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </button>
              <textarea 
                rows={1} 
                value={inputText} 
                onChange={e => setInputText(e.target.value)} 
                onKeyDown={e => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), handleSendMessage())} 
                onPaste={handlePaste}
                placeholder="Gửi tin nhắn..." 
                className="flex-1 bg-transparent border-none focus:ring-0 py-2.5 lg:py-4 px-3 lg:px-5 text-[14px] lg:text-[16px] text-slate-900 font-bold outline-none resize-none max-h-32 leading-relaxed placeholder-slate-400 min-w-0" 
              />
              <button 
                onClick={handleSendMessage} 
                disabled={isTyping} 
                className="w-10 h-10 lg:w-14 lg:h-14 bg-indigo-600 text-white rounded-xl lg:rounded-2xl flex items-center justify-center hover:bg-indigo-700 transition-all shadow-xl shadow-indigo-100 active:scale-95 disabled:opacity-50 mb-0.5 shrink-0"
              >
                <svg className="w-5 h-5 lg:w-7 lg:h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 12h14M12 5l7 7-7 7"></path></svg>
              </button>
            </div>
          </div>
        </div>

        {showSettings && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-slate-900/50 backdrop-blur-md animate-in fade-in duration-300">
            <div className="bg-white w-full max-w-lg rounded-[40px] shadow-[0_32px_64px_-12px_rgba(0,0,0,0.14)] p-10 animate-in zoom-in-95 duration-300">
              <div className="flex justify-between items-center mb-8">
                <h3 className="font-black text-slate-800 uppercase text-xs tracking-[0.3em] italic">System Preferences</h3>
                <button onClick={() => setShowSettings(false)} className="p-3 hover:bg-slate-100 rounded-2xl transition-all"><svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M6 18L18 6M6 6l12 12"></path></svg></button>
              </div>
              <BotSettings config={botConfig} onChange={saveBotConfig} />
              <div className="mt-10">
                <button onClick={() => setShowSettings(false)} className="w-full py-5 bg-slate-800 text-white rounded-[20px] font-black text-xs uppercase tracking-[0.2em] shadow-2xl active:scale-95 transition-all">Áp dụng thay đổi</button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
