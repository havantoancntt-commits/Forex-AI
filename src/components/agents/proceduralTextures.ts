import * as THREE from 'three';
import { AgentProfile } from './types';

export function createCommandFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;

  // Deep brushed obsidian architectural base
  const grad = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.52);
  grad.addColorStop(0, '#121822');
  grad.addColorStop(0.55, '#0b0e14');
  grad.addColorStop(1, '#07090d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural rectilinear grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
  ctx.lineWidth = 1;
  const step = size / 16;
  for (let i = 0; i <= 16; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Concentric calibration rings
  const radii = [120, 220, 340, 440];
  radii.forEach((r, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = idx === 2 ? 'rgba(0, 255, 136, 0.16)' : 'rgba(56, 189, 248, 0.12)';
    ctx.lineWidth = idx === 2 ? 2 : 1.2;
    ctx.stroke();
  });

  // Degree tick marks around outer ring
  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const r1 = 440;
    const r2 = isMajor ? 458 : 448;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * r1, cy + Math.sin(rad) * r1);
    ctx.lineTo(cx + Math.cos(rad) * r2, cy + Math.sin(rad) * r2);
    ctx.strokeStyle = isMajor ? 'rgba(0, 255, 136, 0.32)' : 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = isMajor ? 2 : 1;
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function drawAgentScreenCanvas(
  canvas: HTMLCanvasElement,
  agent: AgentProfile,
  language: 'vi' | 'en'
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;

  // Crisp dark OLED visor background
  ctx.fillStyle = '#080c12';
  ctx.fillRect(0, 0, w, h);

  // Top accent bar
  ctx.fillStyle = agent.accentColor;
  ctx.fillRect(0, 0, w, 10);

  // Subtle border
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Header Code + Verdict
  ctx.fillStyle = agent.accentColor;
  ctx.font = 'bold 26px "JetBrains Mono", monospace';
  ctx.fillText(`AGENT ${agent.code}`, 24, 50);

  const verdictColor =
    agent.lastVerdict === 'PASS'
      ? '#00FF88'
      : agent.lastVerdict === 'VETO'
      ? '#EF4444'
      : agent.lastVerdict === 'WARN'
      ? '#F59E0B'
      : '#94A3B8';

  ctx.fillStyle = verdictColor;
  ctx.font = 'bold 24px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(agent.lastVerdict, w - 24, 50);
  ctx.textAlign = 'left';

  // Name
  const name = language === 'vi' ? agent.nameVi : agent.nameEn;
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(name.slice(0, 28), 24, 92);

  // Confidence progress bar
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(24, 114, w - 48, 16);
  ctx.fillStyle = agent.accentColor;
  const fillW = Math.max(8, ((w - 48) * Math.min(100, Math.max(0, agent.confidence))) / 100);
  ctx.fillRect(24, 114, fillW, 16);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 20px "JetBrains Mono", monospace';
  ctx.fillText(`CONFIDENCE: ${agent.confidence}%`, 24, 160);

  // Key metrics (2 rows)
  const metricEntries = Object.entries(agent.metrics || {}).slice(0, 3);
  let y = 202;
  for (const [k, v] of metricEntries) {
    ctx.fillStyle = '#64748B';
    ctx.font = '500 18px "JetBrains Mono", monospace';
    ctx.fillText(k.toUpperCase(), 24, y);
    ctx.fillStyle = '#E2E8F0';
    ctx.textAlign = 'right';
    ctx.fillText(String(v).slice(0, 18), w - 24, y);
    ctx.textAlign = 'left';
    y += 32;
  }
}

export function createAgentScreenTexture(
  agent: AgentProfile,
  maxAnisotropy: number,
  language: 'vi' | 'en'
): { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  drawAgentScreenCanvas(canvas, agent, language);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return { canvas, texture };
}
