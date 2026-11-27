import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { multiAgentSyndicate } from '../server/domain/ai/multiAgentEngine';
import { riskEngine } from '../server/domain/risk/riskEngine';
import { tradingDb } from '../server/infrastructure/database/tradingDb';

describe('Multi-Agent Autonomous A-Z Strategy Syndicate', () => {
  beforeEach(() => {
    tradingDb.resetToDefaults();
    riskEngine.deactivateKillSwitch('GLOBAL', 'ALL');
    multiAgentSyndicate.updateConfig({
      mode: 'SEMI_AUTO',
      minConsensusScore: 65,
      riskPerTradePercent: 0.5,
      useGeminiSynthesis: false,
    });
  });

  afterEach(() => {
    riskEngine.deactivateKillSwitch('GLOBAL', 'ALL');
    tradingDb.resetToDefaults();
  });

  it('initializes all 6 specialized agents and config bounds', () => {
    const state = multiAgentSyndicate.getState();
    expect(state.agents).toHaveLength(6);
    expect(state.agents.map(a => a.id)).toEqual([
      'MACRO_SENTINEL',
      'SMC_ARCHITECT',
      'QUANT_SYNTHESIZER',
      'RED_TEAM_CRITIC',
      'RISK_GUARDIAN',
      'EXECUTION_COMMANDER',
    ]);

    const clamped = multiAgentSyndicate.updateConfig({
      minConsensusScore: 120,
      riskPerTradePercent: 10,
      mode: 'OBSERVE',
    });
    expect(clamped.minConsensusScore).toBe(98);
    expect(clamped.riskPerTradePercent).toBe(3.0);
    expect(clamped.mode).toBe('OBSERVE');
  });

  it('executes a full 6-stage A-Z strategy pipeline and produces real backtest validation', async () => {
    const report = await multiAgentSyndicate.runCycle({
      symbol: 'XAUUSD',
      language: 'vi',
      executeIfApproved: false,
      accountMode: 'paper',
      userDirective: 'Prioritize London/NY overlap institutional sweep setups',
    });

    expect(report.cycleId).toBeTruthy();
    expect(report.symbol).toBe('XAUUSD');
    expect(report.stageOutputs).toHaveLength(6);
    expect(report.stageOutputs.map(s => s.stage)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(report.consensusScore).toBeGreaterThanOrEqual(0);
    expect(report.consensusScore).toBeLessThanOrEqual(100);
    expect(report.backtestValidation).toBeDefined();
    expect(typeof report.backtestValidation.winRate).toBe('number');
    expect(typeof report.backtestValidation.profitFactor).toBe('number');
    expect(report.aiSynthesisStatus).toBe('QUANT_ENGINE');
    expect(report.executed).toBe(false);

    const state = multiAgentSyndicate.getState();
    expect(state.activeCycle?.cycleId).toBe(report.cycleId);
    expect(state.messages.length).toBeGreaterThanOrEqual(6);
  });

  it('vetoes execution when global emergency kill switch is active', async () => {
    riskEngine.activateKillSwitch('GLOBAL', 'ALL', 'Test Emergency Halt');

    const report = await multiAgentSyndicate.runCycle({
      symbol: 'EURUSD',
      language: 'en',
      executeIfApproved: true,
      accountMode: 'paper',
    });

    expect(report.approved).toBe(false);
    expect(report.executed).toBe(false);
    expect(report.action).toBe('NO_TRADE');
    const riskStage = report.stageOutputs.find(s => s.agentId === 'RISK_GUARDIAN');
    expect(riskStage?.verdict).toBe('VETO');
  });

  it('approves and executes an approved cycle idempotently in paper mode, and blocks vetoed cycles', async () => {
    tradingDb.updateRiskSettings({
      hardStopLossRequired: true,
      enforceRiskRewardMinimum: 1.2,
      maxRiskPerTradePercent: 3.0,
      blockHighImpactNewsMinutes: 0,
      weekendTradingAllowed: true,
    });

    const report = await multiAgentSyndicate.runCycle({
      symbol: 'XAUUSD',
      language: 'en',
      executeIfApproved: false,
      accountMode: 'paper',
    });

    const approval = await multiAgentSyndicate.approveAndExecuteCycle({
      cycleId: report.cycleId,
      accountMode: 'paper',
    });

    if (report.approved) {
      expect(approval.success).toBe(true);
      expect(approval.cycle?.executed).toBe(true);
      expect(approval.cycle?.executionOrderId).toBeTruthy();

      const secondApproval = await multiAgentSyndicate.approveAndExecuteCycle({
        cycleId: report.cycleId,
        accountMode: 'paper',
      });
      expect(secondApproval.success).toBe(true);
      expect((secondApproval as any).alreadyExecuted).toBe(true);
    } else {
      expect(approval.success).toBe(false);
    }
  });
});
