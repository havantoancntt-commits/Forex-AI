import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { AgentId, AgentProfile, CameraPreset } from './types';
import {
  createCommandFloorTexture,
  createContactShadowTexture,
} from './proceduralTextures';
import {
  AgentStationRig,
  CentralCoreRig,
  buildAgentWorkstation,
  buildCentralQuantumCore,
  refreshAgentRigVisuals,
} from './agentModels';

// Module-scope reusable math helpers (Zero GC in render loop)
const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();

interface ConduitPacket {
  curve: THREE.CatmullRomCurve3;
  mesh: THREE.Mesh;
  progress: number;
  speed: number;
}

export interface AgentSceneCallbacks {
  onSelectAgent: (agentId: AgentId | null) => void;
  onHoverAgent: (agentId: AgentId | null) => void;
  onContextLost: (lost: boolean) => void;
}

export class AgentWorkspaceSceneController {
  private container: HTMLElement;
  private callbacks: AgentSceneCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private pmremEnv: THREE.WebGLRenderTarget;

  private coreRig: CentralCoreRig;
  private stationRigs: Map<AgentId, AgentStationRig> = new Map();
  private hitProxies: THREE.Object3D[] = [];
  private packets: ConduitPacket[] = [];

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private lastHoverRaycastMs = 0;

  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  // Smooth exponential camera transition targets
  private cameraAnimating = false;
  private camTargetPos = new THREE.Vector3(0, 8.6, 13.8);
  private camTargetLook = new THREE.Vector3(0, 1.4, 0);

  // Live reactive simulation state
  private liveVolatility = 0.45;
  private cycleActiveBoost = false;
  private selectedAgentId: AgentId | null = null;
  private hoveredAgentId: AgentId | null = null;

  private boundResize: () => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundClick: (e: MouseEvent) => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;

  constructor(
    container: HTMLElement,
    initialAgents: AgentProfile[],
    language: 'vi' | 'en',
    callbacks: AgentSceneCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;

    // 1. Detect software WebGL cleanly from GPU renderer string
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // 2. Initialize Renderer
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // 3. Scene & Horizon-matched Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07090d);
    this.scene.fog = new THREE.FogExp2(0x07090d, 0.022);

    // 4. Studio Environment Map (RoomEnvironment + PMREMGenerator)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmremEnv = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.pmremEnv.texture;
    pmrem.dispose();

    // 5. Camera & OrbitControls
    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 140);
    this.camera.position.copy(this.camTargetPos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.camTargetLook);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 26;
    this.controls.update();

    // User interaction immediately cancels scripted camera animation
    this.controls.addEventListener('start', () => {
      this.cameraAnimating = false;
    });

    // 6. Balanced 3-Point Lighting Rig + Studio Softboxes
    this.setupLighting();

    // 7. Ground Command Floor (anisotropic procedural calibration texture)
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const floorTexture = createCommandFloorTexture(maxAniso);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTexture,
      roughness: 0.72,
      metalness: 0.25,
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(24, 64), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = !this.isSoftwareGl;
    this.scene.add(floor);

    // Outer recessed ring border
    const perimeterRing = new THREE.Mesh(
      new THREE.RingGeometry(10.8, 11.05, 64),
      new THREE.MeshBasicMaterial({ color: 0x1e293b, side: THREE.DoubleSide })
    );
    perimeterRing.rotation.x = -Math.PI / 2;
    perimeterRing.position.y = 0.012;
    this.scene.add(perimeterRing);

    // 8. Build Central Quantum Strategy Core & 6 Agent Stations
    const shadowTexture = createContactShadowTexture();
    this.coreRig = buildCentralQuantumCore(this.isSoftwareGl, shadowTexture);
    this.scene.add(this.coreRig.group);

    initialAgents.forEach((agent, idx) => {
      const rig = buildAgentWorkstation(
        agent,
        idx,
        initialAgents.length,
        this.isSoftwareGl,
        maxAniso,
        shadowTexture,
        language
      );
      this.scene.add(rig.group);
      this.stationRigs.set(agent.id, rig);
      this.hitProxies.push(rig.hitProxy);
    });

    // 9. Build Curved A-Z Pipeline Energy Conduits & Packets
    this.buildPipelineConduits(initialAgents);

    // 10. Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 11. Configure raycaster strictly on layer 1
    this.raycaster.layers.set(1);

    // 12. Bind DOM & Context Events
    this.boundResize = this.handleResize.bind(this);
    this.boundPointerMove = this.handlePointerMove.bind(this);
    this.boundClick = this.handleClick.bind(this);
    this.boundContextLost = (e: Event) => {
      e.preventDefault();
      this.callbacks.onContextLost(true);
    };
    this.boundContextRestored = () => {
      this.callbacks.onContextLost(false);
    };

