
import React, { useState } from 'react';
import { KnowledgeSnippet } from '../types';

interface Props {
  snippets: KnowledgeSnippet[];
  onAdd: (snippet: Omit<KnowledgeSnippet, 'id' | 'createdAt'>) => void;
  onDelete: (id: string) => void;
}

const KnowledgeManager: React.FC<Props> = ({ snippets, onAdd, onDelete }) => {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [isAdding, setIsAdding] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !content) return;
    onAdd({ title, content });
    setTitle('');
    setContent('');
    setIsAdding(false);
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-white sticky top-0 z-10">
        <div>
          <h2 className="font-bold text-slate-700 text-sm uppercase tracking-tight">Bộ nhớ đào tạo (KB)</h2>
          <p className="text-[10px] text-indigo-500 font-bold uppercase">{snippets.length} Quy tắc đã nạp</p>
        </div>
        <button 
          onClick={() => setIsAdding(!isAdding)}
          className={`text-[10px] font-black uppercase tracking-widest px-3 py-2 rounded-lg transition-all shadow-sm ${isAdding ? 'bg-slate-100 text-slate-500' : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-indigo-100'}`}
        >
          {isAdding ? 'Hủy' : '+ Thêm'}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50">
        {isAdding && (
          <form onSubmit={handleSubmit} className="bg-white p-4 rounded-2xl border-2 border-indigo-500 shadow-xl animate-in zoom-in-95 duration-200">
            <input 
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="Tiêu đề quy tắc..."
              className="w-full mb-3 p-3 rounded-xl border border-slate-200 text-sm font-bold focus:ring-2 focus:ring-indigo-500 outline-none"
            />
            <textarea 
              value={content}
              onChange={e => setContent(e.target.value)}
              placeholder="Nội dung quy tắc chi tiết..."
              className="w-full h-32 p-3 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500 outline-none resize-none"
            />
            <button type="submit" className="w-full py-3 bg-indigo-600 text-white rounded-xl text-xs font-black uppercase tracking-widest shadow-lg shadow-indigo-100 active:scale-95 transition-all">Lưu quy tắc</button>
          </form>
        )}

        {snippets.length === 0 && !isAdding ? (
          <div className="text-center py-20 px-6">
            <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"></path></svg>
            </div>
            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Chưa có dữ liệu</p>
          </div>
        ) : (
          snippets.sort((a,b) => b.createdAt - a.createdAt).map(snippet => (
            <div key={snippet.id} className="group relative bg-white p-4 rounded-xl border border-slate-200 hover:border-indigo-400 hover:shadow-md transition-all">
              <button 
                onClick={() => onDelete(snippet.id)}
                className="absolute -top-2 -right-2 w-6 h-6 bg-white border border-slate-100 text-slate-300 hover:text-red-500 hover:border-red-100 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all shadow-sm z-10"
              >
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M6 18L18 6M6 6l12 12"></path></svg>
              </button>
              <h3 className="font-bold text-slate-800 text-[13px] mb-2 pr-4">{snippet.title}</h3>
              <p className="text-slate-500 text-[12px] leading-relaxed line-clamp-4">{snippet.content}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default KnowledgeManager;
