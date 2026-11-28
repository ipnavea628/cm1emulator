import type { OSAppId } from '../types/os';
import thumbCm1Tutorial from '../assets/images/thumb_cm1_tutorial_1795784640011.jpg';
import thumbTornadoZvort from '../assets/images/thumb_tornado_zvort_1795784640511.jpg';
import thumbSkewtNamelist from '../assets/images/thumb_skewt_namelist_1795784642060.jpg';
import thumbDerechoRadar from '../assets/images/thumb_derecho_radar_1795784641888.jpg';

export interface SearchArticleSection {
  heading: string;
  body: string;
  code?: string;
}

export interface WebArticle {
  id: string;
  url: string;
  domain: string;
  siteName: string;
  title: string;
  snippet: string;
  category: 'docs' | 'qa' | 'guide';
  keywords: string[];
  updated: string;
  quickAction?: {
    label: string;
    appId: OSAppId;
  };
  sections: SearchArticleSection[];
}

export interface VideoChapter {
  timeSec: number;
  label: string;
  caption: string;
  scene:
    | 'intro'
    | 'namelist'
    | 'sounding'
    | 'shell'
    | 'visitor'
    | 'tornado'
    | 'derecho'
    | 'microphysics'
    | 'les';
}

export interface StormTubeVideo {
  id: string;
  url: string;
  title: string;
  channel: string;
  subscribers: string;
  views: string;
  uploaded: string;
  durationSec: number;
  summary: string;
  keywords: string[];
  accentColor: string;
  thumbnailSrc?: string;
  thumbStyle:
    | 'cm1'
    | 'namelist'
    | 'skewt'
    | 'visitor'
    | 'tornado'
    | 'derecho'
    | 'microphysics'
    | 'les';
  chapters: VideoChapter[];
  comments: {
    author: string;
    timeAgo: string;
    text: string;
    likes: number;
  }[];
  relatedApp?: {
    label: string;
    appId: OSAppId;
  };
}

export const QUICK_SEARCH_SUGGESTIONS = [
  'how to run cm1 simulation',
  'cm1 namelist.input parameters',
  'cd C:\\CM1\\cm1r21.1\\run',
  'input_sounding vs sharppy format',
  'tornado zvort les simulation',
  'ptype 5 morrison vs 6 thompson vs 55 nssl',
  'nws sambv awips radar palettes',
  'fix cm1 cfl nan blowup dtl',
];

