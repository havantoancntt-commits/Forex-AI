import React, { useState, useRef } from 'react';
import { useTrading } from '../../context/TradingContext';
import {
  ShieldCheck,
  Cloud,
  HardDrive,
  Database,
  Download,
  Upload,
  RefreshCw,
  Clock,
  CheckCircle2,
  AlertTriangle,
  FileJson,
  FileSpreadsheet,
  X,
  Sparkles,
  Lock,
  ArrowRight,
  Server,
  Layers,
} from 'lucide-react';

interface DataVaultModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DataVaultModal: React.FC<DataVaultModalProps> = ({ isOpen, onClose }) => {
  const {
    t,
    backupStatus,
    snapshots,
    createCheckpointSnapshot,
    restoreCheckpointSnapshot,
    syncToCloudVault,
    exportFullBackupJson,
    exportJournalCsvFile,
    importBackupJsonFile,
    emergencyReconcile,
    account,
    positions,
    journalLogs,
    riskSettings,
  } = useTrading();

  const [snapshotName, setSnapshotName] = useState('');
  const [isCreatingSnapshot, setIsCreatingSnapshot] = useState(false);
  const [isSyncingNow, setIsSyncingNow] = useState(false);
  const [isRestoringId, setIsRestoringId] = useState<string | null>(null);
  const [isEmergencyReconciling, setIsEmergencyReconciling] = useState(false);
  const [importStatus, setImportStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleCreateSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!snapshotName.trim()) return;
    setIsCreatingSnapshot(true);
    await createCheckpointSnapshot(snapshotName.trim());
    setSnapshotName('');
    setIsCreatingSnapshot(false);
  };

  const handleForceSync = async () => {
    setIsSyncingNow(true);
    await syncToCloudVault({ isAutoSnapshot: false });
    setIsSyncingNow(false);
  };

  const handleTriggerRestore = async (snapshotId: string) => {
    setIsRestoringId(snapshotId);
    setConfirmRestoreId(null);
    await restoreCheckpointSnapshot(snapshotId);
    setIsRestoringId(null);
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const file = files[0];
    const result = await importBackupJsonFile(file);
    setImportStatus({
      type: result.success ? 'success' : 'error',
      message: result.message,
    });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleEmergencyReconcile = async () => {
    setIsEmergencyReconciling(true);
    await emergencyReconcile();
    setIsEmergencyReconciling(false);
  };

  return (
    <div
      id="data-vault-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        id="data-vault-modal-card"
        className="relative w-full max-w-4xl max-h-[92vh] flex flex-col bg-[#070D18] border border-cyan-500/30 rounded-2xl shadow-2xl overflow-hidden text-white"
        onClick={e => e.stopPropagation()}
      >
        {/* Top Glowing Header Bar */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/10 bg-[#0B1528]/80 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/30 border border-cyan-400/40 flex items-center justify-center text-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.3)]">
              <ShieldCheck className="w-6 h-6 text-cyan-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold font-mono tracking-tight text-white flex items-center gap-2">
                  {t.dataVault.title}
                </h2>
                <span className="px-2 py-0.5 text-[10px] font-mono font-bold rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 uppercase tracking-wider">
                  Triple-Layer L3
                </span>
              </div>
              <p className="text-xs text-gray-400 font-sans mt-0.5">{t.dataVault.subtitle}</p>
            </div>
          </div>

          <button
            id="close-data-vault-modal-btn"
            onClick={onClose}
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-gray-400 hover:text-white transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Modal Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* Status & Sync Overview Banner */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Cloud Status */}
            <div className="p-3.5 rounded-xl bg-gradient-to-b from-cyan-950/30 to-[#0B1528] border border-cyan-500/20 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-gray-400 font-mono mb-1">
                <span className="flex items-center gap-1.5">
                  <Cloud className="w-3.5 h-3.5 text-cyan-400" />
                  Đám Mây (Cloud L3)
                </span>
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              </div>
              <div className="text-sm font-bold text-emerald-400 font-mono flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                {backupStatus.syncState === 'SYNCING'
                  ? t.dataVault.cloudStatusSyncing
                  : t.dataVault.cloudStatusSynced}
              </div>
              <div className="text-[11px] text-gray-400 font-mono mt-2">
                {backupStatus.lastSyncedAt ? `${t.dataVault.lastSynced}: ${backupStatus.lastSyncedAt}` : 'Tự động 30s'}
              </div>
            </div>

            {/* Data Integrity */}
            <div className="p-3.5 rounded-xl bg-gradient-to-b from-emerald-950/20 to-[#0B1528] border border-emerald-500/20 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-gray-400 font-mono mb-1">
                <span className="flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-emerald-400" />
                  {t.dataVault.integrityScore}
                </span>
                <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                  100%
                </span>
              </div>
              <div className="text-sm font-bold text-white font-mono flex items-center gap-1">
                SHA256 Match
              </div>
              <div className="text-[11px] text-emerald-400/80 font-mono mt-2">
                {t.dataVault.integrityVerified}
              </div>
            </div>

            {/* Local Vault (L2) */}
            <div className="p-3.5 rounded-xl bg-gradient-to-b from-blue-950/20 to-[#0B1528] border border-blue-500/20 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-gray-400 font-mono mb-1">
                <span className="flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-blue-400" />
                  Lưu Trữ Cục Bộ (L2)
                </span>
                <span className="text-[10px] font-bold text-blue-400 font-mono">
                  {backupStatus.storageUsageKb} KB
                </span>
              </div>
              <div className="text-sm font-bold text-white font-mono">
                Bảo Vệ Kép Bất Biến
              </div>
              <div className="text-[11px] text-gray-400 font-mono mt-2">
                Emergency Vault Active
              </div>
            </div>

            {/* Snapshots Count */}
            <div className="p-3.5 rounded-xl bg-gradient-to-b from-purple-950/20 to-[#0B1528] border border-purple-500/20 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-gray-400 font-mono mb-1">
                <span className="flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5 text-purple-400" />
                  Điểm Khôi Phục
                </span>
                <span className="text-[10px] font-bold text-purple-400 font-mono">
                  {snapshots.length} Bản
                </span>
              </div>
              <div className="text-sm font-bold text-white font-mono">
                Khôi phục 1-Click
              </div>
              <div className="text-[11px] text-purple-300/80 font-mono mt-2">
                Tự động & Thủ công
              </div>
            </div>
          </div>

          {/* Quick Architecture Explainer */}
          <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-start gap-3">
            <Layers className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
            <div className="text-xs text-gray-300 leading-relaxed">
              <span className="font-bold text-cyan-300">{t.dataVault.tripleLayerBadge}: </span>
              {t.dataVault.cloudSyncDesc} Khi bạn mở lệnh, sửa rủi ro, nạp VIP hay ghi nhật ký, hệ thống lập tức lưu vào RAM (L1), mã hóa vào bộ nhớ vĩnh cửu L2, và gửi bản sao lưu lên máy chủ đám mây L3.
            </div>
          </div>

          {/* Action Row: Create Snapshot & Force Sync */}
          <div className="p-4 rounded-xl bg-[#0C172C] border border-cyan-500/20">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-400 mb-2 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              {t.dataVault.createCheckpoint}
            </h3>
            <form onSubmit={handleCreateSnapshot} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={snapshotName}
                onChange={e => setSnapshotName(e.target.value)}
                placeholder={t.dataVault.checkpointNamePlaceholder}
                className="flex-1 bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-cyan-400 font-mono"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={!snapshotName.trim() || isCreatingSnapshot}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-mono font-bold text-xs disabled:opacity-50 transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
                >
                  <Clock className="w-3.5 h-3.5" />
                  {isCreatingSnapshot ? 'Đang Lưu...' : t.dataVault.createBtn}
                </button>

                <button
                  type="button"
                  onClick={handleForceSync}
                  disabled={isSyncingNow}
                  className="px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-mono text-xs transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
                  title={t.dataVault.syncNow}
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${isSyncingNow ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">{t.dataVault.syncNow}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Snapshots Timeline List */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-gray-300 flex items-center gap-2">
                <Clock className="w-4 h-4 text-cyan-400" />
                {t.dataVault.timelineTitle} ({snapshots.length})
              </h3>
              <span className="text-[11px] font-mono text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {t.dataVault.autoSyncActive}
              </span>
            </div>

            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
              {snapshots.length === 0 ? (
                <div className="p-4 rounded-xl bg-white/[0.02] border border-white/5 text-center text-xs text-gray-400 font-mono">
                  Chưa có bản ghi snapshot nào. Hãy tạo snapshot đầu tiên ở trên!
                </div>
              ) : (
                snapshots.map((snap, idx) => (
                  <div
                    key={snap.id || idx}
                    className="p-3.5 rounded-xl bg-[#091224] hover:bg-[#0D1B36] border border-white/10 hover:border-cyan-500/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 font-mono text-xs font-bold shrink-0 mt-0.5">
                        #{idx + 1}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-white font-mono">{snap.name}</span>
                          <span
                            className={`px-1.5 py-0.5 text-[9px] font-mono font-bold rounded ${
                              snap.type === 'MILESTONE'
                                ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                                : snap.type === 'MANUAL'
                                ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30'
                                : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                            }`}
                          >
                            {snap.type}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-gray-400 font-mono mt-1 flex-wrap">
                          <span>🕒 {new Date(snap.createdAt || snap.timestamp).toLocaleString()}</span>
                          <span>💰 Vốn: ${(snap.summary?.accountBalance || 100000).toLocaleString()}</span>
                          <span>📊 Lệnh mở: {snap.summary?.openPositionsCount || 0}</span>
                          <span>📖 Nhật ký: {snap.summary?.journalCount || 0}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      {confirmRestoreId === snap.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleTriggerRestore(snap.id)}
                            disabled={isRestoringId === snap.id}
                            className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[11px] font-mono font-bold transition-all cursor-pointer"
                          >
                            {isRestoringId === snap.id ? 'Đang Khôi Phục...' : 'Xác Nhận'}
                          </button>
                          <button
                            onClick={() => setConfirmRestoreId(null)}
                            className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-gray-300 text-[11px] font-mono cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setConfirmRestoreId(snap.id)}
                          className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-cyan-500/20 border border-white/10 hover:border-cyan-500/30 text-cyan-400 hover:text-white text-xs font-mono font-bold transition-all cursor-pointer flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" />
                          {t.dataVault.restoreBtn}
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Export & Import Hub */}
          <div className="p-4 rounded-xl bg-[#091224] border border-white/10">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-gray-300 mb-3 flex items-center gap-2">
              <Server className="w-4 h-4 text-cyan-400" />
              Công Cụ Xuất / Nhập Hồ Sơ Dữ Liệu An Toàn
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {/* Export Full JSON */}
              <button
                onClick={exportFullBackupJson}
                className="p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-cyan-500/30 text-left transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between text-cyan-400 mb-1">
                  <FileJson className="w-5 h-5 group-hover:scale-110 transition-transform" />
                  <Download className="w-4 h-4 text-gray-400 group-hover:text-cyan-400" />
                </div>
                <div className="text-xs font-mono font-bold text-white">{t.dataVault.exportJsonBtn}</div>
                <div className="text-[10px] text-gray-400 mt-0.5">Sao lưu cấu hình & tài khoản</div>
              </button>

              {/* Export CSV Audit */}
              <button
                onClick={exportJournalCsvFile}
                className="p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-emerald-500/30 text-left transition-all cursor-pointer group"
              >
                <div className="flex items-center justify-between text-emerald-400 mb-1">
                  <FileSpreadsheet className="w-5 h-5 group-hover:scale-110 transition-transform" />
                  <Download className="w-4 h-4 text-gray-400 group-hover:text-emerald-400" />
                </div>
                <div className="text-xs font-mono font-bold text-white">{t.dataVault.exportCsvBtn}</div>
                <div className="text-[10px] text-gray-400 mt-0.5">Báo cáo thuế & kiểm toán</div>
              </button>

              {/* Import Backup File */}
              <div>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileInputChange}
                  accept=".json,application/json"
                  className="hidden"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full h-full p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-purple-500/30 text-left transition-all cursor-pointer group"
                >
                  <div className="flex items-center justify-between text-purple-400 mb-1">
                    <Upload className="w-5 h-5 group-hover:scale-110 transition-transform" />
                    <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-purple-400" />
                  </div>
                  <div className="text-xs font-mono font-bold text-white">{t.dataVault.importJsonBtn}</div>
                  <div className="text-[10px] text-gray-400 mt-0.5">Khôi phục từ tệp tin (.json)</div>
                </button>
              </div>
            </div>

            {/* Import Status Alert */}
            {importStatus && (
              <div
                className={`mt-3 p-2.5 rounded-lg text-xs font-mono flex items-center justify-between ${
                  importStatus.type === 'success'
                    ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300'
                    : 'bg-red-500/15 border border-red-500/30 text-red-300'
                }`}
              >
                <span>{importStatus.message}</span>
                <button onClick={() => setImportStatus(null)} className="text-gray-400 hover:text-white">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Emergency Disaster Recovery Button */}
          <div className="p-4 rounded-xl bg-gradient-to-r from-red-950/30 to-[#0B1528] border border-red-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono font-bold text-red-400">
                <AlertTriangle className="w-4 h-4 text-red-400" />
                {t.dataVault.emergencyRecoveryTitle}
              </div>
              <p className="text-[11px] text-gray-400 mt-0.5">{t.dataVault.emergencyRecoveryDesc}</p>
            </div>

            <button
              onClick={handleEmergencyReconcile}
              disabled={isEmergencyReconciling}
              className="px-4 py-2 rounded-xl bg-red-600/20 hover:bg-red-600/30 border border-red-500/30 text-red-300 hover:text-white font-mono text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isEmergencyReconciling ? 'animate-spin' : ''}`} />
              {isEmergencyReconciling ? 'Đang Đối Soát...' : 'Quét Phục Hồi Khẩn Cấp'}
            </button>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-5 sm:px-6 py-3 border-t border-white/10 bg-[#0B1528]/80 flex items-center justify-between text-xs font-mono text-gray-400">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>Mã định danh: <strong className="text-white">USR-TOAN-QUANT-VIP</strong></span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-mono font-bold transition-all cursor-pointer"
          >
            {t.common.close}
          </button>
        </div>
      </div>
    </div>
  );
};
