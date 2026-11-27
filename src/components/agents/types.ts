export type AgentId =
  | 'MACRO_SENTINEL'
  | 'SMC_ARCHITECT'
  | 'QUANT_SYNTHESIZER'
  | 'RED_TEAM_CRITIC'
  | 'RISK_GUARDIAN'
  | 'EXECUTION_COMMANDER';

export type AgentStatus =
  | 'IDLE'
  | 'SCANNING'
  | 'ANALYZING'
  | 'DEBATING'
  | 'APPROVED'
  | 'VETOED'
  | 'EXECUTING';

export interface AgentProfile {
  id: AgentId;
  code: string;
  nameVi: string;
  nameEn: string;
  roleVi: string;
  roleEn: string;
  specialty: string;
  accentColor: string;
  status: AgentStatus;
  confidence: number;
  currentTask: string;
  lastVerdict: 'PASS' | 'WARN' | 'VETO' | 'PENDING';
  lastOutput: string;
  metrics: Record<string, string | number>;
}

export interface AgentHandoffMessage {
  id: string;
  timestamp: number;
  fromAgent: AgentId;
  toAgent: AgentId | 'ALL';
  stage: number;
  verdict: 'PASS' | 'WARN' | 'VETO' | 'INFO';
  title: string;
  summary: string;
}

export interface StageReport {
  stage: number;
  agentId: AgentId;
  verdict: 'PASS' | 'WARN' | 'VETO';
  score: number;
  headline: string;
  detail: string;
  metrics: Record<string, string | number>;
}

export interface StrategyCycleReport {
  cycleId: string;
  timestamp: number;
  symbol: string;
  timeframe: string;
  strategyName: string;
  action: 'BUY' | 'SELL' | 'NO_TRADE';
  consensusScore: number;
  approved: boolean;
  executed: boolean;
  executionOrderId?: string;
  executionPrice?: number;
  rejectionReason?: string;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  takeProfit2: number;
  lots: number;
  riskRewardRatio: number;
  backtestValidation: {
    winRate: number;
    profitFactor: number;
    sharpeRatio: number;
    maxDrawdownPercent: number;
  };
  aiSynthesisStatus: 'GEMINI_LIVE' | 'QUANT_ENGINE';
  aiSynthesisError?: string;
  executiveBrief: string;
  userDirective?: string;
  stageOutputs: StageReport[];
}

export interface SyndicateConfig {
  mode: 'OBSERVE' | 'SEMI_AUTO' | 'FULL_AUTO';
  minConsensusScore: number;
  riskPerTradePercent: number;
  targetSymbols: string[];
  useGeminiSynthesis: boolean;
}

export interface SyndicateState {
  agents: AgentProfile[];
  config: SyndicateConfig;
  messages: AgentHandoffMessage[];
  cycles: StrategyCycleReport[];
  activeCycle: StrategyCycleReport | null;
  isCycleRunning: boolean;
  geminiAvailable: boolean;
  timestamp: number;
}

export type CameraPreset = 'command' | 'blueprint' | 'core' | 'agent';
