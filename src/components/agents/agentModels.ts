import * as THREE from 'three';
import { AgentProfile } from './types';
import { createAgentScreenTexture, drawAgentScreenCanvas } from './proceduralTextures';

export interface CentralCoreRig {
  group: THREE.Group;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  crystalCore: THREE.Mesh;
  spectrumInstanced: THREE.InstancedMesh;
  spectrumCount: number;
}

export interface AgentStationRig {
  agentId: AgentProfile['id'];
  group: THREE.Group;
  headGroup: THREE.Group;
  haloMesh: THREE.Mesh;
  accentMaterial: THREE.MeshStandardMaterial;
  screenCanvas: HTMLCanvasElement;
  screenTexture: THREE.CanvasTexture;
  hitProxy: THREE.Mesh;
  anchorWorldPos: THREE.Vector3;
  baseColor: THREE.Color;
}

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();

export function buildCentralQuantumCore(
  isSoftwareGl: boolean,
  shadowTexture: THREE.Texture
): CentralCoreRig {
  const group = new THREE.Group();
  group.name = 'central-quantum-core';

  // 1. Grounded contact shadow disc
  const shadowGeo = new THREE.PlaneGeometry(5.8, 5.8);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.015;
  group.add(shadowPlane);

  // 2. Stepped brushed titanium octagonal base plinth (grounded at y=0)
  const plinthMat = new THREE.MeshPhysicalMaterial({
    color: 0x161b24,
    metalness: 0.9,
    roughness: 0.24,
    anisotropy: 0.75,
  });
  const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.35, 0.34, 8), plinthMat);
  basePlinth.position.y = 0.17;
  basePlinth.castShadow = !isSoftwareGl;
  basePlinth.receiveShadow = !isSoftwareGl;
  group.add(basePlinth);

  // 3. Matte carbon-composite upper collar (roughness delta >= 0.45)
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e14,
    metalness: 0.18,
    roughness: 0.78,
  });
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.85, 0.24, 16), collarMat);
  collar.position.y = 0.46;
  collar.castShadow = !isSoftwareGl;
  collar.receiveShadow = !isSoftwareGl;
  group.add(collar);

  // 4. Emissive calibration ring embedded on plinth
  const emitRingMat = new THREE.MeshStandardMaterial({
    color: 0x00ff88,
    emissive: 0x00ff88,
    emissiveIntensity: 1.15,
    metalness: 0.2,
    roughness: 0.3,
  });
  const emitRing = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.035, 12, 48), emitRingMat);
  emitRing.rotation.x = Math.PI / 2;
  emitRing.position.y = 0.59;
  group.add(emitRing);

  // 5. Outer brushed-silver gyroscope ring
  const gyroMat1 = new THREE.MeshPhysicalMaterial({
    color: 0x94a3b8,
    metalness: 0.95,
    roughness: 0.16,
    anisotropy: 0.85,
  });
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.045, 16, 64), gyroMat1);
  outerRing.position.y = 2.05;
  outerRing.castShadow = !isSoftwareGl;
  group.add(outerRing);

  // 6. Inner cyan-alloy gyroscope ring
  const gyroMat2 = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
    metalness: 0.92,
    roughness: 0.2,
  });
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.036, 16, 56), gyroMat2);
  innerRing.position.y = 2.05;
  innerRing.rotation.x = Math.PI / 3;
  group.add(innerRing);

  // 7. Optical sapphire crystal octahedron core
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: 0x34d399,
    emissive: 0x059669,
    emissiveIntensity: 0.4,
    metalness: 0.05,
    roughness: 0.08,
    transmission: isSoftwareGl ? 0 : 0.9,
    transparent: true,
    opacity: isSoftwareGl ? 0.65 : 1.0,
    ior: 1.76,
    thickness: 1.4,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const crystalCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), crystalMat);
  crystalCore.position.y = 2.05;
  crystalCore.renderOrder = 2;
  group.add(crystalCore);

  // 8. Instanced 24-bar Order-Flow Liquidity Spectrum Ring
  const spectrumCount = 24;
  const barGeo = new THREE.BoxGeometry(0.11, 1, 0.11);
  const barMat = new THREE.MeshStandardMaterial({
    color: 0x00ff88,
    emissive: 0x00ff88,
    emissiveIntensity: 0.75,
    metalness: 0.35,
    roughness: 0.3,
  });
  const spectrumInstanced = new THREE.InstancedMesh(barGeo, barMat, spectrumCount);
  spectrumInstanced.frustumCulled = false;

  for (let i = 0; i < spectrumCount; i++) {
    const angle = (i / spectrumCount) * Math.PI * 2;
    const radius = 1.88;
    _pos.set(Math.cos(angle) * radius, 0.72, Math.sin(angle) * radius);
    _euler.set(0, -angle, 0);
    _quat.setFromEuler(_euler);
    _scale.set(1, 0.35, 1);
    _mat4.compose(_pos, _quat, _scale);
    spectrumInstanced.setMatrixAt(i, _mat4);
  }
  spectrumInstanced.instanceMatrix.needsUpdate = true;
  spectrumInstanced.computeBoundingSphere();
  group.add(spectrumInstanced);

  return {
    group,
    outerRing,
    innerRing,
    crystalCore,
    spectrumInstanced,
    spectrumCount,
  };
}

