import React, { useState, useMemo } from 'react';
import { useTrading } from '../../context/TradingContext';
import { SUPPORTED_LANGUAGES, Language, LanguageInfo } from '../../i18n/languages';
import {
  Globe,
  Search,
  Check,
  X,
  Sparkles,
  Clock,
  Landmark,
  TrendingUp,
  MapPin,
  CheckCircle2,
  Layers,
} from 'lucide-react';

interface LanguageSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LanguageSelectorModal: React.FC<LanguageSelectorModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { language, setLanguage, t } = useTrading();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPreview, setSelectedPreview] = useState<Language>(language);
  const [activeViewMode, setActiveViewMode] = useState<'grid' | 'detailed'>('detailed');

  const filteredLanguages = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return SUPPORTED_LANGUAGES;
    return SUPPORTED_LANGUAGES.filter(
      item =>
        item.name.toLowerCase().includes(q) ||
        item.nativeName.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.region.toLowerCase().includes(q) ||
        item.financialCenter.toLowerCase().includes(q) ||
        item.currencyPair.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  if (!isOpen) return null;

  const handleSelectLanguage = (langCode: Language) => {
    setLanguage(langCode);
    setSelectedPreview(langCode);
    onClose();
  };

  return (
    <div
      id="language-selector-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        id="language-selector-modal-container"
        className="bg-[#0D0F12] border border-white/15 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-[0_0_50px_rgba(0,0,0,0.85)] overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={e => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 bg-gradient-to-r from-[#14171D] via-[#0E1015] to-[#14171D] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#00FF88]/20 to-[#00B4D8]/20 border border-[#00FF88]/40 flex items-center justify-center text-[#00FF88] shadow-[0_0_15px_rgba(0,255,136,0.2)]">
              <Globe className="w-5 h-5 animate-spin-slow" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-white tracking-tight flex items-center gap-2 font-mono">
                  {t.common.selectLanguage}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#00FF88]/15 text-[#00FF88] border border-[#00FF88]/30">
                  6 Quản Hạt Quốc Tế
                </span>
              </div>
              <p className="text-xs text-white/50 font-mono mt-0.5">
                Institutional Multi-Language Localization Engine • Real-time Session Sync
              </p>
            </div>
          </div>

          <button
            id="close-language-modal-btn"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/60 hover:text-white transition-all cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & View Filter Bar */}
        <div className="p-3 sm:p-4 border-b border-white/5 bg-[#101216] flex flex-col sm:flex-row items-center gap-2 sm:gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
            <input
              id="language-search-input"
              type="text"
              placeholder="Tìm kiếm theo ngôn ngữ, quốc gia, mã tiền tệ hoặc phiên giao dịch..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full bg-[#16181E] border border-white/10 rounded-xl pl-9.5 pr-4 py-2 text-xs sm:text-sm text-white placeholder:text-white/30 focus:outline-hidden focus:border-[#00FF88]/50 focus:ring-1 focus:ring-[#00FF88]/40 transition-all font-mono"
              autoFocus
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white text-xs"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* View Toggle */}
          <div className="flex items-center gap-1 bg-[#16181E] p-1 rounded-xl border border-white/10 self-end sm:self-auto shrink-0">
            <button
              onClick={() => setActiveViewMode('detailed')}
              className={`px-2.5 py-1 rounded-lg text-xs font-mono transition-all flex items-center gap-1.5 cursor-pointer ${
                activeViewMode === 'detailed'
                  ? 'bg-[#00FF88]/20 text-[#00FF88] border border-[#00FF88]/40 font-bold shadow-xs'
                  : 'text-white/50 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Chi Tiết</span>
            </button>
            <button
              onClick={() => setActiveViewMode('grid')}
              className={`px-2.5 py-1 rounded-lg text-xs font-mono transition-all flex items-center gap-1.5 cursor-pointer ${
                activeViewMode === 'grid'
                  ? 'bg-[#00FF88]/20 text-[#00FF88] border border-[#00FF88]/40 font-bold shadow-xs'
                  : 'text-white/50 hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Thẻ Nhanh</span>
            </button>
          </div>
        </div>

        {/* Language Options List */}
        <div className="p-3 sm:p-5 overflow-y-auto flex-1 max-h-[58vh] scrollbar-thin scrollbar-thumb-white/10">
          {activeViewMode === 'detailed' ? (
            <div className="space-y-2.5">
              {filteredLanguages.map(item => {
                const isCurrent = language === item.code;
                return (
                  <div
                    key={item.code}
                    id={`language-option-detailed-${item.code}`}
                    onClick={() => handleSelectLanguage(item.code)}
                    className={`group relative p-3.5 sm:p-4 rounded-xl border transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isCurrent
                        ? 'bg-gradient-to-r from-[#00FF88]/15 via-[#00FF88]/5 to-transparent border-[#00FF88]/60 shadow-[0_0_20px_rgba(0,255,136,0.15)] ring-1 ring-[#00FF88]/30'
                        : 'bg-[#13161C]/80 hover:bg-[#181B22] border-white/10 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-start sm:items-center gap-3.5">
                      {/* Flag and Code Badge */}
                      <div className="relative shrink-0">
                        <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-2xl shadow-inner group-hover:scale-105 transition-transform">
                          {item.flag}
                        </div>
                        <span className="absolute -bottom-1 -right-1 px-1.5 py-0.2 rounded-md bg-[#0E1015] border border-white/20 text-[9px] font-mono font-bold text-white/80 uppercase">
                          {item.code}
                        </span>
                      </div>

                      {/* Language Title & Meta */}
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm sm:text-base font-bold text-white font-mono group-hover:text-[#00FF88] transition-colors">
                            {item.nativeName}
                          </h3>
                          <span className="text-xs text-white/60 font-mono">
                            • {item.name}
                          </span>
                          {isCurrent && (
                            <span className="px-2 py-0.5 rounded-md text-[9px] font-mono font-extrabold bg-[#00FF88] text-[#0A0B0D] tracking-wide">
                              ĐANG DÙNG
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-3 mt-1 text-[11px] text-white/50 font-mono flex-wrap">
                          <span className="flex items-center gap-1 text-white/70">
                            <MapPin className="w-3 h-3 text-[#00FF88]/70" />
                            {item.region}
                          </span>
                          <span className="hidden md:flex items-center gap-1 text-white/60">
                            <Landmark className="w-3 h-3 text-[#00B4D8]/70" />
                            {item.financialCenter}
                          </span>
                        </div>

                        <p className="text-[11px] text-white/40 mt-1 italic line-clamp-1">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    {/* Secondary Market Meta & Action */}
                    <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4 pt-2 sm:pt-0 border-t sm:border-t-0 border-white/5">
                      <div className="text-left sm:text-right font-mono">
                        <div className="flex items-center gap-1 text-[10.5px] text-white/80">
                          <Clock className="w-3 h-3 text-amber-400/80" />
                          <span>{item.timeZone}</span>
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-[#00FF88]/80 mt-0.5">
                          <TrendingUp className="w-3 h-3" />
                          <span>{item.currencyPair}</span>
                        </div>
                      </div>

                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all ${
                          isCurrent
                            ? 'bg-[#00FF88] text-[#0A0B0D] shadow-[0_0_12px_#00FF88]'
                            : 'bg-white/5 text-white/20 group-hover:bg-white/15 group-hover:text-white'
                        }`}
                      >
                        <Check className="w-4 h-4 stroke-[3]" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Grid View */
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredLanguages.map(item => {
                const isCurrent = language === item.code;
                return (
                  <div
                    key={item.code}
                    id={`language-option-grid-${item.code}`}
                    onClick={() => handleSelectLanguage(item.code)}
                    className={`group relative p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                      isCurrent
                        ? 'bg-gradient-to-br from-[#00FF88]/20 via-[#00FF88]/5 to-transparent border-[#00FF88]/60 shadow-[0_0_20px_rgba(0,255,136,0.15)] ring-1 ring-[#00FF88]/30'
                        : 'bg-[#13161C]/80 hover:bg-[#181B22] border-white/10 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span className="text-3xl">{item.flag}</span>
                        <div>
                          <h3 className="text-sm font-bold text-white font-mono group-hover:text-[#00FF88] transition-colors">
                            {item.nativeName}
                          </h3>
                          <span className="text-xs text-white/50 font-mono">
                            {item.name} ({item.code.toUpperCase()})
                          </span>
                        </div>
                      </div>

                      {isCurrent ? (
                        <div className="w-6 h-6 rounded-full bg-[#00FF88] text-[#0A0B0D] flex items-center justify-center shadow-[0_0_8px_#00FF88]">
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </div>
                      ) : (
                        <span className="text-[10px] font-mono text-white/30 px-2 py-0.5 rounded bg-white/5">
                          {item.timeZone}
                        </span>
                      )}
                    </div>

                    <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[10.5px] font-mono text-white/60">
                      <span className="truncate max-w-[150px]">{item.financialCenter}</span>
                      <span className="text-[#00FF88]/80">{item.currencyPair.split(',')[0]}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {filteredLanguages.length === 0 && (
            <div className="text-center py-10">
              <Globe className="w-8 h-8 text-white/20 mx-auto mb-2" />
              <p className="text-sm text-white/50 font-mono">
                Không tìm thấy ngôn ngữ nào phù hợp với từ khóa &ldquo;{searchQuery}&rdquo;
              </p>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3.5 sm:p-4 border-t border-white/10 bg-[#0E1015] flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs font-mono text-white/50">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#00FF88]" />
            <span>
              Ngôn ngữ hiện tại:{' '}
              <strong className="text-white">
                {SUPPORTED_LANGUAGES.find(l => l.code === language)?.nativeName} (
                {language.toUpperCase()})
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-white/40 text-[11px] hidden sm:inline">
              Phím tắt: <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-white/70">Ctrl+K</kbd> &rarr; &ldquo;Ngôn ngữ&rdquo;
            </span>
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-white transition-all font-mono font-semibold cursor-pointer"
            >
              {t.common.close}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
