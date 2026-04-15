
import { initializeApp } from "firebase/app";
import { 
  getFirestore, 
  collection, 
  addDoc, 
  deleteDoc, 
  doc, 
  onSnapshot, 
  setDoc, 
  query, 
  orderBy,
  where,
  Timestamp,
  writeBatch,
  getDocs
} from "firebase/firestore";
import { KnowledgeSnippet, BotConfig, ChatSession, Message } from "../types";

const firebaseConfig = {
  apiKey: "AIzaSyCRuaU_0IkoyxVD1aCLEvt1k1YladyszCY",
  authDomain: "smart-reply-assistant-de19b.firebaseapp.com",
  projectId: "smart-reply-assistant-de19b",
  storageBucket: "smart-reply-assistant-de19b.firebasestorage.app",
  messagingSenderId: "964541784081",
  appId: "1:964541784081:web:73a3d28ec11d59f5c451b0",
  measurementId: "G-Y7N7J9548E"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

// Collections
const KB_COLLECTION = "knowledge";
const SESSIONS_COLLECTION = "sessions";
const MESSAGES_COLLECTION = "messages";

// Connection Status
export const subscribeToConnectionStatus = (callback: (online: boolean) => void) => {
  // Firestore handles connectivity internally, but we can use browser events
  const handleOnline = () => callback(true);
  const handleOffline = () => callback(false);
  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  
  // Initial check
  callback(navigator.onLine);
  
  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
  };
};

// --- KNOWLEDGE BASE ---
export const subscribeToKB = (callback: (data: KnowledgeSnippet[]) => void) => {
  const q = query(collection(db, KB_COLLECTION));
  return onSnapshot(q, (snapshot) => {
    const snippets = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
      createdAt: doc.data().createdAt instanceof Timestamp ? doc.data().createdAt.toMillis() : (doc.data().createdAt || Date.now())
    })) as KnowledgeSnippet[];
    callback(snippets.sort((a, b) => b.createdAt - a.createdAt));
  }, (error) => {
    console.error("Error subscribing to KB:", error);
  });
};

export const addKBSnippet = async (snippet: Omit<KnowledgeSnippet, "id" | "createdAt">) => {
  await addDoc(collection(db, KB_COLLECTION), {
    ...snippet,
    createdAt: Timestamp.now(),
    category: "rule"
  });
};

export const deleteKBSnippet = async (id: string) => {
  await deleteDoc(doc(db, KB_COLLECTION, id));
};

// --- CHAT SESSIONS ---

export const createChatSession = async (botName: string): Promise<string> => {
  const docRef = await addDoc(collection(db, SESSIONS_COLLECTION), {
    title: "Cuộc trò chuyện mới",
    lastModified: Date.now(),
    botName,
    createdAt: Timestamp.now()
  });
  return docRef.id;
};

// Lấy danh sách session
export const subscribeToSessions = (callback: (data: ChatSession[]) => void) => {
  const q = query(collection(db, SESSIONS_COLLECTION), orderBy("lastModified", "desc"));
  return onSnapshot(q, (snapshot) => {
    const sessions = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    })) as ChatSession[];
    callback(sessions);
  }, (error) => {
    console.error("Error subscribing to Sessions:", error);
  });
};

// Hàm dọn dẹp riêng biệt (gọi khi cần, không để trong listener)
export const cleanupOldSessions = async () => {
  try {
    const thirtyDaysAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
    const q = query(
      collection(db, SESSIONS_COLLECTION), 
      where("lastModified", "<", thirtyDaysAgo)
    );
    const snapshot = await getDocs(q);
    if (!snapshot.empty) {
      const batch = writeBatch(db);
      snapshot.docs.forEach(d => batch.delete(d.ref));
      await batch.commit();
      console.log(`Cleaned up ${snapshot.size} old sessions`);
    }
  } catch (error) {
    console.error("Cleanup error:", error);
  }
};

export const saveMessage = async (msg: Omit<Message, 'id'>) => {
  try {
    const docRef = await addDoc(collection(db, MESSAGES_COLLECTION), {
      ...msg,
      timestamp: Timestamp.now()
    });
    
    // Cập nhật session
    let newTitle = msg.text.slice(0, 35);
    if (!newTitle && msg.imageUrls && msg.imageUrls.length > 0) {
      newTitle = "[Hình ảnh màn hình]";
    } else if (msg.text.length > 35) {
      newTitle += "...";
    }

    await setDoc(doc(db, SESSIONS_COLLECTION, msg.sessionId), {
      lastModified: Date.now(),
      title: newTitle || "Cuộc trò chuyện mới"
    }, { merge: true });

    return docRef.id;
  } catch (error) {
    console.error("Firebase saveMessage error:", error);
    throw error;
  }
};

// Sửa logic này để không cần Index
export const subscribeToMessages = (sessionId: string, callback: (msgs: Message[]) => void) => {
  // Chỉ lọc theo sessionId, KHÔNG dùng orderBy ở đây để tránh yêu cầu Index
  const q = query(
    collection(db, MESSAGES_COLLECTION), 
    where("sessionId", "==", sessionId)
  );
  
  return onSnapshot(q, (snapshot) => {
    const msgs = snapshot.docs.map(doc => {
      const data = doc.data();
      return {
        id: doc.id,
        ...data,
        timestamp: data.timestamp instanceof Timestamp ? data.timestamp.toMillis() : (data.timestamp || Date.now())
      };
    }) as Message[];
    
    // Sắp xếp thủ công bằng Code để luôn chạy ổn định
    callback(msgs.sort((a, b) => a.timestamp - b.timestamp));
  }, (error) => {
    console.error("Firestore subscription error:", error);
  });
};

export const deleteSession = async (id: string) => {
  await deleteDoc(doc(db, SESSIONS_COLLECTION, id));
};

// --- SETTINGS ---
export const subscribeToBotConfig = (callback: (config: BotConfig) => void) => {
  return onSnapshot(doc(db, "settings", "bot_config"), (snapshot) => {
    if (snapshot.exists()) {
      callback(snapshot.data() as BotConfig);
    }
  }, (error) => {
    console.error("Error subscribing to BotConfig:", error);
  });
};

export const saveBotConfig = async (config: BotConfig) => {
  await setDoc(doc(db, "settings", "bot_config"), config);
};