export function buildAgentWorkstation(
  agent: AgentProfile,
  index: number,
  total: number,
  isSoftwareGl: boolean,
  maxAnisotropy: number,
  shadowTexture: THREE.Texture,
  language: 'vi' | 'en'
): AgentStationRig {
  const group = new THREE.Group();
  group.name = `agent-station-${agent.id}`;

  const angle = (index / total) * Math.PI * 2 - Math.PI / 2;
  const orbitRadius = 6.1;
  const wx = Math.cos(angle) * orbitRadius;
  const wz = Math.sin(angle) * orbitRadius;
  group.position.set(wx, 0, wz);
  // Orient station toward central quantum core
  group.lookAt(0, 0, 0);

  const baseColor = new THREE.Color(agent.accentColor);

  // 1. Contact shadow beneath station
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 2.7),
    new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.016;
  group.add(shadowPlane);

  // 2. Grounded magnetic dock pad (matte composite)
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x10141c,
    metalness: 0.2,
    roughness: 0.78,
  });
  const dockPad = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.08, 0.16, 24), padMat);
  dockPad.position.y = 0.08;
  dockPad.castShadow = !isSoftwareGl;
  dockPad.receiveShadow = !isSoftwareGl;
  group.add(dockPad);

  // 3. Brushed titanium pedestal column
  const columnMat = new THREE.MeshPhysicalMaterial({
    color: 0x262e3d,
    metalness: 0.88,
    roughness: 0.24,
    anisotropy: 0.65,
  });
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.42, 0.92, 16), columnMat);
  pedestal.position.y = 0.62;
  pedestal.castShadow = !isSoftwareGl;
  group.add(pedestal);

  // 4. Dock emissive status ring
  const accentMaterial = new THREE.MeshStandardMaterial({
    color: baseColor,
    emissive: baseColor,
    emissiveIntensity: 1.05,
    metalness: 0.25,
    roughness: 0.28,
  });
  const dockRing = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.028, 10, 40), accentMaterial);
  dockRing.rotation.x = Math.PI / 2;
  dockRing.position.y = 0.17;
  group.add(dockRing);

  // 5. Hovering Articulated AI Unit Head Group
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.68;
  group.add(headGroup);

  // Beveled extruded chassis body
  const chassisShape = new THREE.Shape();
  chassisShape.moveTo(-0.56, -0.34);
  chassisShape.lineTo(0.56, -0.34);
  chassisShape.lineTo(0.68, 0.0);
  chassisShape.lineTo(0.46, 0.36);
  chassisShape.lineTo(-0.46, 0.36);
  chassisShape.lineTo(-0.68, 0.0);
  chassisShape.closePath();

  const chassisGeo = new THREE.ExtrudeGeometry(chassisShape, {
    depth: 0.48,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  chassisGeo.center();
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x1a202c,
    metalness: 0.42,
    roughness: 0.56,
  });
  const chassis = new THREE.Mesh(chassisGeo, chassisMat);
  chassis.castShadow = !isSoftwareGl;
  headGroup.add(chassis);

  // 6. Twin polished alloy stabilizer fins
  const finGeo = new THREE.BoxGeometry(0.08, 0.52, 0.34);
  const finMat = new THREE.MeshPhysicalMaterial({
    color: 0x64748b,
    metalness: 0.92,
    roughness: 0.18,
  });
  const leftFin = new THREE.Mesh(finGeo, finMat);
  leftFin.position.set(-0.74, 0.04, -0.04);
  leftFin.rotation.z = 0.22;
  headGroup.add(leftFin);

  const rightFin = new THREE.Mesh(finGeo, finMat);
  rightFin.position.set(0.74, 0.04, -0.04);
  rightFin.rotation.z = -0.22;
  headGroup.add(rightFin);

  // 7. Neural Halo Ring hovering above agent unit
  const haloMesh = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.025, 10, 36), accentMaterial);
  haloMesh.rotation.x = Math.PI / 2;
  haloMesh.position.y = 0.58;
  headGroup.add(haloMesh);

  // 8. Holographic Visor Telemetry Display (CanvasTexture)
  const { canvas: screenCanvas, texture: screenTexture } = createAgentScreenTexture(
    agent,
    maxAnisotropy,
    language
  );
  const screenMat = new THREE.MeshBasicMaterial({
    map: screenTexture,
    side: THREE.DoubleSide,
  });
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.58, 0.98), screenMat);
  screenMesh.position.set(0, 1.18, 0.46);
  screenMesh.rotation.x = -0.14;
  headGroup.add(screenMesh);

  // 9. Simplified Invisible Raycast Proxy (Layer 1)
  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.15, 3.2, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.position.y = 1.6;
  hitProxy.layers.set(1);
  hitProxy.userData.agentId = agent.id;
  group.add(hitProxy);

  return {
    agentId: agent.id,
    group,
    headGroup,
    haloMesh,
    accentMaterial,
    screenCanvas,
    screenTexture,
    hitProxy,
    anchorWorldPos: new THREE.Vector3(wx, 1.75, wz),
    baseColor,
  };
}

export function refreshAgentRigVisuals(
  rig: AgentStationRig,
  agent: AgentProfile,
  language: 'vi' | 'en'
) {
  drawAgentScreenCanvas(rig.screenCanvas, agent, language);
  rig.screenTexture.needsUpdate = true;

  if (agent.lastVerdict === 'VETO') {
    rig.accentMaterial.emissive.setHex(0xef4444);
    rig.accentMaterial.color.setHex(0xef4444);
    rig.accentMaterial.emissiveIntensity = 1.4;
  } else if (agent.lastVerdict === 'WARN') {
    rig.accentMaterial.emissive.setHex(0xf59e0b);
    rig.accentMaterial.color.setHex(0xf59e0b);
    rig.accentMaterial.emissiveIntensity = 1.25;
  } else {
    rig.accentMaterial.emissive.copy(rig.baseColor);
    rig.accentMaterial.color.copy(rig.baseColor);
    rig.accentMaterial.emissiveIntensity = agent.status === 'EXECUTING' ? 1.6 : 1.1;
  }
}
