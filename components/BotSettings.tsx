
import React from 'react';
import { BotConfig } from '../types';

interface Props {
  config: BotConfig;
  onChange: (config: BotConfig) => void;
}

const BotSettings: React.FC<Props> = ({ config, onChange }) => {
  return (
    <div className="p-4 space-y-4 bg-white rounded-xl border border-slate-200">
      <h2 className="font-bold text-slate-700 border-b pb-2 italic">CẤU HÌNH HỆ THỐNG</h2>
      
      <div>
        <label className="block text-xs font-bold text-slate-500 mb-1 uppercase tracking-wider">Tên Bot</label>
        <input 
          value={config.name}
          onChange={e => onChange({...config, name: e.target.value})}
          className="w-full p-2.5 border rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
          placeholder="Ví dụ: Sale Assistant"
        />
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-500 mb-1 uppercase tracking-wider">Chủ đề chính</label>
        <input 
          value={config.topic}
          onChange={e => onChange({...config, topic: e.target.value})}
          className="w-full p-2.5 border rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
          placeholder="Ví dụ: Tư vấn mỹ phẩm"
        />
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-500 mb-1 uppercase tracking-wider">Tone giọng</label>
        <select 
          value={config.tone}
          onChange={e => onChange({...config, tone: e.target.value as any})}
          className="w-full p-2.5 border rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none cursor-pointer"
        >
          <option value="professional">Chuyên nghiệp (Lịch sự)</option>
          <option value="friendly">Thân thiện (Gần gũi)</option>
          <option value="concise">Ngắn gọn (Súc tích)</option>
          <option value="humorous">Hài hước (Vui vẻ)</option>
        </select>
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-500 mb-1 uppercase tracking-wider">Mô tả hệ thống</label>
        <textarea 
          value={config.systemPrompt}
          onChange={e => onChange({...config, systemPrompt: e.target.value})}
          className="w-full p-2.5 border rounded-lg text-sm h-24 focus:ring-2 focus:ring-indigo-500 outline-none resize-none"
          placeholder="Yêu cầu cụ thể: Luôn cảm ơn khách, chèn emoji phù hợp..."
        />
      </div>
    </div>
  );
};

export default BotSettings;
