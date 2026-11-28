import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { CM1Dataset, CM1Timestep, ProbeReadout } from '../types/cm1';
import type {
  ColorTable,
  InteractionTool,
  LineoutSample,
  LineoutSegment,
  PickRecord,
  ProjectedAnnotation,
  VisItPlot,
  VisItVariable,
  VisItViewOptions,
  VolumeAnnotationMarker,
} from '../types/visit';
import {
  SLICE_FRAGMENT_SHADER,
  SLICE_VERTEX_SHADER,
  VOLUME_FRAGMENT_SHADER,
  VOLUME_VERTEX_SHADER,
} from '../shaders/volumeRaymarch';
import { rasterizeColorTable, sampleColorTableAt } from '../lib/colorTables';
import {
  buildContourGeometry,
  computeDerivedDiagnosticsPacked,
  sampleCM1AtNorm,
  type CM1NormSample,
} from '../lib/isosurface';

export type CameraPreset = 'iso' | 'top' | 'bottom' | 'xz' | 'yz' | 'hook';
export type BackdropMode = 'sky' | 'dark';

export interface TriadAxes {
  x: [number, number];
  y: [number, number];
  z: [number, number];
}

export const DEFAULT_VISIT_VIEW_OPTIONS: VisItViewOptions = {
  showBoundingBox: true,
  showTriad: true,
  showDatabaseInfo: true,
  showTimeInfo: true,
  showLegends: true,
  showAxesTicks: true,
  spinMode: false,
  orthographic: false,
  lockView: false,
  ambientLight: 0.85,
  sunAzimuthDeg: 34,
  sunElevationDeg: 58,
};

export interface VolumeViewportHandle {
  setCameraPreset: (preset: CameraPreset) => void;
  resetView: () => void;
  captureScreenshot: () => string | null;
}

interface VolumeViewportProps {
  dataset: CM1Dataset;
  timestepIndex: number;
  plots: VisItPlot[];
  colorTables: ColorTable[];
  tool: InteractionTool;
  picks: PickRecord[];
  lineout: LineoutSegment | null;
  annotations?: VolumeAnnotationMarker[];
  showAnnotations?: boolean;
  selectedAnnotationId?: string | null;
  qualityMode: 'auto' | 'high' | 'mobile';
  backdropMode: BackdropMode;
  viewOptions?: VisItViewOptions;
  isMobile: boolean;
  onProbeChange: (probe: ProbeReadout | null) => void;
  onPick: (pick: PickRecord) => void;
  onLineout: (seg: LineoutSegment) => void;
  onAddAnnotation?: (sample: CM1NormSample) => void;
  onSelectAnnotation?: (id: string | null) => void;
  onProjectedAnnotations?: (projected: ProjectedAnnotation[]) => void;
  onTriadChange?: (triad: TriadAxes) => void;
}

const SLICE_VAR_INT: Record<VisItVariable, number> = {
  qcqi: 0,
  dbz: 1,
  vinterp: 2,
  uinterp: 3,
  winterp: 4,
  windmag: 5,
  zvort: 6,
  helicity: 7,
};

function isSoftwareRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function createVisItSkyTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#0032ff');
  grad.addColorStop(0.45, '#0074ff');
  grad.addColorStop(0.75, '#00a3ff');
  grad.addColorStop(1.0, '#00c6ff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _volBox = new THREE.Box3();
const _rayEnter = new THREE.Vector3();
const _rayExit = new THREE.Vector3();
const _revRay = new THREE.Ray();
const _marchPt = new THREE.Vector3();

const NUM_STREAM_PARTICLES = 720;

export const VolumeViewport = forwardRef<VolumeViewportHandle, VolumeViewportProps>(
  function VolumeViewport(
    {
      dataset,
      timestepIndex,
      plots,
      colorTables,
      tool,
      picks,
      lineout,
      annotations = [],
      showAnnotations = true,
      selectedAnnotationId = null,
      qualityMode,
      backdropMode,
      viewOptions = DEFAULT_VISIT_VIEW_OPTIONS,
      isMobile,
      onProbeChange,
      onPick,
      onLineout,
      onAddAnnotation,
      onSelectAnnotation,
      onProjectedAnnotations,
      onTriadChange,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement>(null);
    const datasetRef = useRef(dataset);
    const timestepIdxRef = useRef(timestepIndex);
    const plotsRef = useRef(plots);
    const colorTablesRef = useRef(colorTables);
    const toolRef = useRef(tool);
    const annotationsRef = useRef(annotations);
    const showAnnotationsRef = useRef(showAnnotations);
    const selectedAnnotationIdRef = useRef(selectedAnnotationId);
    const qualityRef = useRef(qualityMode);
    const backdropRef = useRef(backdropMode);
    const viewOptsRef = useRef(viewOptions);
    const isMobileRef = useRef(isMobile);
    const onProbeRef = useRef(onProbeChange);
    const onPickRef = useRef(onPick);
    const onLineoutRef = useRef(onLineout);
    const onAddAnnotationRef = useRef(onAddAnnotation);
    const onSelectAnnotationRef = useRef(onSelectAnnotation);
    const onProjectedAnnotationsRef = useRef(onProjectedAnnotations);
    const onTriadRef = useRef(onTriadChange);

    datasetRef.current = dataset;
    timestepIdxRef.current = timestepIndex;
    plotsRef.current = plots;
    colorTablesRef.current = colorTables;
    toolRef.current = tool;
    annotationsRef.current = annotations;
    showAnnotationsRef.current = showAnnotations;
    selectedAnnotationIdRef.current = selectedAnnotationId;
    qualityRef.current = qualityMode;
    backdropRef.current = backdropMode;
    viewOptsRef.current = viewOptions;
    isMobileRef.current = isMobile;
    onProbeRef.current = onProbeChange;
    onPickRef.current = onPick;
    onLineoutRef.current = onLineout;
    onAddAnnotationRef.current = onAddAnnotation;
    onSelectAnnotationRef.current = onSelectAnnotation;
    onProjectedAnnotationsRef.current = onProjectedAnnotations;
    onTriadRef.current = onTriadChange;

    const apiRef = useRef<{
      uploadVolume: (ds: CM1Dataset, ts: CM1Timestep) => void;
      syncPipeline: () => void;
      syncAnnotations: (
        picksList: PickRecord[],
        lineSeg: LineoutSegment | null,
        markers: VolumeAnnotationMarker[],
        showMarkers: boolean,
        selectedMarkerId: string | null
      ) => void;
      syncBackdrop: (mode: BackdropMode) => void;
      syncViewOptions: (opts: VisItViewOptions) => void;
      setCameraPreset: (preset: CameraPreset) => void;
      resetView: () => void;
      captureScreenshot: () => string | null;
      requestRender: () => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      setCameraPreset: (preset: CameraPreset) => apiRef.current?.setCameraPreset(preset),
      resetView: () => apiRef.current?.resetView(),
      captureScreenshot: () => apiRef.current?.captureScreenshot() ?? null,
    }));

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
        preserveDrawingBuffer: true,
      });
      const isSoftwareGl = isSoftwareRenderer(renderer.getContext());
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.setClearColor(0x0074ff, 1);
      renderer.setPixelRatio(
        isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, isMobileRef.current ? 1.5 : 2)
      );

      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;
      renderer.setSize(width, height);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.touchAction = 'none';
      container.appendChild(renderer.domElement);

      const skyTex = createVisItSkyTexture();
      const darkBg = new THREE.Color(0x070a10);

      const scene = new THREE.Scene();
      scene.background = backdropRef.current === 'sky' ? skyTex : darkBg;

      const perspCam = new THREE.PerspectiveCamera(38, width / height, 0.2, 400);
      perspCam.position.set(1.5, 4.8, 30.0);
      const orthoHalfH = 11.5;
      const aspect = width / Math.max(1, height);
      const orthoCam = new THREE.OrthographicCamera(
        -orthoHalfH * aspect,
        orthoHalfH * aspect,
        orthoHalfH,
        -orthoHalfH,
        0.2,
        400
      );
      orthoCam.position.copy(perspCam.position);
      let activeCam: THREE.PerspectiveCamera | THREE.OrthographicCamera =
        viewOptsRef.current.orthographic ? orthoCam : perspCam;

      // VisIt-style crisp overhead sunlight + cool ambient fill for sculpted supercell contours
      const hemiLight = new THREE.HemisphereLight(0xf1f5f9, 0x1e293b, viewOptsRef.current.ambientLight);
      scene.add(hemiLight);
      const keyLight = new THREE.DirectionalLight(0xffffff, 1.85);
      keyLight.position.set(12, 34, 18);
      scene.add(keyLight);
      const fillLight = new THREE.DirectionalLight(0xbfe3ff, 0.55);
      fillLight.position.set(-18, 8, 16);
      scene.add(fillLight);

      const controls = new OrbitControls(activeCam, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.minDistance = 6;
      controls.maxDistance = 95;
      controls.maxPolarAngle = Math.PI * 0.498;
      controls.target.set(0.5, 2.9, 0);
      controls.autoRotate = viewOptsRef.current.spinMode;
      controls.autoRotateSpeed = 1.6;
      controls.update();

      const camera = perspCam;

      const baseBoxSize = new THREE.Vector3(24, 9.5, 24);
      const boxSize = new THREE.Vector3(24, 9.5, 24);

      const placeholderData = new Uint8Array(4 * 4 * 4 * 4);
      let fieldTex = new THREE.Data3DTexture(placeholderData, 4, 4, 4);
      let windTex = new THREE.Data3DTexture(placeholderData, 4, 4, 4);
      let diagTex = new THREE.Data3DTexture(placeholderData, 4, 4, 4);

      const makeLutTex = () => {
        const tex = new THREE.DataTexture(new Uint8Array(256 * 4), 256, 1, THREE.RGBAFormat);
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.needsUpdate = true;
        return tex;
      };
      const cloudLutTex = makeLutTex();
      const dbzLutTex = makeLutTex();
      const vinterpLutTex = makeLutTex();
      const zvortLutTex = makeLutTex();
      const sliceLutTex = makeLutTex();

      const createTex3D = (data: Uint8Array, nx: number, ny: number, nz: number) => {
        const tex = new THREE.Data3DTexture(data, nx, ny, nz);
        tex.format = THREE.RGBAFormat;
        tex.type = THREE.UnsignedByteType;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.wrapR = THREE.ClampToEdgeWrapping;
        tex.unpackAlignment = 1;
        tex.needsUpdate = true;
        return tex;
      };

      // Volume Mesh
      const volGeo = new THREE.BoxGeometry(1, 1, 1);
      const volMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: VOLUME_VERTEX_SHADER,
        fragmentShader: VOLUME_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.BackSide,
        uniforms: {
          uFieldTex: { value: fieldTex },
          uWindTex: { value: windTex },
          uDiagTex: { value: diagTex },
          uCloudLut: { value: cloudLutTex },
          uDbzLut: { value: dbzLutTex },
          uVinterpLut: { value: vinterpLutTex },
          uZvortLut: { value: zvortLutTex },
          uBoxSize: { value: boxSize.clone() },
          uCameraWorld: { value: camera.position.clone() },
          uClipMin: { value: new THREE.Vector3(0, 0, 0) },
          uClipMax: { value: new THREE.Vector3(1, 1, 1) },
          uShowCloud: { value: 0 },
          uCloudMin: { value: 0.14 },
          uCloudMax: { value: 3.8 },
          uCloudDensity: { value: 1.35 },
          uCloudUseLut: { value: 1 },
          uShowDbz: { value: 0 },
          uDbzMin: { value: 18 },
          uDbzMax: { value: 72 },
          uDbzOpacity: { value: 1.0 },
          uShowVinterp: { value: 0 },
          uVinterpMin: { value: 10 },
          uVinterpMax: { value: 35 },
          uVinterpOpacity: { value: 0.9 },
          uShowZvort: { value: 0 },
          uZvortMin: { value: 0.004 },
          uZvortMax: { value: 0.045 },
          uZvortOpacity: { value: 1.0 },
          uSunDir: { value: new THREE.Vector3(0.4, 0.3, 0.86).normalize() },
          uStepCount: { value: 96 },
        },
      });
      const volMesh = new THREE.Mesh(volGeo, volMat);
      volMesh.renderOrder = 3;
      scene.add(volMesh);

      // Slice planes for Pseudocolor plot
      const makeSliceMat = () =>
        new THREE.ShaderMaterial({
          glslVersion: THREE.GLSL3,
          vertexShader: SLICE_VERTEX_SHADER,
          fragmentShader: SLICE_FRAGMENT_SHADER,
          transparent: true,
          depthWrite: true,
          side: THREE.DoubleSide,
          uniforms: {
            uFieldTex: { value: fieldTex },
            uWindTex: { value: windTex },
            uDiagTex: { value: diagTex },
            uSliceLut: { value: sliceLutTex },
            uBoxSize: { value: boxSize.clone() },
            uClipMin: { value: new THREE.Vector3(0, 0, 0) },
            uClipMax: { value: new THREE.Vector3(1, 1, 1) },
            uSliceVar: { value: 2 },
            uMinVal: { value: -55 },
            uMaxVal: { value: 35 },
            uUseThreshold: { value: 0 },
            uThreshMin: { value: 0 },
            uThreshMax: { value: 100 },
            uOpacity: { value: 0.96 },
          },
        });

      const sliceXYMat = makeSliceMat();
      const sliceXZMat = makeSliceMat();
      const sliceYZMat = makeSliceMat();

      const sliceXYMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sliceXYMat);
      sliceXYMesh.rotation.x = -Math.PI / 2;
      sliceXYMesh.renderOrder = 1;

      const sliceXZMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sliceXZMat);
      sliceXZMesh.renderOrder = 1;

      const sliceYZMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sliceYZMat);
      sliceYZMesh.rotation.y = Math.PI / 2;
      sliceYZMesh.renderOrder = 1;

      scene.add(sliceXYMesh, sliceXZMesh, sliceYZMesh);

      // Contour Isosurfaces Group
      const contourGroup = new THREE.Group();
      contourGroup.renderOrder = 2;
      scene.add(contourGroup);

      // Bounding Box Cage + Mesh Plot (Grid Lines)
      const bboxWire = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
        new THREE.LineBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.55 })
      );
      scene.add(bboxWire);

      const cageGroup = new THREE.Group();
      scene.add(cageGroup);
      const boxEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
      const cageWire = new THREE.LineSegments(
        boxEdges,
        new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.65 })
      );
      cageGroup.add(cageWire);
      const groundGrid = new THREE.GridHelper(36, 24, 0x334155, 0x1e293b);
      groundGrid.position.y = -0.02;
      cageGroup.add(groundGrid);

      const footEdges = new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1));
      const footWire = new THREE.LineSegments(
        footEdges,
        new THREE.LineBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.45 })
      );
      footWire.rotation.x = -Math.PI / 2;
      footWire.position.y = 0.01;
      cageGroup.add(footWire);

      // Vector Streamlines Group
      const streamPositions = new Float32Array(NUM_STREAM_PARTICLES * 2 * 3);
      const streamColors = new Float32Array(NUM_STREAM_PARTICLES * 2 * 3);
      const particleState = new Float32Array(NUM_STREAM_PARTICLES * 4);
      for (let i = 0; i < NUM_STREAM_PARTICLES; i++) {
        particleState[i * 4] = Math.random();
        particleState[i * 4 + 1] = Math.random();
        particleState[i * 4 + 2] = 0.05 + Math.random() * 0.85;
        particleState[i * 4 + 3] = Math.random() * 3.0;
      }
      const streamGeo = new THREE.BufferGeometry();
      streamGeo.setAttribute('position', new THREE.BufferAttribute(streamPositions, 3));
      streamGeo.setAttribute('color', new THREE.BufferAttribute(streamColors, 3));
      const streamMat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      });
      const streamLines = new THREE.LineSegments(streamGeo, streamMat);
      streamLines.frustumCulled = false;
      streamLines.renderOrder = 4;
      scene.add(streamLines);

      // Pick Markers & Lineout Overlay Group
      const annotationGroup = new THREE.Group();
      annotationGroup.renderOrder = 5;
      scene.add(annotationGroup);

      // Floating 3D Volume Annotation Markers Group
      const floatingMarkerGroup = new THREE.Group();
      floatingMarkerGroup.renderOrder = 6;
      scene.add(floatingMarkerGroup);

      // Invisible ground raycast plane fallback when slices are hidden
      const groundRayPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })
      );
      groundRayPlane.rotation.x = -Math.PI / 2;
      groundRayPlane.position.y = 0.02;
      scene.add(groundRayPlane);

      let contourCacheKey = '';
      let vectorClip = { xMin: 0, xMax: 1, yMin: 0, yMax: 1, zMin: 0, zMax: 1 };
      let vectorDensity = 0.65;
      let vectorScale = 1.0;
      let vectorActive = false;
      let vectorTable: ColorTable | undefined;
      let vectorInvert = false;

      let currentZScale = 1.0;

      const applyBoxDimensions = (zScale: number) => {
        const w = baseBoxSize.x;
        const h = baseBoxSize.y * zScale;
        const d = baseBoxSize.z;

        boxSize.set(w, h, d);
        volMesh.scale.set(w, h, d);
        volMesh.position.set(0, h * 0.5, 0);
        bboxWire.scale.set(w, h, d);
        bboxWire.position.set(0, h * 0.5, 0);
        cageWire.scale.set(w, h, d);
        cageWire.position.set(0, h * 0.5, 0);
        footWire.scale.set(w, d, 1);
        groundRayPlane.scale.set(w, d, 1);

        sliceXYMesh.scale.set(w, d, 1);
        sliceXZMesh.scale.set(w, h, 1);
        sliceYZMesh.scale.set(d, h, 1);

        volMat.uniforms.uBoxSize.value.copy(boxSize);
        sliceXYMat.uniforms.uBoxSize.value.copy(boxSize);
        sliceXZMat.uniforms.uBoxSize.value.copy(boxSize);
        sliceYZMat.uniforms.uBoxSize.value.copy(boxSize);
      };

      const updateGeometryForBox = (ds: CM1Dataset) => {
        const { xh, yh, zh } = ds.grid;
        const spanX = Math.max(2, Math.abs(xh[xh.length - 1] - xh[0]));
        const spanY = Math.max(2, Math.abs(yh[yh.length - 1] - yh[0]));
        const spanZ = Math.max(2, Math.abs(zh[zh.length - 1] - zh[0]));
        const maxH = Math.max(spanX, spanY);
        const w = 26 * (spanX / maxH);
        const d = 26 * (spanY / maxH);
        const h = Math.max(6.8, Math.min(15.5, 26 * (spanZ / maxH) * 1.35));

        baseBoxSize.set(w, h, d);
        applyBoxDimensions(currentZScale);
      };

      const findTable = (id: string) =>
        colorTablesRef.current.find((t) => t.id === id) ?? colorTablesRef.current[0];

      const writeLut = (tex: THREE.DataTexture, tableId: string, invert: boolean) => {
        const tbl = findTable(tableId);
        if (!tbl) return;
        const bytes = rasterizeColorTable(tbl, invert, 256);
        (tex.image.data as Uint8Array).set(bytes);
        tex.needsUpdate = true;
      };

      const rebuildContours = (contourPlots: VisItPlot[]) => {
        const ds = datasetRef.current;
        const ts = ds.timesteps[Math.min(ds.timesteps.length - 1, timestepIdxRef.current)];
        if (!ts) return;

        const nextKey = JSON.stringify({
          dsId: ds.id,
          t: timestepIdxRef.current,
          timeSec: ts.timeSec,
          fileNumber: ts.fileNumber ?? 0,
          qcMax: Number(ts.ranges.qcqiMax.toFixed(3)),
          vMax: Number(ts.ranges.vinterpAbsMax.toFixed(2)),
          dbzMax: Number(ts.ranges.dbzMax.toFixed(1)),
          zScale: currentZScale,
          plots: contourPlots.map((p) => ({
            id: p.id,
            v: p.visible,
            var: p.variable,
            lv: p.contourLevels,
            ct: p.colorTableId,
            inv: p.invertColorTable,
            min: p.minVal,
            max: p.maxVal,
            op: p.opacity,
            wf: p.wireframe,
            ops: p.operators,
          })),
        });
        if (nextKey === contourCacheKey) return;
        contourCacheKey = nextKey;

        while (contourGroup.children.length > 0) {
          const m = contourGroup.children[0] as THREE.Mesh;
          contourGroup.remove(m);
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
          else m.material.dispose();
        }

        for (const cp of contourPlots) {
          if (!cp.visible) continue;
          const clipOp = cp.operators.find((o) => o.type === 'clip' && o.clip?.enabled)?.clip;
          const smoothOp = cp.operators.find((o) => o.type === 'smooth' && o.smooth?.enabled)?.smooth;
          const elevOp = cp.operators.find((o) => o.type === 'elevation' && o.elevation?.enabled)?.elevation;
          const tbl = findTable(cp.colorTableId);
          for (const isoVal of cp.contourLevels) {
            const norm = Math.max(
              0,
              Math.min(1, (isoVal - cp.minVal) / Math.max(1e-4, cp.maxVal - cp.minVal))
            );
            let rgb: [number, number, number] = [232, 237, 244];
            if (cp.variable === 'qcqi' && (cp.colorTableId === 'cloud_ice' || cp.colorTableId === 'grayscale')) {
              rgb = [232, 237, 244];
            } else if (tbl) {
              const [r, g, b] = sampleColorTableAt(tbl, norm, cp.invertColorTable);
              rgb = [r, g, b];
            }

            const geo = buildContourGeometry(
              ds,
              ts,
              cp.variable,
              isoVal,
              baseBoxSize,
              rgb,
              clipOp,
              smoothOp ? smoothOp.passes : 0,
              elevOp,
              currentZScale
            );
            const mat = new THREE.MeshStandardMaterial({
              vertexColors: true,
              roughness: cp.variable === 'zvort' ? 0.42 : 0.78,
              metalness: cp.variable === 'zvort' ? 0.12 : 0.02,
              transparent: cp.opacity < 0.99,
              opacity: cp.opacity,
              wireframe: cp.wireframe,
              side: THREE.DoubleSide,
            });
            const mesh = new THREE.Mesh(geo, mat);
            contourGroup.add(mesh);
          }
        }
      };

      const syncBackdrop = (mode: BackdropMode) => {
        scene.background = mode === 'sky' ? skyTex : darkBg;
      };

      const syncPipeline = () => {
        const activePlots = plotsRef.current;
        const ds = datasetRef.current;
        const zTopKm = Math.max(0.5, ds.grid.zh[ds.grid.zh.length - 1] ?? 20);

        // Apply active Transform (Z-exaggeration) operator across scene
        let nextZScale = 1.0;
        for (const p of activePlots) {
          if (!p.visible) continue;
          const trOp = p.operators.find((o) => o.type === 'transform' && o.transform?.enabled)?.transform;
          if (trOp) {
            nextZScale = Math.max(0.4, Math.min(3.0, trOp.zScale));
            break;
          }
        }
        if (Math.abs(nextZScale - currentZScale) > 1e-3) {
          currentZScale = nextZScale;
          applyBoxDimensions(currentZScale);
        }

        // 1. Volume plots (qcqi, dbz, vinterp, zvort)
        const volPlots = activePlots.filter((p) => p.type === 'volume' && p.visible);
        const cloudVol = volPlots.find((p) => p.variable === 'qcqi');
        const dbzVol = volPlots.find((p) => p.variable === 'dbz');
        const vinVol = volPlots.find((p) => p.variable === 'vinterp');
        const zvortVol = volPlots.find((p) => p.variable === 'zvort');

        volMesh.visible = Boolean(cloudVol || dbzVol || vinVol || zvortVol);

        let clipMin = [0, 0, 0];
        let clipMax = [1, 1, 1];
        for (const vp of volPlots) {
          const clipOp = vp.operators.find((o) => o.type === 'clip' && o.clip?.enabled)?.clip;
          if (clipOp) {
            clipMin = [clipOp.xMin, clipOp.yMin, clipOp.zMin];
            clipMax = [clipOp.xMax, clipOp.yMax, clipOp.zMax];
            break;
          }
        }
        for (const vp of volPlots) {
          const elevOp = vp.operators.find((o) => o.type === 'elevation' && o.elevation?.enabled)?.elevation;
          if (elevOp) {
            clipMin[2] = Math.max(clipMin[2], Math.max(0, elevOp.minKm / zTopKm));
            clipMax[2] = Math.min(clipMax[2], Math.min(1, elevOp.maxKm / zTopKm));
            break;
          }
        }
        volMat.uniforms.uClipMin.value.set(clipMin[0], clipMin[1], clipMin[2]);
        volMat.uniforms.uClipMax.value.set(clipMax[0], clipMax[1], clipMax[2]);

        const resolveBounds = (vp: VisItPlot, fallbackMin: number, fallbackMax: number) => {
          const thresh = vp.operators.find((o) => o.type === 'threshold' && o.threshold?.enabled)?.threshold;
          const isov = vp.operators.find((o) => o.type === 'isovolume' && o.isovolume?.enabled)?.isovolume;
          let lo = fallbackMin;
          let hi = fallbackMax;
          if (thresh) {
            lo = Math.max(lo, thresh.min);
            hi = Math.min(hi, thresh.max);
          }
          if (isov) {
            lo = Math.max(lo, isov.min);
            hi = Math.min(hi, isov.max);
          }
          return { min: lo, max: Math.max(lo + 1e-4, hi), active: Boolean(thresh || isov) };
        };

        if (cloudVol) {
          const b = resolveBounds(cloudVol, cloudVol.minVal, cloudVol.maxVal);
          volMat.uniforms.uShowCloud.value = 1;
          volMat.uniforms.uCloudMin.value = b.min;
          volMat.uniforms.uCloudMax.value = b.max;
          volMat.uniforms.uCloudDensity.value = cloudVol.densityMultiplier * cloudVol.opacity;
          writeLut(cloudLutTex, cloudVol.colorTableId, cloudVol.invertColorTable);
        } else {
          volMat.uniforms.uShowCloud.value = 0;
        }

        if (dbzVol) {
          const b = resolveBounds(dbzVol, dbzVol.minVal, dbzVol.maxVal);
          volMat.uniforms.uShowDbz.value = 1;
          volMat.uniforms.uDbzMin.value = b.min;
          volMat.uniforms.uDbzMax.value = b.max;
          volMat.uniforms.uDbzOpacity.value = dbzVol.densityMultiplier * dbzVol.opacity;
          writeLut(dbzLutTex, dbzVol.colorTableId, dbzVol.invertColorTable);
        } else {
          volMat.uniforms.uShowDbz.value = 0;
        }

        if (vinVol) {
          const thresh = vinVol.operators.find((o) => o.type === 'threshold' && o.threshold?.enabled)?.threshold;
          const isov = vinVol.operators.find((o) => o.type === 'isovolume' && o.isovolume?.enabled)?.isovolume;
          const b = thresh ?? isov;
          volMat.uniforms.uShowVinterp.value = 1;
          volMat.uniforms.uVinterpMin.value = b ? Math.abs(b.min) : Math.max(1, Math.abs(vinVol.minVal) * 0.25);
          volMat.uniforms.uVinterpMax.value = Math.max(5, Math.abs(b ? b.max : vinVol.maxVal));
          volMat.uniforms.uVinterpOpacity.value = vinVol.densityMultiplier * vinVol.opacity;
          writeLut(vinterpLutTex, vinVol.colorTableId, vinVol.invertColorTable);
        } else {
          volMat.uniforms.uShowVinterp.value = 0;
        }

        if (zvortVol) {
          const thresh = zvortVol.operators.find((o) => o.type === 'threshold' && o.threshold?.enabled)?.threshold;
          const isov = zvortVol.operators.find((o) => o.type === 'isovolume' && o.isovolume?.enabled)?.isovolume;
          const b = thresh ?? isov;
          volMat.uniforms.uShowZvort.value = 1;
          volMat.uniforms.uZvortMin.value = b ? Math.abs(b.min) : Math.max(0.001, Math.abs(zvortVol.minVal));
          volMat.uniforms.uZvortMax.value = Math.max(0.008, Math.abs(b ? b.max : zvortVol.maxVal));
          volMat.uniforms.uZvortOpacity.value = zvortVol.densityMultiplier * zvortVol.opacity;
          writeLut(zvortLutTex, zvortVol.colorTableId, zvortVol.invertColorTable);
        } else {
          volMat.uniforms.uShowZvort.value = 0;
        }

        // 2. Pseudocolor plot (driven by Slice operator)
        const pseudoPlot = activePlots.find((p) => p.type === 'pseudocolor' && p.visible);
        if (pseudoPlot) {
          const sliceOp = pseudoPlot.operators.find((o) => o.type === 'slice' && o.slice?.enabled)?.slice;
          const threshOp = pseudoPlot.operators.find((o) => o.type === 'threshold' && o.threshold?.enabled)?.threshold;
          const isovOp = pseudoPlot.operators.find((o) => o.type === 'isovolume' && o.isovolume?.enabled)?.isovolume;
          const valFilter = threshOp ?? isovOp;
          const pClip = pseudoPlot.operators.find((o) => o.type === 'clip' && o.clip?.enabled)?.clip;
          const pElev = pseudoPlot.operators.find((o) => o.type === 'elevation' && o.elevation?.enabled)?.elevation;

          writeLut(sliceLutTex, pseudoPlot.colorTableId, pseudoPlot.invertColorTable);
          const sv = SLICE_VAR_INT[pseudoPlot.variable];
          const opVal = sliceOp ? Math.min(1.0, sliceOp.opacity * pseudoPlot.opacity) : Math.min(1.0, pseudoPlot.opacity);

          const pZMin = Math.max(pClip ? pClip.zMin : 0, pElev ? Math.max(0, pElev.minKm / zTopKm) : 0);
          const pZMax = Math.min(pClip ? pClip.zMax : 1, pElev ? Math.min(1, pElev.maxKm / zTopKm) : 1);

          const updateSliceMat = (m: THREE.ShaderMaterial) => {
            m.uniforms.uSliceVar.value = sv;
            m.uniforms.uMinVal.value = pseudoPlot.minVal;
            m.uniforms.uMaxVal.value = pseudoPlot.maxVal;
            m.uniforms.uUseThreshold.value = valFilter ? 1 : 0;
            m.uniforms.uThreshMin.value = valFilter ? valFilter.min : 0;
            m.uniforms.uThreshMax.value = valFilter ? valFilter.max : 100;
            m.uniforms.uOpacity.value = opVal;
            m.depthWrite = opVal >= 0.85;
            m.uniforms.uClipMin.value.set(
              pClip ? pClip.xMin : 0,
              pClip ? pClip.yMin : 0,
              pZMin
            );
            m.uniforms.uClipMax.value.set(
              pClip ? pClip.xMax : 1,
              pClip ? pClip.yMax : 1,
              pZMax
            );
          };

          updateSliceMat(sliceXYMat);
          updateSliceMat(sliceXZMat);
          updateSliceMat(sliceYZMat);

          const xyOn = sliceOp ? sliceOp.xyEnabled : true;
          const xzOn = sliceOp ? sliceOp.xzEnabled : false;
          const yzOn = sliceOp ? sliceOp.yzEnabled : false;
          sliceXYMesh.visible = xyOn;
          sliceXYMesh.position.set(0, Math.max(0.02, (sliceOp?.xyPos ?? 0.04) * boxSize.y), 0);
          sliceXZMesh.visible = xzOn;
          sliceXZMesh.position.set(0, boxSize.y * 0.5, ((sliceOp?.xzPos ?? 0.5) - 0.5) * boxSize.z);
          sliceYZMesh.visible = yzOn;
          sliceYZMesh.position.set(((sliceOp?.yzPos ?? 0.5) - 0.5) * boxSize.x, boxSize.y * 0.5, 0);
        } else {
          sliceXYMesh.visible = false;
          sliceXZMesh.visible = false;
          sliceYZMesh.visible = false;
        }

        // 3. Contour (3D Isosurface) plots
        const contourPlots = activePlots.filter((p) => p.type === 'contour');
        rebuildContours(contourPlots);

        // 4. Vector plot
        const vecPlot = activePlots.find((p) => p.type === 'vector' && p.visible);
        vectorActive = Boolean(vecPlot);
        streamLines.visible = vectorActive;
        if (vecPlot) {
          vectorDensity = vecPlot.vectorDensity;
          vectorScale = vecPlot.vectorScale;
          vectorTable = findTable(vecPlot.colorTableId);
          vectorInvert = vecPlot.invertColorTable;
          const vClip = vecPlot.operators.find((o) => o.type === 'clip' && o.clip?.enabled)?.clip;
          vectorClip = vClip
            ? { ...vClip }
            : { xMin: 0, xMax: 1, yMin: 0, yMax: 1, zMin: 0, zMax: 1 };
        }

        // 5. Mesh plot & Independent Bounding Box
        const meshPlot = activePlots.find((p) => p.type === 'mesh');
        const meshVisible = meshPlot ? meshPlot.visible : false;
        cageGroup.visible = meshVisible;
        bboxWire.visible = Boolean(viewOptsRef.current.showBoundingBox || meshVisible);

        // Quality step count
        const qm = qualityRef.current;
        let steps = 108;
        if (qm === 'mobile' || isMobileRef.current) steps = isDragging ? 48 : 80;
        else if (qm === 'high') steps = isDragging ? 72 : 136;
        else steps = isDragging ? 64 : 108;
        if (isSoftwareGl) steps = Math.min(steps, 64);
        volMat.uniforms.uStepCount.value = steps;
      };

      const disposeGroupChildren = (group: THREE.Group) => {
        while (group.children.length > 0) {
          const obj = group.children[0];
          group.remove(obj);
          obj.traverse((child) => {
            const mesh = child as THREE.Mesh | THREE.Line;
            if (mesh.geometry) mesh.geometry.dispose();
            if (mesh.material) {
              if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
              else mesh.material.dispose();
            }
          });
        }
      };

      const syncAnnotations = (
        picksList: PickRecord[],
        lineSeg: LineoutSegment | null,
        markers: VolumeAnnotationMarker[],
        showMarkers: boolean,
        selectedMarkerId: string | null
      ) => {
        disposeGroupChildren(annotationGroup);
        disposeGroupChildren(floatingMarkerGroup);

        const ds = datasetRef.current;
        const { xh, yh, zh } = ds.grid;
        const xSpan = Math.max(0.1, xh[xh.length - 1] - xh[0]);
        const ySpan = Math.max(0.1, yh[yh.length - 1] - yh[0]);
        const zSpan = Math.max(0.1, zh[zh.length - 1] - zh[0]);

        const kmToWorld = (x: number, y: number, z: number) =>
          new THREE.Vector3(
            ((x - xh[0]) / xSpan - 0.5) * boxSize.x,
            ((z - zh[0]) / zSpan) * boxSize.y,
            ((y - yh[0]) / ySpan - 0.5) * boxSize.z
          );

        for (const p of picksList) {
          const marker = new THREE.Mesh(
            new THREE.SphereGeometry(0.28, 12, 12),
            new THREE.MeshBasicMaterial({ color: 0x06b6d4 })
          );
          marker.position.copy(kmToWorld(p.xKm, p.yKm, p.zKm));
          annotationGroup.add(marker);
        }

        if (lineSeg) {
          const a = new THREE.Vector3(
            (lineSeg.startNorm[0] - 0.5) * boxSize.x,
            lineSeg.startNorm[2] * boxSize.y,
            (lineSeg.startNorm[1] - 0.5) * boxSize.z
          );
          const b = new THREE.Vector3(
            (lineSeg.endNorm[0] - 0.5) * boxSize.x,
            lineSeg.endNorm[2] * boxSize.y,
            (lineSeg.endNorm[1] - 0.5) * boxSize.z
          );
          const lineGeo = new THREE.BufferGeometry().setFromPoints([a, b]);
          const lineMesh = new THREE.Line(
            lineGeo,
            new THREE.LineBasicMaterial({ color: 0xf59e0b })
          );
          annotationGroup.add(lineMesh);

          for (const pt of [a, b]) {
            const endSphere = new THREE.Mesh(
              new THREE.SphereGeometry(0.24, 10, 10),
              new THREE.MeshBasicMaterial({ color: 0xf59e0b })
            );
            endSphere.position.copy(pt);
            annotationGroup.add(endSphere);
          }
        }

        floatingMarkerGroup.visible = showMarkers;
        if (showMarkers) {
          for (const m of markers) {
            const wx = (m.uNorm - 0.5) * boxSize.x;
            const wy = m.wNorm * boxSize.y;
            const wz = (m.vNorm - 0.5) * boxSize.z;
            const isSel = m.id === selectedMarkerId;
            const col = new THREE.Color(m.color || '#f59e0b');

            // Beacon sphere (clickable)
            const beacon = new THREE.Mesh(
              new THREE.SphereGeometry(isSel ? 0.30 : 0.22, 14, 14),
              new THREE.MeshBasicMaterial({ color: col })
            );
            beacon.position.set(wx, wy, wz);
            beacon.userData.annotationId = m.id;
            floatingMarkerGroup.add(beacon);

            // Crisp halo ring
            const halo = new THREE.Mesh(
              new THREE.RingGeometry(isSel ? 0.38 : 0.30, isSel ? 0.48 : 0.38, 24),
              new THREE.MeshBasicMaterial({
                color: isSel ? 0xffffff : col,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: isSel ? 0.95 : 0.78,
              })
            );
            halo.rotation.x = -Math.PI / 2;
            halo.position.set(wx, wy, wz);
            halo.userData.annotationId = m.id;
            floatingMarkerGroup.add(halo);

            // Vertical spatial drop tether to domain floor
            if (wy > 0.08) {
              const tetherGeo = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(wx, wy, wz),
                new THREE.Vector3(wx, 0.02, wz),
              ]);
              const tether = new THREE.Line(
                tetherGeo,
                new THREE.LineBasicMaterial({
                  color: col,
                  transparent: true,
                  opacity: isSel ? 0.85 : 0.45,
                })
              );
              floatingMarkerGroup.add(tether);

              const floorDot = new THREE.Mesh(
                new THREE.CircleGeometry(isSel ? 0.22 : 0.16, 14),
                new THREE.MeshBasicMaterial({
                  color: col,
                  transparent: true,
                  opacity: isSel ? 0.78 : 0.5,
                  side: THREE.DoubleSide,
                })
              );
              floorDot.rotation.x = -Math.PI / 2;
              floorDot.position.set(wx, 0.025, wz);
              floatingMarkerGroup.add(floorDot);
            }
          }
        }
      };

      const uploadVolume = (ds: CM1Dataset, ts: CM1Timestep) => {
        updateGeometryForBox(ds);
        const { nx, ny, nz } = ds.grid;
        const oldField = fieldTex;
        const oldWind = windTex;
        const oldDiag = diagTex;
        const diagPacked = computeDerivedDiagnosticsPacked(ts, ds.grid);
        fieldTex = createTex3D(ts.fieldTexData, nx, ny, nz);
        windTex = createTex3D(ts.windTexData, nx, ny, nz);
        diagTex = createTex3D(diagPacked, nx, ny, nz);

        volMat.uniforms.uFieldTex.value = fieldTex;
        volMat.uniforms.uWindTex.value = windTex;
        volMat.uniforms.uDiagTex.value = diagTex;
        sliceXYMat.uniforms.uFieldTex.value = fieldTex;
        sliceXYMat.uniforms.uWindTex.value = windTex;
        sliceXYMat.uniforms.uDiagTex.value = diagTex;
        sliceXZMat.uniforms.uFieldTex.value = fieldTex;
        sliceXZMat.uniforms.uWindTex.value = windTex;
        sliceXZMat.uniforms.uDiagTex.value = diagTex;
        sliceYZMat.uniforms.uFieldTex.value = fieldTex;
        sliceYZMat.uniforms.uWindTex.value = windTex;
        sliceYZMat.uniforms.uDiagTex.value = diagTex;

        oldField.dispose();
        oldWind.dispose();
        oldDiag.dispose();
        contourCacheKey = '';
      };

      let isDragging = false;
      let camTransitionActive = false;
      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let lastTime = performance.now();

      const sampleWind = (ts: CM1Timestep, nx: number, ny: number, nz: number, u: number, v: number, w: number) => {
        const i = Math.min(nx - 1, Math.max(0, Math.round(u * (nx - 1))));
        const j = Math.min(ny - 1, Math.max(0, Math.round(v * (ny - 1))));
        const k = Math.min(nz - 1, Math.max(0, Math.round(w * (nz - 1))));
        const idx = k * ny * nx + j * nx + i;
        return [ts.uinterp[idx], ts.vinterp[idx], ts.winterp[idx]];
      };

      const stepStreamlines = (dt: number) => {
        if (!vectorActive) return;
        const ds = datasetRef.current;
        const ts = ds.timesteps[Math.min(ds.timesteps.length - 1, timestepIdxRef.current)];
        if (!ts) return;

        const { nx, ny, nz } = ds.grid;
        const activeCount = Math.floor(NUM_STREAM_PARTICLES * vectorDensity);
        const posAttr = streamGeo.getAttribute('position') as THREE.BufferAttribute;
        const colAttr = streamGeo.getAttribute('color') as THREE.BufferAttribute;
        const pArr = posAttr.array as Float32Array;
        const cArr = colAttr.array as Float32Array;

        const scaleFactor = 0.008 * vectorScale;
        const tailScale = 0.012 * vectorScale;

        for (let p = 0; p < NUM_STREAM_PARTICLES; p++) {
          const pIdx = p * 4;
          const vIdx = p * 6;
          if (p >= activeCount) {
            pArr[vIdx] = pArr[vIdx + 3] = 0;
            pArr[vIdx + 1] = pArr[vIdx + 4] = -100;
            pArr[vIdx + 2] = pArr[vIdx + 5] = 0;
            continue;
          }

          let pu = particleState[pIdx];
          let pv = particleState[pIdx + 1];
          let pw = particleState[pIdx + 2];
          let age = particleState[pIdx + 3] + dt;

          const [wu, wv, ww] = sampleWind(ts, nx, ny, nz, pu, pv, pw);
          pu += wu * scaleFactor * dt;
          pv += wv * scaleFactor * dt;
          pw += ww * scaleFactor * 1.8 * dt;

          if (
            age > 4.0 ||
            pu < vectorClip.xMin ||
            pu > vectorClip.xMax ||
            pv < vectorClip.yMin ||
            pv > vectorClip.yMax ||
            pw < vectorClip.zMin ||
            pw > vectorClip.zMax
          ) {
            pu = vectorClip.xMin + Math.random() * Math.max(0.05, vectorClip.xMax - vectorClip.xMin);
            pv = vectorClip.yMin + Math.random() * Math.max(0.05, vectorClip.yMax - vectorClip.yMin);
            pw = vectorClip.zMin + Math.random() * Math.max(0.05, vectorClip.zMax - vectorClip.zMin);
            age = 0;
          }

          particleState[pIdx] = pu;
          particleState[pIdx + 1] = pv;
          particleState[pIdx + 2] = pw;
          particleState[pIdx + 3] = age;

          const wx = (pu - 0.5) * boxSize.x;
          const wy = pw * boxSize.y;
          const wz = (pv - 0.5) * boxSize.z;

          pArr[vIdx] = wx;
          pArr[vIdx + 1] = wy;
          pArr[vIdx + 2] = wz;
          pArr[vIdx + 3] = wx - wu * tailScale;
          pArr[vIdx + 4] = wy - ww * tailScale * 1.4;
          pArr[vIdx + 5] = wz - wv * tailScale;

          const spdNorm = Math.min(1, Math.hypot(wu, wv, ww) / 45);
          if (vectorTable) {
            const [r, g, b] = sampleColorTableAt(vectorTable, spdNorm, vectorInvert);
            cArr[vIdx] = cArr[vIdx + 3] = r / 255;
            cArr[vIdx + 1] = cArr[vIdx + 4] = g / 255;
            cArr[vIdx + 2] = cArr[vIdx + 5] = b / 255;
          } else {
            cArr[vIdx] = cArr[vIdx + 3] = 0.2;
            cArr[vIdx + 1] = cArr[vIdx + 4] = 0.85;
            cArr[vIdx + 2] = cArr[vIdx + 5] = 0.95;
          }
        }
        posAttr.needsUpdate = true;
        colAttr.needsUpdate = true;
      };

      let lastTriadEmit = 0;
      const _triadQ = new THREE.Quaternion();
      const _vx = new THREE.Vector3();
      const _vy = new THREE.Vector3();
      const _vz = new THREE.Vector3();

      const syncViewOptions = (opts: VisItViewOptions) => {
        const wantOrtho = Boolean(opts.orthographic);
        const nextCam = wantOrtho ? orthoCam : perspCam;
        if (nextCam !== activeCam) {
          nextCam.position.copy(activeCam.position);
          nextCam.quaternion.copy(activeCam.quaternion);
          if (wantOrtho) {
            const dist = activeCam.position.distanceTo(controls.target);
            const halfH = Math.max(4, dist * Math.tan(THREE.MathUtils.degToRad(19)));
            const asp = (container.clientWidth || 1) / Math.max(1, container.clientHeight || 1);
            orthoCam.left = -halfH * asp;
            orthoCam.right = halfH * asp;
            orthoCam.top = halfH;
            orthoCam.bottom = -halfH;
            orthoCam.zoom = 1;
            orthoCam.updateProjectionMatrix();
          }
          activeCam = nextCam;
          controls.object = activeCam;
        }
        controls.autoRotate = Boolean(opts.spinMode);
        controls.autoRotateSpeed = 1.6;
        controls.enableRotate = !opts.lockView;
        controls.enableZoom = !opts.lockView;
        controls.enablePan = !opts.lockView;
        controls.update();

        hemiLight.intensity = opts.ambientLight;
        const az = THREE.MathUtils.degToRad(opts.sunAzimuthDeg);
        const el = THREE.MathUtils.degToRad(opts.sunElevationDeg);
        const sx = Math.cos(el) * Math.sin(az);
        const sy = Math.sin(el);
        const sz = Math.cos(el) * Math.cos(az);
        keyLight.position.set(sx * 40, sy * 40, sz * 40);
        volMat.uniforms.uSunDir.value.set(sx, sy, sz).normalize();
        bboxWire.visible = Boolean(opts.showBoundingBox || cageGroup.visible);
      };

      let lastProjSig = '';
      const emitProjectedAnnotations = () => {
        if (!onProjectedAnnotationsRef.current) return;
        const markers = annotationsRef.current;
        if (!showAnnotationsRef.current || markers.length === 0) {
          if (lastProjSig !== '') {
            lastProjSig = '';
            onProjectedAnnotationsRef.current([]);
          }
          return;
        }
        const cw = renderer.domElement.clientWidth || 1;
        const ch = renderer.domElement.clientHeight || 1;
        const next: ProjectedAnnotation[] = [];
        let sig = '';

        for (let i = 0; i < markers.length; i++) {
          const m = markers[i];
          _projVec.set(
            (m.uNorm - 0.5) * boxSize.x,
            m.wNorm * boxSize.y,
            (m.vNorm - 0.5) * boxSize.z
          );
          _projVec.project(activeCam);
          const inFrustum = _projVec.z >= -1 && _projVec.z <= 1;
          const sx = Math.round((( _projVec.x + 1) * 0.5 * cw) * 2) / 2;
          const sy = Math.round(((-_projVec.y + 1) * 0.5 * ch) * 2) / 2;
          const onScreen = inFrustum && sx >= -80 && sx <= cw + 80 && sy >= -80 && sy <= ch + 80;
          next.push({ id: m.id, screenX: sx, screenY: sy, visible: onScreen });
          sig += `${m.id}:${sx}:${sy}:${onScreen ? 1 : 0};`;
        }

        if (sig !== lastProjSig) {
          lastProjSig = sig;
          onProjectedAnnotationsRef.current(next);
        }
      };

      const renderFrame = () => {
        volMat.uniforms.uCameraWorld.value.copy(activeCam.position);
        renderer.render(scene, activeCam);
        emitProjectedAnnotations();

        if (onTriadRef.current) {
          const now = performance.now();
          if (now - lastTriadEmit > 45) {
            lastTriadEmit = now;
            _triadQ.copy(activeCam.quaternion).invert();
            _vx.set(1, 0, 0).applyQuaternion(_triadQ);
            _vy.set(0, 0, 1).applyQuaternion(_triadQ); // CM1 Y maps to +Z depth
            _vz.set(0, 1, 0).applyQuaternion(_triadQ); // CM1 Z altitude maps to +Y up
            onTriadRef.current({
              x: [_vx.x, -_vx.y],
              y: [_vy.x, -_vy.y],
              z: [_vz.x, -_vz.y],
            });
          }
        }
      };

      function afterDraw(cb: () => void) {
        try {
          const gl = renderer.getContext() as WebGL2RenderingContext;
          const sync = typeof gl.fenceSync === 'function'
            ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
            : null;
          if (!sync) {
            frameId = window.setTimeout(cb, 32);
            return;
          }
          gl.flush();
          const poll = () => {
            try {
              const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
              if (state === gl.UNSIGNALED) {
                frameId = window.setTimeout(poll, 5);
              } else {
                gl.deleteSync(sync);
                frameId = window.setTimeout(cb, 45);
              }
            } catch {
              frameId = window.setTimeout(cb, 32);
            }
          };
          frameId = window.setTimeout(poll, 5);
        } catch {
          frameId = window.setTimeout(cb, 32);
        }
      }

      const requestRender = () => {
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(() => {
          renderDirty = false;
          const now = performance.now();
          const dt = Math.min(0.05, (now - lastTime) * 0.001);
          lastTime = now;

          let needsMore = false;
          if (camTransitionActive) {
            activeCam.position.x = THREE.MathUtils.damp(activeCam.position.x, _targetCamPos.x, 7, dt);
            activeCam.position.y = THREE.MathUtils.damp(activeCam.position.y, _targetCamPos.y, 7, dt);
            activeCam.position.z = THREE.MathUtils.damp(activeCam.position.z, _targetCamPos.z, 7, dt);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLookAt.x, 7, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLookAt.y, 7, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLookAt.z, 7, dt);
            if (
              activeCam.position.distanceToSquared(_targetCamPos) < 0.002 &&
              controls.target.distanceToSquared(_targetLookAt) < 0.002
            ) {
              camTransitionActive = false;
            } else {
              needsMore = true;
            }
          }

          if (controls.update() || viewOptsRef.current.spinMode) needsMore = true;
          if (vectorActive) {
            stepStreamlines(dt);
            needsMore = true;
          }

          syncPipeline();
          renderFrame();

          const done = () => {
            renderBusy = false;
            if (renderDirty || needsMore) requestRender();
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      };

      const setCameraPreset = (preset: CameraPreset) => {
        const cy = boxSize.y * 0.34;
        _targetLookAt.set(0.5, cy, 0);
        if (preset === 'iso') _targetCamPos.set(1.5, 4.8, 30.0);
        else if (preset === 'top') _targetCamPos.set(0.01, 36, 0.01);
        else if (preset === 'bottom') _targetCamPos.set(0.01, -28, 0.01);
        else if (preset === 'xz') _targetCamPos.set(0, cy, 32);
        else if (preset === 'yz') _targetCamPos.set(32, cy, 0);
        else {
          _targetLookAt.set(-1.5, boxSize.y * 0.16, 1.5);
          _targetCamPos.set(5.5, 3.2, 16.5);
        }
        camTransitionActive = true;
        requestRender();
      };

      const resetView = () => {
        setCameraPreset('iso');
      };

      const captureScreenshot = () => {
        syncPipeline();
        renderFrame();
        return renderer.domElement.toDataURL('image/png');
      };

      controls.addEventListener('start', () => {
        isDragging = true;
        camTransitionActive = false;
        requestRender();
      });
      controls.addEventListener('end', () => {
        isDragging = false;
        requestRender();
      });
      controls.addEventListener('change', () => requestRender());

      const raycastVolumeBoxSample = (
        maxDist: number,
        allowMidpointFallback: boolean
      ): { u: number; v: number; w: number } | null => {
        _volBox.min.set(-boxSize.x * 0.5, 0, -boxSize.z * 0.5);
        _volBox.max.set(boxSize.x * 0.5, boxSize.y, boxSize.z * 0.5);

        const insideBox = _volBox.containsPoint(_raycaster.ray.origin);
        let t0 = 0;
        if (!insideBox) {
          if (!_raycaster.ray.intersectBox(_volBox, _rayEnter)) return null;
          t0 = _raycaster.ray.origin.distanceTo(_rayEnter);
        }

        const maxSpan = boxSize.length() + 2;
        _revRay.origin.copy(_raycaster.ray.origin).addScaledVector(_raycaster.ray.direction, t0 + maxSpan);
        _revRay.direction.copy(_raycaster.ray.direction).negate();
        if (!_revRay.intersectBox(_volBox, _rayExit)) return null;
        const t1 = _raycaster.ray.origin.distanceTo(_rayExit);
        if (t1 <= t0 + 1e-3) return null;

        const marchEnd = Math.min(t1, maxDist);
        if (volMesh.visible && marchEnd > t0 + 1e-3) {
          const ds = datasetRef.current;
          const ts = ds.timesteps[Math.min(ds.timesteps.length - 1, timestepIdxRef.current)];
          if (ts) {
            const { nx, ny, nz } = ds.grid;
            const cMin = volMat.uniforms.uClipMin.value as THREE.Vector3;
            const cMax = volMat.uniforms.uClipMax.value as THREE.Vector3;
            const showCloud = Boolean(volMat.uniforms.uShowCloud.value);
            const cloudMin = Number(volMat.uniforms.uCloudMin.value) || 0.14;
            const showDbz = Boolean(volMat.uniforms.uShowDbz.value);
            const dbzMin = Number(volMat.uniforms.uDbzMin.value) || 18;
            const showVin = Boolean(volMat.uniforms.uShowVinterp.value);
            const vinMin = Number(volMat.uniforms.uVinterpMin.value) || 10;
            const showZvort = Boolean(volMat.uniforms.uShowZvort.value);
            const zvortMin = Number(volMat.uniforms.uZvortMin.value) || 0.004;
            const { dxMeters, dyMeters } = ds.grid;

            const steps = 64;
            for (let s = 0; s <= steps; s++) {
              const t = t0 + ((marchEnd - t0) * s) / steps;
              _marchPt.copy(_raycaster.ray.origin).addScaledVector(_raycaster.ray.direction, t);
              const u = _marchPt.x / boxSize.x + 0.5;
              const v = _marchPt.z / boxSize.z + 0.5;
              const w = _marchPt.y / boxSize.y;
              if (
                u < cMin.x || u > cMax.x ||
                v < cMin.y || v > cMax.y ||
                w < cMin.z || w > cMax.z
              ) {
                continue;
              }
              const gi = Math.min(nx - 1, Math.max(0, Math.round(u * (nx - 1))));
              const gj = Math.min(ny - 1, Math.max(0, Math.round(v * (ny - 1))));
              const gk = Math.min(nz - 1, Math.max(0, Math.round(w * (nz - 1))));
              const idx = gk * ny * nx + gj * nx + gi;
              let hitZvort = false;
              if (showZvort) {
                const im = Math.max(0, gi - 1);
                const ip = Math.min(nx - 1, gi + 1);
                const jm = Math.max(0, gj - 1);
                const jp = Math.min(ny - 1, gj + 1);
                const dxSpan = Math.max(100, (ip - im) * dxMeters);
                const dySpan = Math.max(100, (jp - jm) * dyMeters);
                const dvdx = (ts.vinterp[gk * ny * nx + gj * nx + ip] - ts.vinterp[gk * ny * nx + gj * nx + im]) / dxSpan;
                const dudy = (ts.uinterp[gk * ny * nx + jp * nx + gi] - ts.uinterp[gk * ny * nx + jm * nx + gi]) / dySpan;
                hitZvort = Math.abs(dvdx - dudy) >= zvortMin;
              }
              if (
                (showCloud && ts.qcqi[idx] >= cloudMin) ||
                (showDbz && ts.dbz[idx] >= dbzMin) ||
                (showVin && Math.abs(ts.vinterp[idx]) >= vinMin) ||
                hitZvort
              ) {
                return {
                  u: Math.max(0, Math.min(1, u)),
                  v: Math.max(0, Math.min(1, v)),
                  w: Math.max(0, Math.min(1, w)),
                };
              }
            }
          }
        }

        if (allowMidpointFallback && maxDist === Infinity) {
          const tMid = (t0 + t1) * 0.5;
          _marchPt.copy(_raycaster.ray.origin).addScaledVector(_raycaster.ray.direction, tMid);
          return {
            u: Math.max(0, Math.min(1, _marchPt.x / boxSize.x + 0.5)),
            v: Math.max(0, Math.min(1, _marchPt.z / boxSize.z + 0.5)),
            w: Math.max(0, Math.min(1, _marchPt.y / boxSize.y)),
          };
        }
        return null;
      };

      const raycastDomainPoint = (clientX: number, clientY: number, allowVolumeBoxMidpoint = false) => {
        const rect = renderer.domElement.getBoundingClientRect();
        _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        _raycaster.setFromCamera(_ndc, activeCam);

        const targets: THREE.Object3D[] = [];
        if (contourGroup.children.length > 0) targets.push(...contourGroup.children);
        if (sliceXYMesh.visible) targets.push(sliceXYMesh);
        if (sliceXZMesh.visible) targets.push(sliceXZMesh);
        if (sliceYZMesh.visible) targets.push(sliceYZMesh);

        const solidHits = targets.length > 0 ? _raycaster.intersectObjects(targets, false) : [];
        const nearestSolidDist = solidHits.length > 0 ? solidHits[0].distance : Infinity;

        // Check active 3D volumetric features closer than solid slices/contours (or midpoint in annotate mode)
        const volHit = raycastVolumeBoxSample(nearestSolidDist, allowVolumeBoxMidpoint && solidHits.length === 0);
        if (volHit) return volHit;

        if (solidHits.length > 0) {
          const pt = solidHits[0].point;
          return {
            u: Math.max(0, Math.min(1, pt.x / boxSize.x + 0.5)),
            v: Math.max(0, Math.min(1, pt.z / boxSize.z + 0.5)),
            w: Math.max(0, Math.min(1, pt.y / boxSize.y)),
          };
        }

        const groundHits = _raycaster.intersectObject(groundRayPlane, false);
        if (groundHits.length === 0) return null;
        const pt = groundHits[0].point;
        return {
          u: Math.max(0, Math.min(1, pt.x / boxSize.x + 0.5)),
          v: Math.max(0, Math.min(1, pt.z / boxSize.z + 0.5)),
          w: Math.max(0, Math.min(1, pt.y / boxSize.y)),
        };
      };

      const sampleAtNorm = (u: number, v: number, w: number): CM1NormSample | null =>
        sampleCM1AtNorm(datasetRef.current, timestepIdxRef.current, u, v, w);

      let lineoutStart: { u: number; v: number; w: number; xKm: number; yKm: number; zKm: number } | null = null;
      let downPos = { x: 0, y: 0 };

      const handlePointerDown = (e: PointerEvent) => {
        downPos = { x: e.clientX, y: e.clientY };
      };

      const handlePointerUp = (e: PointerEvent) => {
        if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 8) return;

        // Check if clicking an existing 3D floating marker first
        if (showAnnotationsRef.current && floatingMarkerGroup.children.length > 0) {
          const rect = renderer.domElement.getBoundingClientRect();
          _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          _ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
          _raycaster.setFromCamera(_ndc, activeCam);
          const markerHits = _raycaster.intersectObjects(floatingMarkerGroup.children, false);
          const hitId = markerHits.find((h) => h.object.userData?.annotationId)?.object.userData.annotationId as
            | string
            | undefined;
          if (hitId && (toolRef.current === 'navigate' || toolRef.current === 'annotate')) {
            onSelectAnnotationRef.current?.(hitId);
            return;
          }
        }

        if (toolRef.current === 'navigate') return;

        const norm = raycastDomainPoint(e.clientX, e.clientY, toolRef.current === 'annotate');
        if (!norm) return;
        const s = sampleAtNorm(norm.u, norm.v, norm.w);
        if (!s) return;

        if (toolRef.current === 'annotate') {
          onAddAnnotationRef.current?.(s);
        } else if (toolRef.current === 'pick') {
          onPickRef.current({
            id: `pick_${Date.now()}`,
            timestamp: new Date().toLocaleTimeString(),
            ...s,
          });
        } else if (toolRef.current === 'lineout') {
          if (!lineoutStart) {
            lineoutStart = { ...norm, xKm: s.xKm, yKm: s.yKm, zKm: s.zKm };
          } else {
            const start = lineoutStart;
            lineoutStart = null;
            const samples: LineoutSample[] = [];
            const nSamples = 80;
            const totalDist = Math.hypot(s.xKm - start.xKm, s.yKm - start.yKm, s.zKm - start.zKm);
            for (let m = 0; m < nSamples; m++) {
              const t = m / (nSamples - 1);
              const uu = start.u + (norm.u - start.u) * t;
              const vv = start.v + (norm.v - start.v) * t;
              const ww = start.w + (norm.w - start.w) * t;
              const pt = sampleAtNorm(uu, vv, ww);
              if (pt) {
                samples.push({
                  distKm: t * totalDist,
                  xKm: pt.xKm,
                  yKm: pt.yKm,
                  zKm: pt.zKm,
                  qcqi: pt.qcqi,
                  dbz: pt.dbz,
                  vinterp: pt.vinterp,
                  uinterp: pt.uinterp,
                  winterp: pt.winterp,
                  windSpeed: pt.windSpeed,
                  zvort: pt.zvort,
                  helicity: pt.helicity,
                });
              }
            }
            onLineoutRef.current({
              startKm: [start.xKm, start.yKm, start.zKm],
              endKm: [s.xKm, s.yKm, s.zKm],
              startNorm: [start.u, start.v, start.w],
              endNorm: [norm.u, norm.v, norm.w],
              samples,
            });
          }
        }
      };

      let lastProbeTime = 0;
      const handlePointerMove = (e: PointerEvent) => {
        const now = performance.now();
        if (now - lastProbeTime < 45) return;
        lastProbeTime = now;
        const norm = raycastDomainPoint(e.clientX, e.clientY);
        if (!norm) {
          onProbeRef.current(null);
          return;
        }
        const s = sampleAtNorm(norm.u, norm.v, norm.w);
        onProbeRef.current(s);
      };

      renderer.domElement.addEventListener('pointerdown', handlePointerDown);
      renderer.domElement.addEventListener('pointerup', handlePointerUp);
      renderer.domElement.addEventListener('pointermove', handlePointerMove);

      const resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = entry.contentRect.width;
          const h = entry.contentRect.height;
          if (w > 0 && h > 0) {
            const asp = w / h;
            perspCam.aspect = asp;
            perspCam.updateProjectionMatrix();
            const oHalf = 11.5;
            orthoCam.left = -oHalf * asp;
            orthoCam.right = oHalf * asp;
            orthoCam.top = oHalf;
            orthoCam.bottom = -oHalf;
            orthoCam.updateProjectionMatrix();
            renderer.setSize(w, h);
            syncPipeline();
            requestRender();
          }
        }
      });
      resizeObserver.observe(container);

      apiRef.current = {
        uploadVolume,
        syncPipeline,
        syncAnnotations,
        syncBackdrop,
        syncViewOptions,
        setCameraPreset,
        resetView,
        captureScreenshot,
        requestRender,
      };

      const initTs =
        datasetRef.current.timesteps[
          Math.min(datasetRef.current.timesteps.length - 1, timestepIdxRef.current)
        ];
      if (initTs) uploadVolume(datasetRef.current, initTs);
      syncViewOptions(viewOptsRef.current);
      syncPipeline();
      if (!isSoftwareGl) renderer.compile(scene, activeCam);
      requestRender();

      return () => {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
        renderer.domElement.removeEventListener('pointerup', handlePointerUp);
        renderer.domElement.removeEventListener('pointermove', handlePointerMove);
        controls.dispose();
        disposeGroupChildren(annotationGroup);
        disposeGroupChildren(floatingMarkerGroup);
        disposeGroupChildren(contourGroup);
        volGeo.dispose();
        volMat.dispose();
        sliceXYMesh.geometry.dispose();
        sliceXZMesh.geometry.dispose();
        sliceYZMesh.geometry.dispose();
        sliceXYMat.dispose();
        sliceXZMat.dispose();
        sliceYZMat.dispose();
        streamGeo.dispose();
        streamMat.dispose();
        boxEdges.dispose();
        footEdges.dispose();
        skyTex.dispose();
        fieldTex.dispose();
        windTex.dispose();
        diagTex.dispose();
        cloudLutTex.dispose();
        dbzLutTex.dispose();
        vinterpLutTex.dispose();
        zvortLutTex.dispose();
        sliceLutTex.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    }, []);

    useEffect(() => {
      const ts = dataset.timesteps[Math.min(dataset.timesteps.length - 1, timestepIndex)];
      if (ts && apiRef.current) {
        apiRef.current.uploadVolume(dataset, ts);
        apiRef.current.syncPipeline();
        apiRef.current.syncAnnotations(
          picks,
          lineout,
          annotations,
          showAnnotations,
          selectedAnnotationId
        );
        apiRef.current.requestRender();
      }
    }, [dataset, timestepIndex]);

    useEffect(() => {
      if (apiRef.current) {
        apiRef.current.syncPipeline();
        apiRef.current.syncAnnotations(
          picks,
          lineout,
          annotations,
          showAnnotations,
          selectedAnnotationId
        );
        apiRef.current.requestRender();
      }
    }, [plots, colorTables, qualityMode]);

    useEffect(() => {
      if (apiRef.current) {
        apiRef.current.syncBackdrop(backdropMode);
        apiRef.current.requestRender();
      }
    }, [backdropMode]);

    useEffect(() => {
      if (apiRef.current) {
        apiRef.current.syncViewOptions(viewOptions);
        apiRef.current.requestRender();
      }
    }, [viewOptions]);

    useEffect(() => {
      if (apiRef.current) {
        apiRef.current.syncAnnotations(
          picks,
          lineout,
          annotations,
          showAnnotations,
          selectedAnnotationId
        );
        apiRef.current.requestRender();
      }
    }, [picks, lineout, annotations, showAnnotations, selectedAnnotationId]);

    const cursorClass =
      tool === 'pick' || tool === 'lineout' || tool === 'annotate'
        ? 'cursor-crosshair'
        : 'cursor-grab active:cursor-grabbing';

    return (
      <div
        ref={mountRef}
        className={`w-full h-full relative select-none ${cursorClass}`}
        aria-label="VisItor 3D Visualization Viewport"
      />
    );
  }
);