export const STORMTUBE_VIDEOS: StormTubeVideo[] = [
  {
    id: 'cm1-full-tutorial',
    url: 'https://stormtube.tv/watch?v=cm1-full-tutorial',
    title: 'How to Run Your First CM1 Supercell Simulation (Full Beginner Tutorial)',
    channel: 'Dr. Meso · AtmosLab',
    subscribers: '148K subscribers',
    views: '94K views',
    uploaded: '3 weeks ago',
    durationSec: 60,
    thumbnailSrc: thumbCm1Tutorial,
    thumbStyle: 'cm1',
    summary:
      'Step-by-step walkthrough for CM1 Emulator: editing namelist.input, picking a StormCord sounding, navigating to C:\\CM1\\cm1r21.1\\run inside StormShell, running .\\cm1.exe, and rendering 3D qc+qi clouds in VisItor 3D.',
    keywords: [
      'tutorial',
      'how to run',
      'cm1',
      'supercell',
      'beginner',
      'stormshell',
      'powershell',
      'visitor',
      'video',
      'cd',
    ],
    accentColor: '#38bdf8',
    relatedApp: { label: 'Open StormShell', appId: 'shell' },
    chapters: [
      {
        timeSec: 0,
        label: '1. Workstation Overview',
        caption: 'Welcome to CM1 Emulator. Start from the desktop and inspect C:\\CM1\\cm1r21.1\\run.',
        scene: 'intro',
      },
      {
        timeSec: 12,
        label: '2. Configure namelist.input',
        caption: 'Open NamelistPad to set nx/ny/nz, dx (250m–1000m), ptype=5 Morrison, and timax.',
        scene: 'namelist',
      },
      {
        timeSec: 24,
        label: '3. Load Sounding / StormCord',
        caption: 'Download a sounding from StormCord and click Replace Current Sounding in Explorer or SHARPvue.',
        scene: 'sounding',
      },
      {
        timeSec: 36,
        label: '4. cd & Launch .\\cm1.exe',
        caption: 'In StormShell, type: cd C:\\CM1\\cm1r21.1\\run  then run: .\\cm1.exe',
        scene: 'shell',
      },
      {
        timeSec: 48,
        label: '5. Render 3D Clouds in VisItor 3D',
        caption: 'Load simulated .nc frames into VisItor 3D to view qc+qi cloud contours and vinterp wind slices.',
        scene: 'visitor',
      },
    ],
    comments: [
      {
        author: '@VortexChaser_OK',
        timeAgo: '4 days ago',
        text: 'Finally understood why .\\cm1.exe failed at first — forgot to cd into C:\\CM1\\cm1r21.1\\run!',
        likes: 418,
      },
      {
        author: '@NWP_GradStudent',
        timeAgo: '1 week ago',
        text: 'Downloading the Weisman-Klemp sounding from StormCord and hitting Replace Current Sounding saved so much time.',
        likes: 192,
      },
      {
        author: '@SkewT_Enjoyer',
        timeAgo: '2 weeks ago',
        text: 'Setting contour level to 0.12 g/kg on qc+qi with the RdBu vinterp surface slice looks straight out of a real supercell paper.',
        likes: 134,
      },
    ],
  },
  {
    id: 'tornado-zvort-les-vid',
    url: 'https://stormtube.tv/watch?v=tornado-zvort-les-vid',
    title: 'Simulating Violent Tornado Cores: Surface ZVort Contours & 175m LES Grids',
    channel: 'LeighOrf Style Lab',
    subscribers: '112K subscribers',
    views: '78K views',
    uploaded: '5 days ago',
    durationSec: 50,
    thumbnailSrc: thumbTornadoZvort,
    thumbStyle: 'tornado',
    summary:
      'Configure high-resolution stretched-Z supercell runs for tornado genesis: tuning 0-1km SRH, ground-contact zvort contours, hook echo BWER coupling, and loading the Leigh Orf ZVort palette from StormCord.',
    keywords: [
      'tornado',
      'zvort',
      'vorticity',
      'ef5',
      'moore',
      'les',
      'contour',
      'mesocyclone',
      'hook echo',
    ],
    accentColor: '#f59e0b',
    relatedApp: { label: 'Open VisItor 3D', appId: 'visitor' },
    chapters: [
      {
        timeSec: 0,
        label: '1. Stretched-Z Domain Geometry',
        caption: 'Use 160km–220km horizontal domains so the anvil never wraps around the lateral boundary.',
        scene: 'namelist',
      },
      {
        timeSec: 16,
        label: '2. Surface RFD & ZVort Coupling',
        caption: 'Low-level streamwise vorticity stretching turns the hook tip into a tight ground-level tornado vortex.',
        scene: 'tornado',
      },
      {
        timeSec: 33,
        label: '3. VisItor ZVort + dBZ Layering',
        caption: 'Layer Contour(zvort) @ 0.015 s^-1 inside Volume(dbz) using the Orf Flame color table.',
        scene: 'visitor',
      },
    ],
    comments: [
      {
        author: '@Moore2013_Sim',
        timeAgo: '2 days ago',
        text: 'Combining ZVort 0.015 contour with ThreeSlice in VisItor makes the tornadic debris/vortex column pop right on the surface slice.',
        likes: 276,
      },
    ],
  },
  {
    id: 'sharppy-sounding-vid',
    url: 'https://stormtube.tv/watch?v=sharppy-sounding-vid',
    title: 'Converting SHARPpy & StormCord Soundings to CM1 input_sounding',
    channel: 'Hodograph Lab',
    subscribers: '39K subscribers',
    views: '28K views',
    uploaded: '2 months ago',
    durationSec: 45,
    thumbnailSrc: thumbSkewtNamelist,
    thumbStyle: 'skewt',
    summary:
      'How to inspect CAPE, SRH, and wind shear on a Skew-T Log-P chart in SHARPvue, convert SHARPpy files to CM1 input_sounding, and replace the active run sounding.',
    keywords: [
      'sounding',
      'input_sounding',
      'sharppy',
      'sharpvue',
      'skew-t',
      'hodograph',
      'cape',
      'srh',
      'stormcord',
    ],
    accentColor: '#10b981',
    relatedApp: { label: 'Open SHARPvue', appId: 'sharpvue' },
    chapters: [
      {
        timeSec: 0,
        label: 'Download from StormCord',
        caption: 'Download community soundings into C:\\CM1\\cm1r21.1\\Downloads inside CM1 Emulator.',
        scene: 'sounding',
      },
      {
        timeSec: 15,
        label: 'Inspect Skew-T & Hodograph',
        caption: 'Check 0-3 km SRH, SBCAPE, and storm-relative winds in SHARPvue before running.',
        scene: 'sounding',
      },
      {
        timeSec: 30,
        label: 'Run & Visualize',
        caption: 'Replace run\\input_sounding, run .\\cm1.exe, and open output in VisItor 3D.',
        scene: 'visitor',
      },
    ],
    comments: [
      {
        author: '@DrylineChase',
        timeAgo: '3 weeks ago',
        text: 'The Moore 2013 and El Reno setups in StormCord #historic-tornadoes are wild on the hodograph.',
        likes: 115,
      },
    ],
  },
  {
    id: 'bow-echo-derecho-vid',
    url: 'https://stormtube.tv/watch?v=bow-echo-derecho-vid',
    title: 'Modeling 220km Derechos & Bow Echoes with iinit=3 Cold-Pool Line Forcing',
    channel: 'Mesoscale Dynamics',
    subscribers: '54K subscribers',
    views: '36K views',
    uploaded: '2 weeks ago',
    durationSec: 45,
    thumbnailSrc: thumbDerechoRadar,
    thumbStyle: 'derecho',
    summary:
      'Learn why derechos need elongated 220km+ domains, unidirectional 0-3km shear hodographs, and cold-pool forcing (iinit=3) to develop realistic bookend vortices and rear-inflow jets.',
    keywords: [
      'derecho',
      'bow echo',
      'qlcs',
      'iinit=3',
      'cold pool',
      'rear inflow jet',
      'shear',
    ],
    accentColor: '#f97316',
    relatedApp: { label: 'Open NamelistPad', appId: 'editor' },
    chapters: [
      {
        timeSec: 0,
        label: '1. QLCS Line Trigger (iinit=3)',
        caption: 'Linear cool-pool line perturbation triggers an organized leading convective line.',
        scene: 'namelist',
      },
      {
        timeSec: 15,
        label: '2. Bowing Segment & RIJ Surge',
        caption: 'Rear-inflow jet accelerates the apex forward into a classic radar bow echo with bookend vortices.',
        scene: 'derecho',
      },
      {
        timeSec: 30,
        label: '3. Sampling Across the Gust Front',
        caption: 'Use VisItor Lineout to plot surface vinterp & dbz transects across the surging gust front.',
        scene: 'visitor',
      },
    ],
    comments: [
      {
        author: '@BowEcho_IA',
        timeAgo: '5 days ago',
        text: 'Toggling iinit=3 in NamelistPad + Iowa Derecho sounding produces an insane 65+ dBZ bowing line.',
        likes: 149,
      },
    ],
  },
  {
    id: 'namelist-guide-vid',
    url: 'https://stormtube.tv/watch?v=namelist-guide-vid',
    title: 'CM1 namelist.input Explained: Grid Spacing, dtl, ptype=5 & Bubbling (iinit=1)',
    channel: 'CloudModel Academy',
    subscribers: '62K subscribers',
    views: '41K views',
    uploaded: '1 month ago',
    durationSec: 45,
    thumbStyle: 'namelist',
    summary:
      'Learn how param1 (nx, ny, nz, dx, dy, dz), param2 (ptype microphysics, iinit warm bubble vs updraft nudging), and timax control storm morphology and run speed.',
    keywords: [
      'namelist',
      'namelist.input',
      'dx',
      'dtl',
      'ptype',
      'iinit',
      'timax',
      'grid',
      'cfl',
    ],
    accentColor: '#22d3ee',
    relatedApp: { label: 'Open NamelistPad', appId: 'editor' },
    chapters: [
      {
        timeSec: 0,
        label: 'Grid Geometry (param1)',
        caption: 'dx=500 m with nx=320, ny=320 gives a 160km domain so large supercell anvils stay clean.',
        scene: 'namelist',
      },
      {
        timeSec: 15,
        label: 'Microphysics & Init (param2)',
        caption: 'ptype=5 enables Morrison 2-moment ice+graupel; iinit=1 launches a warm thermal bubble.',
        scene: 'namelist',
      },
      {
        timeSec: 30,
        label: 'Testing in StormShell',
        caption: 'Always cd C:\\CM1\\cm1r21.1\\run before running .\\cm1.exe to monitor dt and wmax.',
        scene: 'shell',
      },
    ],
    comments: [
      {
        author: '@RadarEcho99',
        timeAgo: '6 days ago',
        text: 'Increasing nx/ny so domain >= 160 km completely stopped the anvil from wrapping across boundaries.',
        likes: 87,
      },
    ],
  },
  {
    id: 'visitor-3d-clouds-vid',
    url: 'https://stormtube.tv/watch?v=visitor-3d-clouds-vid',
    title: 'VisItor 3D Workflow: qc+qi Isosurface Clouds, SamBV/AWIPS Palettes & Lineouts',
    channel: 'Dr. Meso · AtmosLab',
    subscribers: '148K subscribers',
    views: '53K views',
    uploaded: '1 month ago',
    durationSec: 45,
    thumbStyle: 'visitor',
    summary:
      'Make publication-grade supercell renders using Contour (qc+qi at 0.12 g/kg), Pseudocolor XY Slice (vinterp), Volumetric dBZ radar, StormCord SamBV/AWIPS Color Tables, and Lineout transects.',
    keywords: [
      'visitor',
      'visit',
      'clouds',
      'qc',
      'qi',
      'qcqi',
      'dbz',
      'vinterp',
      'slice',
      'palette',
      'sambv',
      'awips',
      'color table',
    ],
    accentColor: '#a855f7',
    relatedApp: { label: 'Open VisItor 3D', appId: 'visitor' },
    chapters: [
      {
        timeSec: 0,
        label: 'Loading Simulated .nc Frames',
        caption: 'VisItor 3D starts empty. Load completed StormShell NetCDF outputs or open frames from File Explorer.',
        scene: 'visitor',
      },
      {
        timeSec: 15,
        label: 'Cloud Isosurface + Slice + ZVort',
        caption: 'Combine Contour (qc+qi) with an XY Slice of vinterp and a surface Contour(zvort) tube.',
        scene: 'visitor',
      },
      {
        timeSec: 30,
        label: 'SamBV & AWIPS Color Tables',
        caption: 'Load official NWS WSR-88D, AWIPS N0Q/SRM, or SamBV palettes directly from StormCord #color-palettes.',
        scene: 'visitor',
      },
    ],
    comments: [
      {
        author: '@Mesocyclone3D',
        timeAgo: '9 days ago',
        text: 'Applying the exact SamBV Base Velocity table from StormCord on the vinterp XY slice makes the couplet crystal clear!',
        likes: 204,
      },
    ],
  },
  {
    id: 'microphysics-ptype-vid',
    url: 'https://stormtube.tv/watch?v=microphysics-ptype-vid',
    title: 'Microphysics Benchmark: ptype=5 Morrison vs ptype=6 Thompson vs ptype=55 NSSL Hail',
    channel: 'Microphysics Weekly',
    subscribers: '29K subscribers',
    views: '22K views',
    uploaded: '3 weeks ago',
    durationSec: 45,
    thumbStyle: 'microphysics',
    summary:
      'Compare precipitation cores, cold-pool strength, and max hail reflectivity across CM1 microphysics schemes (Kessler warm rain, Morrison 2-moment, Thompson, and NSSL 2-moment).',
    keywords: [
      'microphysics',
      'ptype',
      'morrison',
      'thompson',
      'nssl',
      'kessler',
      'hail',
      'graupel',
    ],
    accentColor: '#ec4899',
    relatedApp: { label: 'Open NamelistPad', appId: 'editor' },
    chapters: [
      {
        timeSec: 0,
        label: 'ptype=5 Morrison vs ptype=6 Thompson',
        caption: 'Morrison excels in hail cores & anvil spread; Thompson produces realistic cold pools and bright-band stratiform shields.',
        scene: 'microphysics',
      },
      {
        timeSec: 22,
        label: 'ptype=55 NSSL Variable-Density Hail',
        caption: 'Use ptype=55 with high-CAPE Great Plains soundings for 72+ dBZ gorilla-hail supercells.',
        scene: 'microphysics',
      },
    ],
    comments: [
      {
        author: '@HailCore70dBZ',
        timeAgo: '11 days ago',
        text: 'Switched to ptype=55 on the Wichita Falls sounding and saw a gorgeous BWER + 74 dBZ spike.',
        likes: 73,
      },
    ],
  },
  {
    id: 'cfl-dtl-stability-vid',
    url: 'https://stormtube.tv/watch?v=cfl-dtl-stability-vid',
    title: 'Fixing CFL & NaN Blowups in CM1: Tuning dtl, adapt_dt & Vertical Stretched Grid',
    channel: 'HPC Atmos Debugging',
    subscribers: '45K subscribers',
    views: '31K views',
    uploaded: '1 month ago',
    durationSec: 40,
    thumbStyle: 'les',
    summary:
      'Prevent acoustic and vertical CFL blowups during violent updrafts (>55 m/s) or tight 150m–250m grid spacing by choosing safe dtl, adaptive timestepping, and checking live metrics in Task Manager.',
    keywords: [
      'cfl',
      'nan',
      'blowup',
      'dtl',
      'adapt_dt',
      'stability',
      'task manager',
      'mpi',
    ],
    accentColor: '#eab308',
    relatedApp: { label: 'Open Task Manager', appId: 'sysmon' },
    chapters: [
      {
        timeSec: 0,
        label: '1. Calculating Safe dtl for dx',
        caption: 'Rule of thumb: keep dtl <= dx / 200 (e.g., dx=250m -> dtl=1.0s to 1.25s).',
        scene: 'les',
      },
      {
        timeSec: 20,
        label: '2. Monitoring MPI Ranks & Memory',
        caption: 'Track live MPI rank load, frame throughput, and abort unstable runs safely via Task Manager.',
        scene: 'shell',
      },
    ],
    comments: [
      {
        author: '@ClusterAdmin',
        timeAgo: '18 days ago',
        text: 'Checking the CFL ratio formula saved my 200m tornado run from blowing up at t=2400s.',
        likes: 96,
      },
    ],
  },
];