    window.addEventListener('resize', this.boundResize);
    this.renderer.domElement.addEventListener('pointermove', this.boundPointerMove);
    this.renderer.domElement.addEventListener('click', this.boundClick);
    this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.boundContextRestored);

    // Start render loop
    this.tick();
  }

  private setupLighting() {
    // Cool sky/ground ambient hemisphere fill
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.72);
    hemi.position.set(0, 20, 0);
    this.scene.add(hemi);

    // Warm key directional light with tight shadow frustum
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.85);
    keyLight.position.set(9, 14, 10);
    keyLight.castShadow = !this.isSoftwareGl;
    if (keyLight.castShadow) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 36;
      keyLight.shadow.camera.left = -12;
      keyLight.shadow.camera.right = 12;
      keyLight.shadow.camera.top = 12;
      keyLight.shadow.camera.bottom = -12;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    // Cool rim backlight for dramatic metallic silhouette separation
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.15);
    rimLight.position.set(-10, 8, -11);
    this.scene.add(rimLight);

    // Subtle central emerald glow
    const coreLight = new THREE.PointLight(0x00ff88, 2.2, 14, 1.8);
    coreLight.position.set(0, 2.4, 0);
    this.scene.add(coreLight);

    // Studio softbox overhead panels on GPU devices
    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xe0f2fe, 2.4, 10, 3);
      softbox.position.set(0, 10.5, 2);
      softbox.lookAt(0, 0, 0);
      this.scene.add(softbox);
    }
  }

  private buildPipelineConduits(agents: AgentProfile[]) {
    const packetGeo = new THREE.SphereGeometry(0.085, 10, 10);

    // Sequential pipeline loop (01 -> 02 -> 03 -> 04 -> 05 -> 06 -> Core)
    for (let i = 0; i < agents.length; i++) {
      const fromRig = this.stationRigs.get(agents[i].id);
      const nextAgent = agents[(i + 1) % agents.length];
      const toRig = this.stationRigs.get(nextAgent.id);
      if (!fromRig || !toRig) continue;

      const p1 = fromRig.anchorWorldPos.clone();
      const p3 = toRig.anchorWorldPos.clone();
      const mid = p1.clone().add(p3).multiplyScalar(0.5);
      mid.y += 0.9;

      const ringCurve = new THREE.CatmullRomCurve3([p1, mid, p3]);
      const ringGeo = new THREE.TubeGeometry(ringCurve, 28, 0.018, 6, false);
      const ringMat = new THREE.MeshBasicMaterial({
        color: fromRig.baseColor,
        transparent: true,
        opacity: 0.38,
      });
      this.scene.add(new THREE.Mesh(ringGeo, ringMat));

      const packetMat = new THREE.MeshBasicMaterial({ color: fromRig.baseColor });
      const packetMesh = new THREE.Mesh(packetGeo, packetMat);
      this.scene.add(packetMesh);

      this.packets.push({
        curve: ringCurve,
        mesh: packetMesh,
        progress: (i * 0.16) % 1,
        speed: 0.24,
      });

      // Radial spoke from each agent to Central Quantum Core
      const corePoint = new THREE.Vector3(0, 2.05, 0);
      const spokeMid = p1.clone().lerp(corePoint, 0.5);
      spokeMid.y += 0.65;
      const spokeCurve = new THREE.CatmullRomCurve3([p1, spokeMid, corePoint]);
      const spokeGeo = new THREE.TubeGeometry(spokeCurve, 20, 0.014, 6, false);
      const spokeMat = new THREE.MeshBasicMaterial({
        color: 0x00ff88,
        transparent: true,
        opacity: 0.22,
      });
      this.scene.add(new THREE.Mesh(spokeGeo, spokeMat));

      const spokePacket = new THREE.Mesh(
        packetGeo,
        new THREE.MeshBasicMaterial({ color: 0x00ff88 })
      );
      this.scene.add(spokePacket);
      this.packets.push({
        curve: spokeCurve,
        mesh: spokePacket,
        progress: (i * 0.23 + 0.4) % 1,
        speed: 0.3,
      });
    }
  }

  public syncAgents(agents: AgentProfile[], language: 'vi' | 'en', isRunning: boolean) {
    this.cycleActiveBoost = isRunning;
    for (const agent of agents) {
      const rig = this.stationRigs.get(agent.id);
      if (rig) {
        refreshAgentRigVisuals(rig, agent, language);
      }
    }
  }

  public setMarketVolatility(volatilityNormalized: number) {
    this.liveVolatility = THREE.MathUtils.clamp(volatilityNormalized, 0.2, 1.4);
  }

  public focusCamera(preset: CameraPreset, agentId?: AgentId | null) {
    this.selectedAgentId = agentId ?? null;

    if (preset === 'agent' && agentId) {
      const rig = this.stationRigs.get(agentId);
      if (rig) {
        // Position camera slightly outside and above the station looking toward it and core
        const stationPos = rig.group.position;
        const outward = stationPos.clone().normalize();
        this.camTargetPos.copy(stationPos).addScaledVector(outward, 4.4);
        this.camTargetPos.y = 3.6;
        this.camTargetLook.set(stationPos.x * 0.72, 1.85, stationPos.z * 0.72);
        this.cameraAnimating = true;
        return;
      }
    }

    if (preset === 'blueprint') {
      this.camTargetPos.set(0, 17.5, 5.2);
      this.camTargetLook.set(0, 0.5, 0);
    } else if (preset === 'core') {
      this.camTargetPos.set(3.2, 3.8, 5.2);
      this.camTargetLook.set(0, 1.9, 0);
    } else {
      this.camTargetPos.set(0, 8.6, 13.8);
      this.camTargetLook.set(0, 1.4, 0);
    }
    this.cameraAnimating = true;
  }

  private handleResize() {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 320);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private updatePointerNdc(clientX: number, clientY: number) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerMove(e: PointerEvent) {
    const now = performance.now();
    if (now - this.lastHoverRaycastMs < 50) return;
    this.lastHoverRaycastMs = now;

    this.updatePointerNdc(e.clientX, e.clientY);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitProxies, false);

    const nextHover = hits.length > 0 ? (hits[0].object.userData.agentId as AgentId) : null;
    if (nextHover !== this.hoveredAgentId) {
      this.hoveredAgentId = nextHover;
      this.renderer.domElement.style.cursor = nextHover ? 'pointer' : 'grab';
      this.callbacks.onHoverAgent(nextHover);
    }
  }

  private handleClick(e: MouseEvent) {
    this.updatePointerNdc(e.clientX, e.clientY);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitProxies, false);

    if (hits.length > 0) {
      const id = hits[0].object.userData.agentId as AgentId;
      this.focusCamera('agent', id);
      this.callbacks.onSelectAgent(id);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const delta = Math.min(this.clock.getDelta(), 0.1);
    const elapsed = this.clock.getElapsedTime();

    // 1. Animate Central Quantum Core
    this.coreRig.outerRing.rotation.y += delta * 0.45;
    this.coreRig.outerRing.rotation.x = Math.sin(elapsed * 0.35) * 0.28;
    this.coreRig.innerRing.rotation.z -= delta * 0.72;
    this.coreRig.innerRing.rotation.y += delta * 0.38;
    this.coreRig.crystalCore.rotation.y += delta * 0.65;
    this.coreRig.crystalCore.position.y = 2.05 + Math.sin(elapsed * 1.6) * 0.08;

    // 2. Animate 24-bar Order-Flow Liquidity Spectrum (InstancedMesh)
    const count = this.coreRig.spectrumCount;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const radius = 1.88;
      const wave =
        0.3 +
        Math.abs(Math.sin(elapsed * 2.2 + i * 0.55)) * 0.68 * this.liveVolatility +
        (this.cycleActiveBoost ? 0.25 : 0);
      _vec3.set(Math.cos(angle) * radius, 0.58 + wave * 0.5, Math.sin(angle) * radius);
      _euler.set(0, -angle, 0);
      _quat.setFromEuler(_euler);
      _scale.set(1, wave, 1);
      _mat4.compose(_vec3, _quat, _scale);
      this.coreRig.spectrumInstanced.setMatrixAt(i, _mat4);
    }
    this.coreRig.spectrumInstanced.instanceMatrix.needsUpdate = true;

    // 3. Animate 6 Autonomous Agent Workstations
    let idx = 0;
    this.stationRigs.forEach(rig => {
      const isSelected = rig.agentId === this.selectedAgentId;
      const isHovered = rig.agentId === this.hoveredAgentId;
      const hoverLift = isSelected ? 0.24 : isHovered ? 0.12 : 0;
      const targetY = 1.68 + Math.sin(elapsed * 1.5 + idx * 1.1) * 0.06 + hoverLift;
      rig.headGroup.position.y = THREE.MathUtils.damp(rig.headGroup.position.y, targetY, 6, delta);
      rig.haloMesh.rotation.z += delta * (this.cycleActiveBoost ? 2.4 : 0.9);
      idx++;
    });

    // 4. Animate Data Packets along A-Z Spline Conduits
    const speedMultiplier = this.cycleActiveBoost ? 2.2 : 1.0;
    for (let i = 0; i < this.packets.length; i++) {
      const pkt = this.packets[i];
      pkt.progress = (pkt.progress + delta * pkt.speed * speedMultiplier) % 1;
      pkt.curve.getPointAt(pkt.progress, _vec3);
      pkt.mesh.position.copy(_vec3);
    }

    // 5. Smooth Exponential Camera Damping
    if (this.cameraAnimating) {
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.camTargetPos.x, 4.5, delta);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.camTargetPos.y, 4.5, delta);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.camTargetPos.z, 4.5, delta);

      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.camTargetLook.x, 5.0, delta);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.camTargetLook.y, 5.0, delta);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.camTargetLook.z, 5.0, delta);

      const distPos = this.camera.position.distanceTo(this.camTargetPos);
      const distLook = this.controls.target.distanceTo(this.camTargetLook);
      if (distPos < 0.04 && distLook < 0.04) {
        this.cameraAnimating = false;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.boundResize);
    this.renderer.domElement.removeEventListener('pointermove', this.boundPointerMove);
    this.renderer.domElement.removeEventListener('click', this.boundClick);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.boundContextRestored);

    this.controls.dispose();
    this.pmremEnv.dispose();

    this.scene.traverse(obj => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach(m => {
            (m as any).map?.dispose?.();
            m.dispose();
          });
        } else if (obj.material) {
          (obj.material as any).map?.dispose?.();
          obj.material.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
