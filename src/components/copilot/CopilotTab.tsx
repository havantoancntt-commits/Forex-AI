import React, { useState, useRef, useEffect } from 'react';
import { useTrading } from '../../context/TradingContext';
import { Bot, Send, User, Sparkles, Shield, ArrowRight, CornerDownLeft } from 'lucide-react';

export const CopilotTab: React.FC = () => {
  const { quotes, positions, account, riskSettings, selectedSymbol, language, t } = useTrading();
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string; time: string }>>([
    {
      role: 'assistant',
      text: language === 'vi'
        ? `Xin chào Nhà giao dịch. Tôi là AI Copilot Định lượng Tổ chức của bạn. Tôi phân tích cấu trúc đa khung thời gian, thanh khoản dòng lệnh và kỳ vọng tối ưu rủi ro. Tôi có thể hỗ trợ danh mục của bạn thế nào hôm nay?`
        : `Hello Trader. I am your Institutional Quantitative AI Copilot. I analyze multi-timeframe structures, order flow liquidity, and risk-adjusted expectancy. How can I assist your portfolio today?`,
      time: 'Just now',
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const quickPrompts = language === 'vi' ? [
    'Phân tích hợp lưu đa khung thời gian EUR/USD',
    'Kiểm tra tương quan danh mục & rủi ro USD',
    'Vàng (XAU/USD) đang ở cấu trúc thị trường nào?',
    'Đánh giá các lệnh đang mở theo quy tắc quản trị rủi ro',
  ] : [
    'Analyze EUR/USD multi-timeframe confluence',
    'Audit current portfolio correlation & USD risk',
    'What market regime is Gold (XAU/USD) currently in?',
    'Evaluate my open positions against risk rules',
  ];

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSendMessage = async (customPrompt?: string) => {
    const textToSend = customPrompt || inputText;
    if (!textToSend.trim() || isLoading) return;

    const userMsg = {
      role: 'user' as const,
      text: textToSend,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages(prev => [...prev, userMsg]);
    if (!customPrompt) setInputText('');
    setIsLoading(true);

    try {
      const res = await fetch('/api/ai/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: textToSend,
          language,
          marketContext: {
            selectedSymbol,
            quotes: quotes.slice(0, 6),
            openPositions: positions,
            accountBalance: account.balance,
            accountEquity: account.equity,
            riskSettings,
          },
        }),
      });

      const data = await res.json();
      const assistantMsg = {
        role: 'assistant' as const,
        text: data.reply || (language === 'vi' ? 'Phân tích hoàn tất với triển vọng rủi ro trung lập.' : 'Analysis completed with neutral risk outlook.'),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages(prev => [...prev, assistantMsg]);
    } catch (err) {
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          text: language === 'vi'
            ? 'Lỗi kết nối AI Copilot. Vui lòng đảm bảo kết nối API và thử lại trong giây lát.'
            : 'AI Copilot connectivity error. Please ensure API connectivity or retry momentarily.',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-3 pb-24 md:pb-6 max-w-7xl mx-auto px-3 sm:px-6 pt-3 flex flex-col h-[calc(100vh-130px)] md:h-[calc(100vh-165px)] text-[#E4E3E0]">
      {/* Header */}
      <div className="bg-[#0E1013] border border-white/10 rounded-xl p-3.5 flex items-center justify-between shrink-0 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-[#00FF88]/10 text-[#00FF88] border border-[#00FF88]/30 shadow-[0_0_8px_rgba(0,255,136,0.2)]">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xs sm:text-sm font-bold font-mono text-white uppercase tracking-wider">{t.copilot.title}</h1>
            <p className="text-[10px] text-[#00FF88] font-mono flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#00FF88] shadow-[0_0_6px_#00FF88] animate-pulse"></span>
              {t.copilot.subtitle}
            </p>
          </div>
        </div>

        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#16171A] text-[#00FF88] border border-[#00FF88]/20 font-bold hidden sm:inline-block">
          Risk Guard Active
        </span>
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 bg-[#0E1013] border border-white/10 rounded-xl p-4 overflow-y-auto space-y-3 shadow-inner custom-scrollbar">
        {messages.map((msg, i) => {
          const isAi = msg.role === 'assistant';
          return (
            <div
              key={i}
              className={`flex gap-2.5 max-w-[92%] sm:max-w-[80%] ${
                isAi ? 'mr-auto' : 'ml-auto flex-row-reverse'
              }`}
            >
              <div
                className={`w-7 h-7 rounded-lg shrink-0 flex items-center justify-center text-xs font-mono font-bold ${
                  isAi ? 'bg-[#00FF88] text-[#0A0B0D] shadow-[0_0_8px_rgba(0,255,136,0.3)]' : 'bg-white/10 text-white'
                }`}
              >
                {isAi ? <Bot className="w-4 h-4" /> : <User className="w-4 h-4" />}
              </div>
              <div
                className={`p-3.5 rounded-xl text-xs leading-relaxed space-y-1 ${
                  isAi
                    ? 'bg-[#16171A] border border-white/10 text-white/90 shadow-sm'
                    : 'bg-[#00FF88] text-[#0A0B0D] font-medium shadow-[0_0_12px_rgba(0,255,136,0.25)]'
                }`}
              >
                <div className="whitespace-pre-wrap font-mono">{msg.text}</div>
                <div
                  className={`text-[9px] font-mono ${
                    isAi ? 'text-white/40' : 'text-[#0A0B0D]/70 text-right'
                  }`}
                >
                  {msg.time}
                </div>
              </div>
            </div>
          );
        })}

        {isLoading && (
          <div className="flex gap-2.5 mr-auto max-w-[80%]">
            <div className="w-7 h-7 rounded-lg shrink-0 bg-[#00FF88] text-[#0A0B0D] flex items-center justify-center">
              <Bot className="w-4 h-4 animate-spin" />
            </div>
            <div className="p-3.5 rounded-xl bg-[#16171A] border border-white/10 text-xs text-white/50 font-mono flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#00FF88] animate-pulse"></span>
              <span>{language === 'vi' ? 'Đang phân tích cấu trúc thanh khoản đa khung thời gian...' : 'Evaluating multi-timeframe liquidity structures...'}</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Quick Prompts */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 shrink-0 scrollbar-none">
        {quickPrompts.map((p, i) => (
          <button
            key={i}
            onClick={() => handleSendMessage(p)}
            className="px-2.5 py-1.5 rounded-lg bg-[#16171A] hover:bg-white/10 border border-white/5 text-white/70 text-[10px] sm:text-[11px] font-mono whitespace-nowrap transition-colors flex items-center gap-1.5 hover:text-white"
          >
            <Sparkles className="w-3 h-3 text-[#00FF88]" />
            {p}
          </button>
        ))}
      </div>

      {/* Input row */}
      <div className="flex gap-2 shrink-0">
        <input
          type="text"
          value={inputText}
          onChange={e => setInputText(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSendMessage()}
          placeholder={t.copilot.placeholder}
          className="flex-1 bg-[#0E1013] border border-white/15 rounded-lg px-3.5 py-2.5 text-xs text-white placeholder:text-white/30 font-mono focus:border-[#00FF88] outline-none shadow-sm"
        />
        <button
          onClick={() => handleSendMessage()}
          disabled={isLoading || !inputText.trim()}
          className="px-4 sm:px-5 py-2.5 rounded-lg bg-[#00FF88] hover:bg-[#00FF88]/90 disabled:opacity-40 text-[#0A0B0D] font-mono font-black text-xs uppercase flex items-center justify-center gap-1.5 shadow-[0_0_12px_rgba(0,255,136,0.35)] transition-all active:scale-95"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