export const WEB_ARTICLES: WebArticle[] = [
  {
    id: 'cm1-quickstart-docs',
    url: 'https://cm1-docs.atmoslab.org/r21/quickstart',
    domain: 'cm1-docs.atmoslab.org',
    siteName: 'CM1r21.1 Official Reference',
    title: 'CM1r21.1 Quickstart: Directory Layout, namelist.input & Running cm1.exe',
    snippet:
      'How to configure run\\namelist.input, place input_sounding in the run folder, cd into C:\\CM1\\cm1r21.1\\run, and launch .\\cm1.exe.',
    category: 'docs',
    keywords: [
      'quickstart',
      'how to run',
      'run',
      'cm1',
      'cm1.exe',
      'cd',
      'namelist',
      'directory',
      'powershell',
      'stormshell',
    ],
    updated: 'CM1r21.1 Guide',
    quickAction: { label: 'Open StormShell', appId: 'shell' },
    sections: [
      {
        heading: '1. Required Run Directory',
        body: 'CM1 expects namelist.input and input_sounding inside the same run directory as the compiled binary (cm1.exe). Always change into C:\\CM1\\cm1r21.1\\run before executing.',
        code: 'cd C:\\CM1\\cm1r21.1\\run\n.\\cm1.exe',
      },
      {
        heading: '2. Continuous NetCDF Streaming & Stopping Cleanly',
        body: 'StormShell streams cm1out_000001.nc, cm1out_000002.nc, and beyond continuously until you stop the run with Ctrl+C, "stop", or Task Manager -> End Sim. Every written frame remains available for VisItor 3D.',
        code: 'mpirun -np 8 .\\cm1.exe\n# Press Ctrl+C or type "stop" to halt at any frame',
      },
      {
        heading: '3. Explicit Loading into VisItor 3D',
        body: 'VisItor 3D starts empty by design so you choose when to load completed simulation outputs via File -> Load Simulated Outputs or File Explorer (run\\cm1out\\).',
      },
    ],
  },
  {
    id: 'namelist-reference',
    url: 'https://cm1-docs.atmoslab.org/r21/namelist-input',
    domain: 'cm1-docs.atmoslab.org',
    siteName: 'CM1r21.1 Official Reference',
    title: 'namelist.input Parameter Reference (param0, param1, param2, param9)',
    snippet:
      'Complete breakdown of nx, ny, nz, dx, dy, dz, dtl, timax, ptype (microphysics), iinit (thermal bubble / updraft), and NetCDF output frequency tapfrq.',
    category: 'docs',
    keywords: [
      'namelist',
      'namelist.input',
      'param1',
      'param2',
      'nx',
      'ny',
      'nz',
      'dx',
      'dtl',
      'ptype',
      'iinit',
      'timax',
      'tapfrq',
    ],
    updated: 'Namelist Spec',
    quickAction: { label: 'Edit in NamelistPad', appId: 'editor' },
    sections: [
      {
        heading: '&param1 — Large Domain Grid & Time Control',
        body: 'Controls domain dimensions (nx, ny, nz), grid spacing in meters (dx, dy, dz), large time step (dtl in seconds), and NetCDF output interval (tapfrq). Keep horizontal domain extent >= 160 km (e.g., nx=320, dx=500m) so mature supercell anvils never touch lateral boundaries.',
        code: '&param1\n nx = 320, ny = 320, nz = 56,\n dx = 500.0, dy = 500.0, dz = 350.0,\n dtl = 2.0, timax = 7200.0, tapfrq = 120.0,\n/',
      },
      {
        heading: '&param2 — Microphysics & Storm Initialization',
        body: 'ptype selects microphysics: 1 = Kessler warm rain, 2 = NASA-Goddard LFO, 5 = Morrison 2-moment, 6 = Thompson, 55 = NSSL 2-moment. iinit selects convective trigger: 1 = warm bubble, 3 = cool pool (QLCS/derecho), 12 = updraft nudging.',
        code: '&param2\n ptype = 5,\n iinit = 1,\n bbc = 1, tbc = 1,\n/',
      },
      {
        heading: '&param9 — NetCDF Output Variables',
        body: 'Set output_format = 2 for NetCDF output and enable output_qc, output_qi, output_dbz, output_vort, and output_u/v/winterp = 1 for VisItor 3D.',
      },
    ],
  },
  {
    id: 'sounding-sharppy-guide',
    url: 'https://mesolab.edu/guides/cm1-input-sounding',
    domain: 'mesolab.edu',
    siteName: 'MesoLab Sounding Wiki',
    title: 'CM1 input_sounding & SHARPpy Observed Format Explained',
    snippet:
      'Header line (psfc mb, theta_sfc K, qv_sfc g/kg) followed by height (m), potential temperature (K), mixing ratio (g/kg), u (m/s), and v (m/s).',
    category: 'guide',
    keywords: [
      'sounding',
      'input_sounding',
      'sharppy',
      'sharpvue',
      'theta',
      'mixing ratio',
      'cape',
      'srh',
      'format',
    ],
    updated: 'Sounding Format',
    quickAction: { label: 'Open SHARPvue', appId: 'sharpvue' },
    sections: [
      {
        heading: 'CM1 input_sounding Structure',
        body: 'Line 1 defines surface pressure (hPa/mb), surface potential temperature (K), and surface water vapor mixing ratio (g/kg). Subsequent lines list altitude above ground (m), theta (K), qv (g/kg), u-wind (m/s), and v-wind (m/s).',
        code: '1000.0   300.0   14.5\n  100.0  300.1   14.3   6.5   9.2\n  500.0  300.8   13.8  11.0  12.4',
      },
      {
        heading: 'Converting SHARPpy & Using StormCord',
        body: 'Download community soundings from StormCord into C:\\CM1\\cm1r21.1\\Downloads, inspect the Skew-T & Hodograph in SHARPvue, and click Replace Current Sounding to apply it to run\\input_sounding.',
      },
    ],
  },
  {
    id: 'stormoverflow-cd-error',
    url: 'https://stormoverflow.dev/questions/cm1-not-in-users-directory',
    domain: 'stormoverflow.dev',
    siteName: 'StormOverflow Q&A',
    title: 'Error: cm1.exe is not in C:\\Users\\Researcher — Solved',
    snippet:
      'Why PowerShell / StormShell blocks .\\cm1.exe until you run cd C:\\CM1\\cm1r21.1\\run first.',
    category: 'qa',
    keywords: [
      'error',
      'cm1.exe',
      'not in',
      'cd',
      'path',
      'powershell',
      'stormshell',
      'users',
      'researcher',
    ],
    updated: 'Accepted Answer',
    quickAction: { label: 'Open StormShell', appId: 'shell' },
    sections: [
      {
        heading: 'Question',
        body: 'I opened StormShell and typed .\\cm1.exe right away, and it told me cm1.exe is not in C:\\Users\\Researcher. How do I run the simulation?',
      },
      {
        heading: 'Accepted Answer (49 votes)',
        body: 'StormShell opens in your home folder (C:\\Users\\Researcher), just like a fresh Windows PowerShell terminal. Change directory into the CM1 run folder first, then execute the binary:',
        code: 'cd C:\\CM1\\cm1r21.1\\run\n.\\cm1.exe',
      },
    ],
  },
  {
    id: 'visitor-3d-guide',
    url: 'https://visitor-viz.org/manual/cm1-clouds-and-slices',
    domain: 'visitor-viz.org',
    siteName: 'VisItor 3D Documentation',
    title: 'Visualizing CM1 NetCDF Files: qc+qi Clouds, ZVort Contours & Operators',
    snippet:
      'How to layer Contour (qc+qi) clouds, ground-touching Contour (zvort) vortex tubes, ThreeSlice, Isovolume, and Lineout transects in VisItor 3D.',
    category: 'guide',
    keywords: [
      'visitor',
      'visit',
      'nc',
      'netcdf',
      'qc',
      'qi',
      'qcqi',
      'clouds',
      'dbz',
      'vinterp',
      'zvort',
      'threeslice',
      'isovolume',
      'lineout',
    ],
    updated: 'Visualization Guide',
    quickAction: { label: 'Open VisItor 3D', appId: 'visitor' },
    sections: [
      {
        heading: 'Opening NetCDF Data',
        body: 'VisItor 3D starts with no active database loaded. Run a simulation in StormShell and click Load Sim Outputs inside VisItor 3D, or open any .nc file from File Explorer (run\\cm1out\\).',
      },
      {
        heading: 'Classic Supercell + Tornado Render Recipe',
        body: '1) Contour of qc+qi around 0.12 g/kg for sunlit anvil & wall-cloud geometry. 2) Pseudocolor of vinterp with Slice XY near z=0.04. 3) Contour of zvort @ 0.015 s^-1 so tornadic surface spin lights up inside the hook echo. 4) Use Query -> Snap Slices to Max ZVort or Lineout for cross-section plots.',
      },
    ],
  },
  {
    id: 'nws-radar-palettes-spec',
    url: 'https://nws-radar.atmoslab.org/specs/wsr88d-awips-sambv-palettes',
    domain: 'nws-radar.atmoslab.org',
    siteName: 'NWS Radar & Color Table Spec',
    title: 'Real-World Meteorological Color Tables: NWS WSR-88D, AWIPS N0Q/SRM & SamBV',
    snippet:
      'Exact RGB/Hex stop definitions for WSR-88D Base Reflectivity, AWIPS-II N0Q & SRM, RadarScope, RadarOmega, GOES-16 IR, and Wx Tools SamBV (±200 MPH).',
    category: 'docs',
    keywords: [
      'palette',
      'color table',
      'nws',
      'wsr-88d',
      'awips',
      'n0q',
      'srm',
      'sambv',
      'radarscope',
      'radaromega',
      'goes',
    ],
    updated: 'Radar Color Spec',
    quickAction: { label: 'Open StormCord #color-palettes', appId: 'discord' },
    sections: [
      {
        heading: 'Base Reflectivity Standards (NWS Level-II & AWIPS N0Q)',
        body: 'Standard NWS WSR-88D Level-II reflectivity places sub-20 dBZ echoes in cyan (#04E9E7) to blue (#0300F4), moderate rain (20–40 dBZ) in green (#02FD02 to #008E00), heavy cores (45–55 dBZ) in yellow-orange (#FDF802 -> #FD9500), and severe hail cores (55–75 dBZ) in crimson (#FD0000), magenta (#F800FD), and white (#FFFFFF).',
      },
      {
        heading: 'Gate-to-Gate Velocity (SamBV ±200 MPH & AWIPS SRM)',
        body: 'Wx Tools SamBV Base Velocity spans -200 to +200 MPH (-89 to +89 m/s) with extreme inbound pink/purple/cyan (#FF14B4 -> #2FD7E1 -> #21FD32), muted neutral zero-gate (#6A7D69/#826A78), and outbound crimson/peach/dark maroon (#F20106 -> #FF9756 -> #2D0000). Load any of them directly from StormCord #color-palettes.',
      },
    ],
  },
  {
    id: 'microphysics-schemes-guide',
    url: 'https://cm1-docs.atmoslab.org/r21/microphysics-ptype',
    domain: 'cm1-docs.atmoslab.org',
    siteName: 'CM1r21.1 Official Reference',
    title: 'Choosing ptype Microphysics in CM1: Kessler, Morrison, Thompson & NSSL',
    snippet:
      'How ptype=1, 2, 5, 6, and 55 change hail core reflectivity (dbz), cold-pool strength, and supercell anvil extent.',
    category: 'guide',
    keywords: [
      'ptype',
      'microphysics',
      'morrison',
      'thompson',
      'nssl',
      'kessler',
      'hail',
      'graupel',
      'dbz',
    ],
    updated: 'Physics Guide',
    quickAction: { label: 'Edit ptype in NamelistPad', appId: 'editor' },
    sections: [
      {
        heading: 'Recommended ptype Matrix',
        body: 'ptype=5 (Morrison 2-moment) is the default balanced workhorse for classic & tornadic supercells. ptype=6 (Thompson) yields crisp stratiform anvils and realistic forward-flank cold pools. ptype=55 (NSSL 2-moment) adds variable hail/graupel density for 70+ dBZ hailstorms.',
        code: '&param2\n ptype = 5,   ! 1=Kessler, 5=Morrison, 6=Thompson, 55=NSSL\n/',
      },
      {
        heading: 'Visualizing Hydrometeors',
        body: 'In VisItor 3D, combine qc+qi for cloud/anvil volume and dbz (with NWS WSR-88D or RadarOmega palette) to compare precipitation cores.',
      },
    ],
  },
  {
    id: 'tornado-les-domain-guide',
    url: 'https://les-dynamics.edu/cm1/tornado-stretched-grid',
    domain: 'les-dynamics.edu',
    siteName: 'LES Vortex Dynamics',
    title: 'Designing 175m–250m Tornado LES Grids Without Boundary Flooding',
    snippet:
      'Best practices for setting large horizontal domains (>=160 km), stretched vertical grids, and ground-level ZVort output in tornadic CM1 simulations.',
    category: 'guide',
    keywords: [
      'tornado',
      'les',
      'domain',
      'flood',
      'stretched',
      'zvort',
      'boundary',
      'resolution',
      'moore',
      'el reno',
    ],
    updated: 'LES Guide',
    quickAction: { label: 'Browse Setups in StormCord', appId: 'discord' },
    sections: [
      {
        heading: 'Preventing Domain Flooding',
        body: 'Small 40–60 km domains quickly cause the spreading anvil and RFD gust front to collide with lateral boundaries. Use >= 160–240 km domains (for example, nx=640, ny=640 at dx=250m) so the full hook echo, forward-flank core, and anvil remain cleanly isolated.',
      },
      {
        heading: 'Resolving Ground-Contact ZVort',
        body: 'In VisItor 3D, add a Contour plot for zvort (0.015 s^-1) and inspect surface slices around z <= 250 m to see concentrated tornadic spin anchoring right beneath the hook tip.',
      },
    ],
  },
  {
    id: 'stormoverflow-cfl-nan',
    url: 'https://stormoverflow.dev/questions/cfl-nan-velocity-blowup',
    domain: 'stormoverflow.dev',
    siteName: 'StormOverflow Q&A',
    title: 'CM1 Solver Blowup: Fixing High CFL & NaN in Strong Updraft Runs',
    snippet:
      'How to compute a stable dtl from dx and peak updraft velocity wmax so 5,000+ J/kg CAPE soundings integrate cleanly without NaNs.',
    category: 'qa',
    keywords: [
      'cfl',
      'nan',
      'blowup',
      'dtl',
      'crash',
      'unstable',
      'adapt_dt',
      'dx',
    ],
    updated: 'Accepted Answer',
    quickAction: { label: 'Monitor in Task Manager', appId: 'sysmon' },
    sections: [
      {
        heading: 'Question',
        body: 'When I drop dx from 500 m down to 200 m on a high-CAPE sounding (4500+ J/kg), my run slows down or hits CFL warnings. What dtl should I use?',
      },
      {
        heading: 'Accepted Answer (63 votes)',
        body: 'Check the Courant number: CFL = (u_max * dtl) / dx. At dx=200m with a 55 m/s jet or updraft, dtl=2.0s violates stability. Reduce dtl to 1.0s (or 0.75s for 150m LES) inside NamelistPad, or monitor live rank load in Task Manager.',
        code: '&param1\n dx = 200.0, dy = 200.0, dz = 200.0,\n dtl = 1.0,\n/',
      },
    ],
  },
  {
    id: 'stormcord-mpi-workflow',
    url: 'https://cm1-docs.atmoslab.org/r21/stormcord-mpi-tuning',
    domain: 'cm1-docs.atmoslab.org',
    siteName: 'CM1r21.1 Official Reference',
    title: 'Workstation MPI Tuning, LabNotes & StormCord AI Assistant Guide',
    snippet:
      'Optimize Intel ifx / gfortran MPI rank counts in NamelistPad, ask StormCord AI peers in #general, and snapshot runs into LabNotes.',
    category: 'docs',
    keywords: [
      'mpi',
      'ifx',
      'gfortran',
      'nvfortran',
      'stormcord',
      'labnotes',
      'task manager',
      'performance',
      'netcdf4',
    ],
    updated: 'Workstation Guide',
    quickAction: { label: 'Open Task Manager', appId: 'sysmon' },
    sections: [
      {
        heading: 'Compiler & MPI Profile',
        body: 'Open NamelistPad -> cm1.exe (Binary) or Task Manager -> MPI & Build to adjust MPI ranks (up to 64), OpenMP threads, and NetCDF4 compression.',
      },
      {
        heading: 'Research Collaboration',
        body: 'Chat live in any StormCord #general channel for feedback calibrated to your active sounding and namelist, and click Log Run in LabNotes to save snapshots of your active configuration.',
      },
    ],
  },
];
