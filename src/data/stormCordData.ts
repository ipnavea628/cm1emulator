import type { StormCordChannel, StormCordMessage, StormCordServer } from '../types/os';

export const STORMCORD_SERVERS: StormCordServer[] = [
  { id: 'srv_stormlab', name: 'StormLab CM1 Community', initials: 'SL', accent: '#5865F2', icon: 'stormlab' },
  { id: 'srv_les', name: 'Vortex LES & Tornadoes', initials: 'VL', accent: '#f59e0b', icon: 'vortex' },
  { id: 'srv_obs', name: 'Sounding & SHARPpy Vault', initials: 'SV', accent: '#8b5cf6', icon: 'sounding' },
  { id: 'srv_simvids', name: 'CM1 Sim Vids & Renders', initials: 'MV', accent: '#ef4444', icon: 'simvids' },
];

export const STORMCORD_CHANNELS: StormCordChannel[] = [
  {
    id: 'ch_chat_general',
    serverId: 'srv_stormlab',
    name: 'general',
    topic: 'Live chat with CM1 modelers — ask setup questions, discuss SAMBV/AWIPS palettes & VisItor renders',
    isChatChannel: true,
  },
  {
    id: 'ch_supercells',
    serverId: 'srv_stormlab',
    name: 'classic-supercells',
    topic: 'Share CM1 namelist.input + input_sounding presets for wide-domain classic & tornadic supercells',
  },
  {
    id: 'ch_hplp',
    serverId: 'srv_stormlab',
    name: 'hp-and-lp-storms',
    topic: 'High-Precipitation (HP) & Low-Precipitation (LP) dryline variants',
  },
  {
    id: 'ch_qlcs',
    serverId: 'srv_stormlab',
    name: 'qlcs-squall-lines',
    topic: 'Linear thermal forcing (iinit=3), bow echoes, derechos & cold pools',
  },
  {
    id: 'ch_extremes',
    serverId: 'srv_stormlab',
    name: 'microburst-and-tropical',
    topic: 'Inverted-V downbursts, tropical rainbands, elevated hailers & benchmarks',
  },
  {
    id: 'ch_general',
    serverId: 'srv_stormlab',
    name: 'shared-setups',
    topic: 'Drop your custom namelists, discuss timestep CFL & post-process in VisItor 3D',
  },
  {
    id: 'ch_palettes',
    serverId: 'srv_stormlab',
    name: 'color-palettes',
    topic: 'Download real-world SAMBV, AWIPS, NWS, RadarScope & LLNL VisIt color palettes for VisItor 3D',
  },
  {
    id: 'ch_les_general',
    serverId: 'srv_les',
    name: 'general',
    topic: 'General chat for tornado LES dynamics, zvort contour thresholds & surface boundary-layer setups',
    isChatChannel: true,
  },
  {
    id: 'ch_les_vortex',
    serverId: 'srv_les',
    name: 'high-res-les-100m',
    topic: 'Sub-250m stretched-Z supercell LES & Bridge Creek / El Reno wide-domain configs',
  },
  {
    id: 'ch_obs_general',
    serverId: 'srv_obs',
    name: 'general',
    topic: 'Chat about RAOB soundings, hodographs, STP/SRH thresholds & SHARPvue conversions',
    isChatChannel: true,
  },
  {
    id: 'ch_sharppy',
    serverId: 'srv_obs',
    name: 'sharppy-raob-archive',
    topic: 'Verified SHARPpy %RAW% & CM1 input_sounding files from historical events',
  },
  {
    id: 'ch_vids_general',
    serverId: 'srv_simvids',
    name: 'general',
    topic: 'General CM1 video showcase chat — share frame tips, VisItor presets & radar hook timelapses',
    isChatChannel: true,
  },
  {
    id: 'ch_vids_supercell',
    serverId: 'srv_simvids',
    name: 'supercell-timelapses',
    topic: 'Full 3D CM1 supercell evolution clips rendered in VisItor 3D (qc+qi, dBZ & surface slice)',
    isVideoChannel: true,
  },
  {
    id: 'ch_vids_tornado',
    serverId: 'srv_simvids',
    name: 'tornado-vortex-clips',
    topic: 'High-resolution ZVort contour & vortex core spin-up simulation videos',
    isVideoChannel: true,
  },
  {
    id: 'ch_vids_chat',
    serverId: 'srv_simvids',
    name: 'render-discussion',
    topic: 'Chat about VisItor camera angles, transfer functions, FPS & CM1 sim video editing',
    isChatChannel: true,
  },
];

function makeNamelist(opts: {
  title: string;
  nx: number;
  ny: number;
  nz: number;
  dx: number;
  timax: number;
  tapfrq: number;
  iinit: number;
  ptype: number;
  pertTheta: number;
  radX: number;
  radZ: number;
  ztop: number;
  dzBot: number;
  dzTop: number;
  umove?: number;
  vmove?: number;
}) {
  return `! CM1r21.1 - ${opts.title}
 &param0
   nx           = ${opts.nx},
   ny           = ${opts.ny},
   nz           = ${opts.nz},
   ppnode       = 8,
 /

 &param1
   dx           = ${opts.dx}.0,
   dy           = ${opts.dx}.0,
   dz           = ${Math.round((opts.dzBot + opts.dzTop) * 0.5)}.0,
   dtl          = ${opts.dx <= 250 ? '1.25' : '2.25'},
   timax        = ${opts.timax}.0,
   tapfrq       = ${opts.tapfrq}.0,
   rstfrq       = -900.0,
   statfrq      = 60.0,
 /

 &param2
   cm1setup     = 2,
   testcase     = 0,
   adapt_dt     = 1,
   irst         = 0,
   isnd         = 5,
   iwnd         = 2,
   itern        = 0,
   iinit        = ${opts.iinit},
   imoist       = 1,
   ptype        = ${opts.ptype},
   coriolis     = 0,
   pert_theta   = ${opts.pertTheta.toFixed(2)},
   rad_x        = ${opts.radX}.0,
   rad_z        = ${opts.radZ}.0,
   umove        = ${(opts.umove ?? 0).toFixed(1)},
   vmove        = ${(opts.vmove ?? 0).toFixed(1)},
 /

 &param9
   output_format   = 2,
   output_filetype = 2,
   output_dbz      = 1,
   output_qc       = 1,
   output_qi       = 1,
   output_uinterp  = 1,
   output_vinterp  = 1,
   output_winterp  = 1,
   output_zvort    = 1,
 /

 &param11
   stretch_z    = 1,
   ztop         = ${opts.ztop}.0,
   str_bot      = 0.0,
   str_top      = ${Math.round(opts.ztop * 0.7)}.0,
   dz_bot       = ${opts.dzBot}.0,
   dz_top       = ${opts.dzTop}.0,
 /
`;
}

export const INITIAL_STORMCORD_MESSAGES: StormCordMessage[] = [
  // #general (interactive member chat)
  {
    id: 'msg_chat_1',
    channelId: 'ch_chat_general',
    author: 'kessler_kid',
    role: 'CM1 Maintainer',
    roleColor: '#38bdf8',
    avatarBg: '#0e7490',
    timestamp: 'Today at 13:50',
    body: 'Welcome to #general! Just bumped all shared community namelists up to 160–220 km domains so the anvil and cold pool have plenty of room without clipping the lateral walls.',
  },
  {
    id: 'msg_chat_2',
    channelId: 'ch_chat_general',
    author: 'meso_dylan',
    role: 'Storm Chaser',
    roleColor: '#34d399',
    avatarBg: '#047857',
    timestamp: 'Today at 13:54',
    body: 'Huge difference! Ran Moore EF5 for 35 .nc files in StormShell, stopped it cleanly, then loaded cm1out_000035.nc into VisItor 3D with the SAMBV Reflectivity palette — hook echo looked unreal.',
  },
  {
    id: 'msg_chat_3',
    channelId: 'ch_chat_general',
    author: 'vortex_les_pro',
    role: 'LES Admin',
    roleColor: '#f59e0b',
    avatarBg: '#92400e',
    timestamp: 'Today at 14:01',
    body: 'Tip for anyone rendering tornado cores: add a Contour -> zvort plot at 0.014 s^-1 with Clouds+ZVort preset, then drop in AWIPS SRM or SAMBV BV on the surface vinterp slice.',
  },
  {
    id: 'msg_chat_4',
    channelId: 'ch_chat_general',
    author: 'radar_nws_ops',
    role: 'Radar Analyst',
    roleColor: '#38bdf8',
    avatarBg: '#0369a1',
    timestamp: 'Today at 14:09',
    body: 'Check out the new CM1 Sim Vids server in the left rail too — some wild 60fps VisItor timelapse clips posted in #supercell-timelapses and #tornado-vortex-clips.',
  },

  // #classic-supercells
  {
    id: 'msg_moore',
    channelId: 'ch_supercells',
    author: 'kessler_kid',
    role: 'CM1 Maintainer',
    roleColor: '#38bdf8',
    avatarBg: '#0e7490',
    timestamp: 'Today at 14:12',
    body: 'Here is my tuned **2013 Moore, OK EF5** setup (`400m` dx, `180 km x 180 km` domain, Morrison 2-moment `ptype=5`, stretched-Z `120m -> 500m`). Gives a super clean lowered wall cloud + hook echo + spreading anvil without flooding the boundaries!',
    attachment: {
      id: 'att_moore_ef5',
      title: '2013 Moore OK EF5 Supercell (180km)',
      subtitle: 'CAPE ~3600 J/kg · 180×180×22 km Domain · dx=400m',
      tags: ['Supercell', '180km', '400m'],
      soundingFormat: 'cm1',
      namelistText: makeNamelist({
        title: '2013 Moore OK EF5 Classic Supercell (180km)',
        nx: 450,
        ny: 450,
        nz: 58,
        dx: 400,
        timax: 3600,
        tapfrq: 150,
        iinit: 1,
        ptype: 5,
        pertTheta: 2.4,
        radX: 4400,
        radZ: 1400,
        ztop: 22000,
        dzBot: 120,
        dzTop: 500,
      }),
      soundingText: `1000.00   301.80    16.80
      0.0    301.80    16.80     -4.50      6.50
    250.0    301.95    16.40     -1.20      9.80
    500.0    302.10    15.90      2.40     12.50
   1000.0    302.60    14.60      6.50     14.00
   1500.0    304.20    11.50     10.20     12.20
   2000.0    306.80     8.40     13.40      9.50
   3000.0    311.50     4.80     18.50      7.00
   4500.0    317.80     2.50     24.20      6.20
   6000.0    324.20     1.20     29.50      5.80
   8000.0    332.50     0.45     34.00      5.00
  10000.0    341.20     0.15     37.20      4.20
  12000.0    351.00     0.05     35.00      3.00
  14000.0    378.00     0.02     28.00      1.50
  18000.0    445.00     0.01     18.00      0.00`,
    },
  },
  {
    id: 'msg_wk82',
    channelId: 'ch_supercells',
    author: 'meso_dylan',
    role: 'Storm Chaser',
    roleColor: '#34d399',
    avatarBg: '#047857',
    timestamp: 'Today at 14:28',
    body: 'For anyone benchmarking `Contour` + `vinterp` slice in VisItor 3D, the classic **Weisman-Klemp (1982) Quarter-Circle Hodograph** never misses. Clean left/right splitting supercells.',
    attachment: {
      id: 'att_wk82',
      title: 'Weisman-Klemp (1982) Benchmark (200km)',
      subtitle: 'CAPE ~2400 J/kg · 200×200×22 km Domain · dx=500m',
      tags: ['Benchmark', '200km', '500m'],
      soundingFormat: 'cm1',
      namelistText: makeNamelist({
        title: 'Weisman-Klemp (1982) Splitting Supercell (200km)',
        nx: 400,
        ny: 400,
        nz: 56,
        dx: 500,
        timax: 3600,
        tapfrq: 180,
        iinit: 1,
        ptype: 2,
        pertTheta: 2.0,
        radX: 4800,
        radZ: 1500,
        ztop: 22000,
        dzBot: 160,
        dzTop: 540,
      }),
      soundingText: `1000.00   300.00    14.00
      0.0    300.00    14.00     -5.00      4.00
    500.0    300.40    13.60      0.00      8.00
   1000.0    301.20    12.80      5.50      9.20
   2000.0    304.50     9.20     12.00      8.00
   3500.0    311.00     4.50     18.00      4.50
   6000.0    321.50     1.50     23.50      2.50
   9000.0    333.00     0.35     26.00      1.50
  12000.0    346.50     0.08     25.00      0.50
  15000.0    392.00     0.02     18.00      0.00
  18000.0    455.00     0.01     12.00      0.00`,
    },
  },
  {
    id: 'msg_joplin',
    channelId: 'ch_supercells',
    author: 'ou_raob_bot',
    role: 'Sounding Bot',
    roleColor: '#a78bfa',
    avatarBg: '#5b21b6',
    timestamp: 'Today at 15:02',
    body: 'Uploaded **2011 Joplin, MO Tornadic Supercell** in SHARPpy `%RAW%` format + matching low-LCL CM1 namelist. Notice the 650 m LCL and huge 0–1 km SRH.',
    attachment: {
      id: 'att_joplin',
      title: '2011 Joplin MO Low-LCL Tornadic (182km)',
      subtitle: 'SHARPpy Format · 182×182×22 km Domain · ptype=6',
      tags: ['SHARPpy', '182km', 'ptype=6'],
      soundingFormat: 'sharppy',
      namelistText: makeNamelist({
        title: '2011 Joplin MO Tornadic Supercell (182km)',
        nx: 480,
        ny: 480,
        nz: 56,
        dx: 380,
        timax: 3000,
        tapfrq: 144,
        iinit: 1,
        ptype: 6,
        pertTheta: 2.2,
        radX: 4200,
        radZ: 1300,
        ztop: 22000,
        dzBot: 110,
        dzTop: 480,
      }),
      soundingText: `%TITLE%
 KSGF 2011-05-22 22Z Joplin MO Proxy
%RAW%
 988.0,  310.0,  26.8,  21.8, 165.0,  16.0
 950.0,  650.0,  23.4,  20.1, 180.0,  28.0
 900.0, 1110.0,  19.8,  17.4, 200.0,  36.0
 850.0, 1590.0,  17.2,  13.8, 220.0,  42.0
 700.0, 3190.0,   7.4,   0.5, 245.0,  52.0
 500.0, 5810.0, -13.2, -23.0, 255.0,  64.0
 300.0, 9490.0, -40.5, -52.0, 260.0,  78.0
 200.0,12180.0, -56.0, -68.0, 260.0,  72.0
 100.0,16400.0, -61.0, -75.0, 265.0,  34.0
%END%`,
    },
  },
  {
    id: 'msg_dayton',
    channelId: 'ch_supercells',
    author: 'shear_vector',
    role: 'Research Fellow',
    roleColor: '#fbbf24',
    avatarBg: '#92400e',
    timestamp: 'Today at 15:18',
    body: 'Also check out this **High-Plains Cyclic Supercell** (`umove=10.5, vmove=4.0`) and **2019 Dayton Rapid-Spinup** profile for strong 0–1 km directional veering.',
    attachment: {
      id: 'att_cyclic_hp_plains',
      title: 'High-Plains Cyclic Supercell (185km)',
      subtitle: '185×185×22 km Domain · Custom umove/vmove',
      tags: ['Cyclic', '185km', 'ptype=5'],
      soundingFormat: 'cm1',
      namelistText: makeNamelist({
        title: 'High-Plains Cyclic Supercell (185km)',
        nx: 440,
        ny: 440,
        nz: 56,
        dx: 420,
        timax: 3600,
        tapfrq: 160,
        iinit: 1,
        ptype: 5,
        pertTheta: 2.5,
        radX: 4500,
        radZ: 1400,
        ztop: 22000,
        dzBot: 130,
        dzTop: 500,
        umove: 10.5,
        vmove: 4.0,
      }),
      soundingText: `940.00   302.50    13.20
      0.0    302.50    13.20     -6.00      5.00
    400.0    302.80    12.60     -1.50     10.50
   1000.0    303.60    11.40      4.50     13.00
   2200.0    307.20     7.50     12.00     10.00
   4000.0    314.80     3.40     20.00      6.50
   6500.0    324.50     1.20     27.50      5.00
   9500.0    336.00     0.30     33.00      3.50
  13000.0    356.00     0.05     30.00      2.00
  17500.0    430.00     0.01     16.00      0.00`,
    },
  },

  // #hp-and-lp-storms
  {
    id: 'msg_hp',
    channelId: 'ch_hplp',
    author: 'graupel_king',
    role: 'Cloud Physicist',
    roleColor: '#f472b6',
    avatarBg: '#9d174d',
    timestamp: 'Today at 13:45',
    body: '**HP (High-Precipitation) Plains Supercell** — fat CAPE (`qv_sfc = 18.4 g/kg`) and saturated 700–500 hPa layer so the mesocyclone wraps in heavy `>62 dBZ` rain & hail!',
    attachment: {
      id: 'att_hp_supercell',
      title: 'HP (High-Precipitation) Supercell (189km)',
      subtitle: 'Deep Moisture qv=18.4 g/kg · 189×189×23 km Domain',
      tags: ['HP Supercell', '189km', '450m'],
      soundingFormat: 'cm1',
      namelistText: makeNamelist({
        title: 'HP Plains Supercell (189km)',
        nx: 420,
        ny: 420,
        nz: 58,
        dx: 450,
        timax: 3200,
        tapfrq: 150,
        iinit: 1,
        ptype: 5,
        pertTheta: 2.6,
        radX: 4600,
        radZ: 1500,
        ztop: 23000,
        dzBot: 140,
        dzTop: 520,
      }),
      soundingText: `1002.00   302.90    18.40
      0.0    302.90    18.40     -3.00      7.00
    400.0    303.10    17.80      1.50     11.50
   1000.0    303.80    16.20      6.50     13.50
   2000.0    306.80    12.00     12.50     10.50
   3800.0    313.50     6.50     19.00      7.50
   6000.0    322.80     2.80     25.00      5.50
   9000.0    334.50     0.80     29.00      4.00
  12500.0    351.00     0.12     27.00      2.50
  18000.0    440.00     0.01     15.00      0.00`,
    },
  },
  {
    id: 'msg_lp',
    channelId: 'ch_hplp',
    author: 'dryline_chaser',
    role: 'Field Obs',
    roleColor: '#fb923c',
    avatarBg: '#9a3412',
    timestamp: 'Today at 14:55',
    body: '**West Texas LP (Low-Precipitation) Dryline Supercell**: deep well-mixed boundary layer (`z=0..2.2km` nearly constant theta), high LCL (`~2.2 km`), sculpted skeletal updraft tower with almost zero precip in the hook.',
    attachment: {
      id: 'att_lp_dryline',
      title: 'West Texas LP Dryline Supercell (173km)',
      subtitle: 'High-LCL 2.2km · 173×173×22 km Domain · Barber-Pole Tower',
      tags: ['LP Supercell', '173km', '360m'],
      soundingFormat: 'cm1',
      namelistText: makeNamelist({
        title: 'West Texas LP Dryline Supercell (173km)',
        nx: 480,
        ny: 480,
        nz: 56,
        dx: 360,
        timax: 3000,
        tapfrq: 150,
        iinit: 1,
        ptype: 5,
        pertTheta: 2.8,
        radX: 4000,
        radZ: 1600,
        ztop: 22000,
        dzBot: 120,
        dzTop: 500,
      }),
      soundingText: `935.00   308.00    11.80
      0.0    308.00    11.80     -4.00      6.00
    800.0    308.10    11.40      1.00     11.00
   1800.0    308.30    10.80      7.50     12.50
   2500.0    310.20     8.20     13.00      9.50
   4500.0    317.00     3.00     22.00      6.00
   7000.0    326.50     0.80     30.00      4.50
  10000.0    338.00     0.20     35.00      3.00
  13500.0    360.00     0.03     30.00      1.50
  17500.0    432.00     0.01     18.00      0.00`,
    },
  },
  {
    id: 'msg_minisup',
    channelId: 'ch_hplp',
    author: 'kessler_kid',
    role: 'CM1 Maintainer',
    roleColor: '#38bdf8',
    avatarBg: '#0e7490',
    timestamp: 'Today at 15:32',
    body: '**Cool-Season Mini-Supercell (HSLC)**: low tropopause (`ztop=12km`), ~950 J/kg CAPE, huge 0–1 km shear. Runs super fast because the storm top stays compact!',
    attachment: {
      id: 'att_mini_hslc',
      title: 'Cool-Season HSLC Mini-Supercell (160km)',
      subtitle: '160×160×16 km Domain · Low-CAPE High-Shear · dx=250m',
      tags: ['HSLC', '160km', '250m'],
      soundingFormat: 'cm1',
      namelistText: makeNamelist({
        title: 'Cool-Season Mini-Supercell (160km)',
        nx: 640,
        ny: 640,
        nz: 50,
        dx: 250,
        timax: 2400,
        tapfrq: 120,
        iinit: 1,
        ptype: 5,
        pertTheta: 1.9,
        radX: 3400,
        radZ: 1100,
        ztop: 16000,
        dzBot: 90,
        dzTop: 380,
      }),
      soundingText: `1005.00   294.00    11.50
      0.0    294.00    11.50     -3.00      8.00
    400.0    294.40    11.00      4.00     14.00
   1000.0    296.00     9.50     12.00     16.00
   2500.0    302.50     5.00     20.00     11.00
   4500.0    311.50     1.80     27.00      7.00
   7000.0    323.00     0.40     32.00      5.00
   9500.0    336.00     0.08     34.00      3.00
  12000.0    368.00     0.01     26.00      1.00`,
    },
  },

  // #qlcs-squall-lines
  {
    id: 'msg_derecho',
    channelId: 'ch_qlcs',
    author: 'bow_echo_99',
    role: 'Mesoscale Lead',
    roleColor: '#22d3ee',
    avatarBg: '#155e75',
    timestamp: 'Today at 12:40',
    body: '**Midwest Derecho / Bow Echo (`iinit = 3` Linear Forcing)**: uses a Y-oriented thermal line with intense 0–3 km normal shear (`26 m/s`) so the convective line surges forward with a sharp rear-inflow jet!',
    attachment: {
      id: 'att_derecho_qlcs',
      title: 'Midwest Derecho / Bow Echo (220km)',
      subtitle: 'Line Initiation · 220×220×22 km Domain · dx=500m',
      tags: ['QLCS', '220km', 'Bow Echo'],
      soundingFormat: 'cm1',
      namelistText: makeNamelist({
        title: 'Midwest Derecho Bow Echo QLCS (220km)',
        nx: 440,
        ny: 440,
        nz: 54,
        dx: 500,
        timax: 3600,
        tapfrq: 150,
        iinit: 3,
        ptype: 5,
        pertTheta: 2.4,
        radX: 4400,
        radZ: 1400,
        ztop: 22000,
        dzBot: 150,
        dzTop: 520,
      }),
      soundingText: `1002.00   301.80    15.60
      0.0    301.80    15.60     -4.00      2.00
    500.0    302.10    14.90      7.50      6.50
   1200.0    303.20    12.50     17.50      7.00
   2500.0    306.50     7.20     23.50      5.00
   5000.0    316.00     2.20     26.00      3.00
   8000.0    329.50     0.50     28.00      2.00
  11500.0    344.00     0.08     25.00      1.00
  14500.0    385.00     0.02     18.00      0.00
  18000.0    450.00     0.01     12.00      0.00`,
    },
  },
  {
    id: 'msg_multicell',
    channelId: 'ch_qlcs',
    author: 'convection_ops',
    role: 'NWP Engineer',
    roleColor: '#4ade80',
    avatarBg: '#166534',
    timestamp: 'Today at 13:15',
    body: '**Multi-Cell Cluster (`iinit = 4`)** + **Cold Pool Density Current (`iinit = 2`)** — test multicell merger dynamics vs surface outflow triggering!',
    attachment: {
      id: 'att_multicell_cluster',
      title: 'Multi-Cell Convective Cluster (180km)',
      subtitle: '3 Perturbation Bubbles · 180×180×21 km Domain · dx=450m',
      tags: ['Multicell', '180km', '450m'],
      soundingFormat: 'cm1',
      namelistText: makeNamelist({
        title: 'Multi-Cell Convective Cluster (180km)',
        nx: 400,
        ny: 400,
        nz: 52,
        dx: 450,
        timax: 2800,
        tapfrq: 135,
        iinit: 4,
        ptype: 2,
        pertTheta: 2.2,
        radX: 4000,
        radZ: 1300,
        ztop: 21000,
        dzBot: 140,
        dzTop: 500,
      }),
      soundingText: `1004.00   300.80    14.50
      0.0    300.80    14.50     -2.00      2.00
    600.0    301.20    13.80      3.00      4.50
   1500.0    303.20    10.50      8.00      5.00
   3500.0    310.50     4.80     13.50      3.50
   6500.0    322.00     1.40     18.00      2.00
  10000.0    337.00     0.25     20.00      1.00
  13500.0    365.00     0.04     15.00      0.00
  17000.0    425.00     0.01     10.00      0.00`,
    },
  },

  // #microburst-and-tropical
  {
    id: 'msg_microburst',
    channelId: 'ch_extremes',
    author: 'downburst_lab',
    role: 'Microscale',
    roleColor: '#f87171',
    avatarBg: '#991b1b',
    timestamp: 'Today at 11:20',
    body: '**Dry Microburst / Inverted-V Sounding**: huge sub-cloud dry adiabatic layer (`z=0..3.5km`, low `qv = 6.2 g/kg`) under moist mid-levels! Rain evaporates rapidly below cloud base and produces a ferocious `w < -20 m/s` surface splashout.',
    attachment: {
      id: 'att_dry_microburst',
      title: 'Dry Microburst Inverted-V (168km)',
      subtitle: 'High-Base 3.4km · 168×168×21 km Domain · dx=300m',
      tags: ['Microburst', '168km', '300m'],
      soundingFormat: 'cm1',
      namelistText: makeNamelist({
        title: 'Dry Microburst Inverted-V (168km)',
        nx: 560,
        ny: 560,
        nz: 52,
        dx: 300,
        timax: 2400,
        tapfrq: 120,
        iinit: 1,
        ptype: 5,
        pertTheta: 2.9,
        radX: 3600,
        radZ: 1500,
        ztop: 21000,
        dzBot: 100,
        dzTop: 460,
      }),
      soundingText: `900.00   312.00     6.20
      0.0    312.00     6.20      1.00      1.00
   1500.0    312.10     6.10      3.00      2.00
   3200.0    312.30     6.00      6.00      3.00
   4500.0    315.50     4.80      9.00      3.50
   7000.0    324.50     1.60     12.00      3.00
  10000.0    337.00     0.30     14.00      2.00
  13000.0    358.00     0.05     12.00      1.00
  16000.0    420.00     0.01      8.00      0.00`,
    },
  },
  {
    id: 'msg_tropical',
    channelId: 'ch_extremes',
    author: 'eyewall_ops',
    role: 'Tropical Sim',
    roleColor: '#2dd4bf',
    avatarBg: '#115e59',
    timestamp: 'Today at 12:05',
    body: '**Tropical Warm-Rain / Eyewall Rainband (`ptype=1` Kessler vs `ptype=5`)**: deep tropical moisture (`19.2 g/kg` at surface), weak vertical shear, massive warm-rain efficiency and tall anvil plume.',
    attachment: {
      id: 'att_tropical_rainband',
      title: 'Tropical Marine Rainband (180km)',
      subtitle: 'Deep Moisture 19.2 g/kg · 180×180×22.5 km Domain',
      tags: ['Tropical', '180km', '400m'],
      soundingFormat: 'cm1',
      namelistText: makeNamelist({
        title: 'Tropical Marine Rainband (180km)',
        nx: 450,
        ny: 450,
        nz: 54,
        dx: 400,
        timax: 3200,
        tapfrq: 140,
        iinit: 1,
        ptype: 1,
        pertTheta: 1.8,
        radX: 4200,
        radZ: 1400,
        ztop: 22500,
        dzBot: 130,
        dzTop: 500,
      }),
      soundingText: `1009.00   302.80    19.20
      0.0    302.80    19.20      2.00      1.50
    500.0    303.20    18.00      3.50      2.50
   1500.0    305.40    14.20      5.00      3.00
   3500.0    311.50     8.00      6.00      2.00
   6500.0    324.00     2.80      6.50      0.50
  10000.0    339.00     0.65      5.50     -1.50
  14000.0    360.00     0.08      3.00     -2.00
  18000.0    435.00     0.01      1.00      0.00`,
    },
  },
  {
    id: 'msg_nocturnal',
    channelId: 'ch_extremes',
    author: 'llj_nocturnal',
    role: 'Mesoscale Lead',
    roleColor: '#22d3ee',
    avatarBg: '#155e75',
    timestamp: 'Today at 15:44',
    body: '**Nocturnal Elevated Hailstorm**: shallow stable surface cold layer (`0..500m`) topped by a screaming 35 kt Low-Level Jet + steep EML lapse rates!',
    attachment: {
      id: 'att_nocturnal_elevated',
      title: 'Nocturnal Elevated Hailstorm (189km)',
      subtitle: 'Surface Inversion + Strong 1km LLJ · 189×189×21.5 km Domain',
      tags: ['Elevated', '189km', 'Hail'],
      soundingFormat: 'cm1',
      namelistText: makeNamelist({
        title: 'Nocturnal Elevated Hailstorm (189km)',
        nx: 420,
        ny: 420,
        nz: 54,
        dx: 450,
        timax: 3200,
        tapfrq: 150,
        iinit: 1,
        ptype: 6,
        pertTheta: 2.7,
        radX: 4400,
        radZ: 1500,
        ztop: 21500,
        dzBot: 130,
        dzTop: 500,
      }),
      soundingText: `1001.00   295.00    12.00
      0.0    295.00    12.00     -2.00      3.00
    500.0    300.50    14.80      2.00     16.00
   1200.0    303.00    13.50      9.50     18.50
   2500.0    307.20     8.40     16.00     12.00
   5000.0    317.80     2.50     24.00      6.50
   8000.0    330.00     0.60     30.00      4.00
  11500.0    345.00     0.10     32.00      2.00
  14500.0    382.00     0.02     24.00      0.50
  17500.0    442.00     0.01     15.00      0.00`,
    },
  },

  // #high-res-les-100m (Vortex LES server)
  {
    id: 'msg_elreno',
    channelId: 'ch_les_vortex',
    author: 'vortex_les_pro',
    role: 'LES Admin',
    roleColor: '#f59e0b',
    avatarBg: '#92400e',
    timestamp: 'Today at 13:10',
    body: '**2013 El Reno Extreme-CAPE Wedge (180m LES)**: massive `pert_theta = 3.0 K` wide bubble (`rad_x = 6500m`) + 5000 J/kg-class thermal instability and strong 0–1 km shear. Watch the updraft hit 45+ m/s!',
    attachment: {
      id: 'att_elreno_les',
      title: '2013 El Reno OK Extreme LES (176km)',
      subtitle: 'dx=220m · 176×176×23 km Wide Domain · dz_bot=80m',
      tags: ['LES 220m', '176km', 'El Reno'],
      soundingFormat: 'cm1',
      namelistText: makeNamelist({
        title: '2013 El Reno Extreme LES (176km)',
        nx: 800,
        ny: 800,
        nz: 60,
        dx: 220,
        timax: 2800,
        tapfrq: 120,
        iinit: 1,
        ptype: 5,
        pertTheta: 3.0,
        radX: 4500,
        radZ: 1500,
        ztop: 23000,
        dzBot: 80,
        dzTop: 480,
      }),
      soundingText: `996.00   303.60    18.20
      0.0    303.60    18.20     -5.00      7.50
    250.0    303.75    17.80      0.50     12.50
    600.0    304.00    17.00      6.50     15.50
   1200.0    304.80    14.50     11.50     14.00
   2500.0    308.50     8.00     18.00      9.50
   4500.0    317.20     2.80     25.50      7.00
   7000.0    328.00     0.90     32.00      5.50
  10000.0    340.50     0.20     36.50      4.00
  13500.0    368.00     0.03     30.00      2.00
  18000.0    448.00     0.01     18.00      0.00`,
    },
  },
  {
    id: 'msg_bridgecreek',
    channelId: 'ch_les_vortex',
    author: 'tornado_numerics',
    role: 'GPU Modeler',
    roleColor: '#38bdf8',
    avatarBg: '#0369a1',
    timestamp: 'Today at 14:40',
    body: '**1999 Bridge Creek–Moore 175m Wide-Domain LES (`157.5 km x 157.5 km`)**: sharp surface vorticity stretching with tight `rad_x=3600m` bubble and `dz_bot=65m` so the tornado core sits cleanly inside an expansive anvil domain.',
    attachment: {
      id: 'att_bridgecreek',
      title: '1999 Bridge Creek 175m LES (158km)',
      subtitle: 'dx=175m · 157.5×157.5×22 km Domain · dz_bot=65m',
      tags: ['LES 175m', '158km', 'Bridge Creek'],
      soundingFormat: 'cm1',
      namelistText: makeNamelist({
        title: '1999 Bridge Creek LES (158km)',
        nx: 900,
        ny: 900,
        nz: 60,
        dx: 175,
        timax: 2400,
        tapfrq: 108,
        iinit: 1,
        ptype: 6,
        pertTheta: 2.6,
        radX: 3600,
        radZ: 1300,
        ztop: 22000,
        dzBot: 65,
        dzTop: 460,
      }),
      soundingText: `998.00   302.40    17.40
      0.0    302.40    17.40     -5.50      7.00
    250.0    302.55    16.90      0.50     12.00
    600.0    302.85    16.00      6.00     15.00
   1200.0    303.60    13.80     11.00     13.50
   2500.0    307.40     7.80     17.50      9.00
   5000.0    318.20     2.30     26.00      6.50
   8000.0    330.80     0.55     33.50      5.00
  11500.0    346.00     0.09     35.00      3.00
  14500.0    384.00     0.02     26.00      1.50
  17500.0    445.00     0.01     16.00      0.00`,
    },
  },

  // #sharppy-raob-archive
  {
    id: 'msg_sharppy_oun',
    channelId: 'ch_sharppy',
    author: 'ou_raob_bot',
    role: 'Sounding Bot',
    roleColor: '#a78bfa',
    avatarBg: '#5b21b6',
    timestamp: 'Today at 10:15',
    body: 'Verified **OUN (Norman, OK) 18Z Special Sounding** in full SHARPpy `%TITLE% / %RAW% / %END%` syntax. Click **Inspect Sounding** to open it in SHARPvue or drop it straight into `cm1/run/input_sounding`!',
    attachment: {
      id: 'att_oun_sharppy',
      title: 'KOUN Norman OK 18Z Severe (180km)',
      subtitle: 'SHARPpy %RAW% Text · 180×180×22.5 km Domain',
      tags: ['SHARPpy', '180km', 'KOUN'],
      soundingFormat: 'sharppy',
      namelistText: makeNamelist({
        title: 'KOUN Norman 18Z Supercell (180km)',
        nx: 450,
        ny: 450,
        nz: 56,
        dx: 400,
        timax: 3200,
        tapfrq: 150,
        iinit: 1,
        ptype: 5,
        pertTheta: 2.4,
        radX: 4400,
        radZ: 1400,
        ztop: 22500,
        dzBot: 125,
        dzTop: 500,
      }),
      soundingText: `%TITLE%
 KOUN Norman OK 18Z Severe Supercell
%RAW%
 975.0,  360.0,  29.2,  21.4, 155.0,  18.0
 925.0,  810.0,  24.8,  19.5, 175.0,  30.0
 850.0, 1520.0,  20.6,  14.8, 200.0,  40.0
 700.0, 3140.0,   9.2,  -2.0, 235.0,  48.0
 500.0, 5780.0, -13.8, -25.0, 250.0,  62.0
 300.0, 9460.0, -40.2, -53.0, 258.0,  76.0
 200.0,12150.0, -56.4, -69.0, 260.0,  70.0
 100.0,16380.0, -61.8, -76.0, 265.0,  35.0
%END%`,
    },
  },
  {
    id: 'msg_bryan_fritsch',
    channelId: 'ch_general',
    author: 'kessler_kid',
    role: 'CM1 Maintainer',
    roleColor: '#38bdf8',
    avatarBg: '#0e7490',
    timestamp: 'Today at 16:00',
    body: 'New to editing `namelist.input`? Try the **Bryan & Fritsch Moist Benchmark Bubble** — wide `168 km` domain with a compact symmetric bubble (`rad_x=3600m`) in low shear so you can verify your `cm1.exe` precision & color palettes first!',
    attachment: {
      id: 'att_bryan_fritsch',
      title: 'Bryan-Fritsch Benchmark (168km)',
      subtitle: 'Symmetric Bubble · 168×168×21 km Domain · 280m Test',
      tags: ['Benchmark', '168km', 'ptype=1'],
      soundingFormat: 'cm1',
      namelistText: makeNamelist({
        title: 'Bryan-Fritsch Moist Thermal Benchmark (168km)',
        nx: 600,
        ny: 600,
        nz: 52,
        dx: 280,
        timax: 2400,
        tapfrq: 90,
        iinit: 1,
        ptype: 1,
        pertTheta: 2.0,
        radX: 3600,
        radZ: 1400,
        ztop: 21000,
        dzBot: 120,
        dzTop: 440,
      }),
      soundingText: `1000.00   300.00    15.00
      0.0    300.00    15.00      0.00      0.00
   1000.0    301.20    13.80      1.50      0.50
   3000.0    308.50     6.50      3.00      1.00
   6000.0    321.00     1.80      4.50      1.00
  10000.0    337.00     0.20      5.00      0.50
  15000.0    390.00     0.01      3.00      0.00`,
    },
  },

  // #color-palettes
  {
    id: 'msg_pal_nws_dbz',
    channelId: 'ch_palettes',
    author: 'radar_nws_ops',
    role: 'Radar Analyst',
    roleColor: '#38bdf8',
    avatarBg: '#0369a1',
    timestamp: 'Today at 11:08',
    body: 'Official **NWS Level-II WSR-88D Base Reflectivity (5 to 75 dBZ)** standard AWIPS ramp (`#04E9E7` cyan -> `#0300F4` blue -> `#02FD02` green -> `#FDF802` yellow -> `#FD0000` red -> `#F800FD` magenta -> `#FFFFFF`). Click **Apply & Open VisItor** to inspect your hook echo and BWER immediately!',
    paletteAttachment: {
      id: 'pal_nws_wsr88d',
      title: 'NWS WSR-88D Level-II Reflectivity',
      subtitle: 'Official AWIPS / NEXRAD Level-II Base Reflectivity (dBZ)',
      targetVar: 'dbz',
      recommendedMin: 5,
      recommendedMax: 75,
      tags: ['NWS AWIPS', 'WSR-88D', 'dBZ'],
      colorTable: {
        id: 'cord_nws_wsr88d',
        name: 'NWS WSR-88D Level-II dBZ',
        isBuiltIn: false,
        mode: 'continuous',
        discreteSteps: 16,
        points: [
          { id: 'nw0', pos: 0.0, color: '#04e9e7' },
          { id: 'nw1', pos: 0.14, color: '#019ff4' },
          { id: 'nw2', pos: 0.25, color: '#0300f4' },
          { id: 'nw3', pos: 0.36, color: '#02fd02' },
          { id: 'nw4', pos: 0.45, color: '#01c501' },
          { id: 'nw5', pos: 0.54, color: '#008e00' },
          { id: 'nw6', pos: 0.62, color: '#fdf802' },
          { id: 'nw7', pos: 0.70, color: '#e5bc00' },
          { id: 'nw8', pos: 0.77, color: '#fd9500' },
          { id: 'nw9', pos: 0.83, color: '#fd0000' },
          { id: 'nw10', pos: 0.88, color: '#d40000' },
          { id: 'nw11', pos: 0.92, color: '#bc0000' },
          { id: 'nw12', pos: 0.95, color: '#f800fd' },
          { id: 'nw13', pos: 0.98, color: '#9854c6' },
          { id: 'nw14', pos: 1.0, color: '#ffffff' },
        ],
        opacityPoints: [
          { id: 'nwo0', pos: 0.0, alpha: 0.04 },
          { id: 'nwo1', pos: 0.28, alpha: 0.34 },
          { id: 'nwo2', pos: 0.65, alpha: 0.78 },
          { id: 'nwo3', pos: 1.0, alpha: 1.0 },
        ],
      },
    },
  },
  {
    id: 'msg_pal_radarscope',
    channelId: 'ch_palettes',
    author: 'meso_dylan',
    role: 'Storm Chaser',
    roleColor: '#34d399',
    avatarBg: '#047857',
    timestamp: 'Today at 12:34',
    body: '**RadarScope Classic BR Palette**: authentic dark slate-blue floor (`#1D253C` -> `#2F4F71`) transitioning cleanly into vivid emerald, yellow, crimson, magenta hail cores, and white giant-hail spikes.',
    paletteAttachment: {
      id: 'pal_radarscope_br',
      title: 'RadarScope Super-Res Base Reflectivity',
      subtitle: 'Exact RadarScope BR Color Table (5–70 dBZ)',
      targetVar: 'dbz',
      recommendedMin: 5,
      recommendedMax: 70,
      tags: ['RadarScope', 'Chaser', 'dBZ'],
      colorTable: {
        id: 'cord_radarscope_br',
        name: 'RadarScope Super-Res BR',
        isBuiltIn: false,
        mode: 'continuous',
        discreteSteps: 16,
        points: [
          { id: 'rs0', pos: 0.0, color: '#1d253c' },
          { id: 'rs1', pos: 0.14, color: '#2f4f71' },
          { id: 'rs2', pos: 0.26, color: '#008c00' },
          { id: 'rs3', pos: 0.38, color: '#00c800' },
          { id: 'rs4', pos: 0.49, color: '#32ff32' },
          { id: 'rs5', pos: 0.60, color: '#ffff00' },
          { id: 'rs6', pos: 0.68, color: '#e6b400' },
          { id: 'rs7', pos: 0.75, color: '#ff8000' },
          { id: 'rs8', pos: 0.82, color: '#c80000' },
          { id: 'rs9', pos: 0.87, color: '#ff0000' },
          { id: 'rs10', pos: 0.91, color: '#ff6464' },
          { id: 'rs11', pos: 0.94, color: '#ff00ff' },
          { id: 'rs12', pos: 0.97, color: '#aa00c8' },
          { id: 'rs13', pos: 1.0, color: '#ffffff' },
        ],
        opacityPoints: [
          { id: 'rso0', pos: 0.0, alpha: 0.06 },
          { id: 'rso1', pos: 0.32, alpha: 0.38 },
          { id: 'rso2', pos: 0.72, alpha: 0.85 },
          { id: 'rso3', pos: 1.0, alpha: 1.0 },
        ],
      },
    },
  },
  {
    id: 'msg_pal_orf_zvort',
    channelId: 'ch_palettes',
    author: 'vortex_les_pro',
    role: 'LES Admin',
    roleColor: '#f59e0b',
    avatarBg: '#92400e',
    timestamp: 'Today at 13:52',
    body: 'Must-have for **VisItor `zvort` Contour & Volume**: Leigh Orf / CM1 vertical vorticity ramp! Highlights `0.004` to `0.045 s⁻¹` mesocyclone & tornado vortex tubes in burning amber-white without cluttering ambient shear.',
    paletteAttachment: {
      id: 'pal_orf_zvort',
      title: 'Leigh Orf CM1 Cyclonic ZVort',
      subtitle: 'Vertical Vorticity Stretched Vortex Cores (0.004–0.045 s^-1)',
      targetVar: 'zvort',
      recommendedMin: 0.004,
      recommendedMax: 0.045,
      tags: ['zvort', 'Tornado LES', 'Orf Style'],
      colorTable: {
        id: 'cord_orf_zvort',
        name: 'Orf CM1 ZVort Flame',
        isBuiltIn: false,
        mode: 'continuous',
        discreteSteps: 14,
        points: [
          { id: 'zv0', pos: 0.0, color: '#17153b' },
          { id: 'zv1', pos: 0.25, color: '#991b1b' },
          { id: 'zv2', pos: 0.52, color: '#ea580c' },
          { id: 'zv3', pos: 0.78, color: '#facc15' },
          { id: 'zv4', pos: 1.0, color: '#ffffff' },
        ],
        opacityPoints: [
          { id: 'zvo0', pos: 0.0, alpha: 0.0 },
          { id: 'zvo1', pos: 0.2, alpha: 0.32 },
          { id: 'zvo2', pos: 0.65, alpha: 0.84 },
          { id: 'zvo3', pos: 1.0, alpha: 1.0 },
        ],
      },
    },
  },
  {
    id: 'msg_pal_visit_vel',
    channelId: 'ch_palettes',
    author: 'kessler_kid',
    role: 'CM1 Maintainer',
    roleColor: '#38bdf8',
    avatarBg: '#0e7490',
    timestamp: 'Today at 14:19',
    body: 'Classic **LLNL VisIt / CM1 Surface Velocity (`vinterp` / `uinterp`)** diverging blue-white-red palette — zero-centered so inflow southerly vs RFD northerly surge slices read like the real VisIt workstation screenshot.',
    paletteAttachment: {
      id: 'pal_llnl_vel',
      title: 'LLNL VisIt Classic Velocity (RdBu)',
      subtitle: 'Zero-Centered Diverging Wind Slice (-48 to +48 m/s)',
      targetVar: 'vinterp',
      recommendedMin: -48,
      recommendedMax: 48,
      tags: ['LLNL VisIt', 'vinterp', 'Slice'],
      colorTable: {
        id: 'cord_llnl_vel',
        name: 'LLNL VisIt Velocity RdBu',
        isBuiltIn: false,
        mode: 'continuous',
        discreteSteps: 16,
        points: [
          { id: 'lv0', pos: 0.0, color: '#0015e8' },
          { id: 'lv1', pos: 0.26, color: '#5c8dff' },
          { id: 'lv2', pos: 0.5, color: '#f5f7fa' },
          { id: 'lv3', pos: 0.74, color: '#ff7066' },
          { id: 'lv4', pos: 1.0, color: '#e60000' },
        ],
        opacityPoints: [
          { id: 'lvo0', pos: 0.0, alpha: 0.96 },
          { id: 'lvo1', pos: 0.5, alpha: 0.05 },
          { id: 'lvo2', pos: 1.0, alpha: 0.96 },
        ],
      },
    },
  },
  {
    id: 'msg_pal_goes_ir',
    channelId: 'ch_palettes',
    author: 'sat_anvil',
    role: 'Satellite Obs',
    roleColor: '#a78bfa',
    avatarBg: '#5b21b6',
    timestamp: 'Today at 15:05',
    body: '**GOES-16 ABI Clean IR Rainbow Curve (McIDAS / AWIPS BD-IR)**: turns dense `qc+qi` cloud tops & overshooting domes into cyan -> lime -> yellow -> orange -> crimson -> magenta -> pure white below -80 C!',
    paletteAttachment: {
      id: 'pal_goes16_ir',
      title: 'GOES-16 ABI IR Enhanced Curve',
      subtitle: 'McIDAS / AWIPS Overshooting Top Curve for qc+qi (0.1–4.2 g/kg)',
      targetVar: 'qcqi',
      recommendedMin: 0.1,
      recommendedMax: 4.2,
      tags: ['GOES-16', 'qc+qi', 'Anvil Top'],
      colorTable: {
        id: 'cord_goes16_ir',
        name: 'GOES-16 ABI Enhanced IR',
        isBuiltIn: false,
        mode: 'continuous',
        discreteSteps: 16,
        points: [
          { id: 'gi0', pos: 0.0, color: '#94a3b8' },
          { id: 'gi1', pos: 0.22, color: '#00b4d8' },
          { id: 'gi2', pos: 0.40, color: '#00ff00' },
          { id: 'gi3', pos: 0.58, color: '#ffff00' },
          { id: 'gi4', pos: 0.74, color: '#ff8000' },
          { id: 'gi5', pos: 0.85, color: '#ff0000' },
          { id: 'gi6', pos: 0.93, color: '#b400b4' },
          { id: 'gi7', pos: 0.97, color: '#f5d0fe' },
          { id: 'gi8', pos: 1.0, color: '#ffffff' },
        ],
        opacityPoints: [
          { id: 'gio0', pos: 0.0, alpha: 0.02 },
          { id: 'gio1', pos: 0.16, alpha: 0.42 },
          { id: 'gio2', pos: 0.6, alpha: 0.86 },
          { id: 'gio3', pos: 1.0, alpha: 1.0 },
        ],
      },
    },
  },
  {
    id: 'msg_pal_ncep_turbo',
    channelId: 'ch_palettes',
    author: 'tornado_numerics',
    role: 'GPU Modeler',
    roleColor: '#38bdf8',
    avatarBg: '#0369a1',
    timestamp: 'Today at 15:48',
    body: '**NCEP / Matplotlib Turbo** for updraft `winterp` or `helicity` (`w*zvort`) — much cleaner perceptual contrast than old Jet/Rainbow when looking for rotating updraft cores.',
    paletteAttachment: {
      id: 'pal_ncep_turbo',
      title: 'NCEP / Matplotlib Turbo',
      subtitle: 'Perceptual Updraft & Helicity Spectrum (winterp / w*zvort)',
      targetVar: 'winterp',
      recommendedMin: -15,
      recommendedMax: 38,
      tags: ['Turbo', 'Updraft W', 'Helicity'],
      colorTable: {
        id: 'cord_ncep_turbo',
        name: 'NCEP Matplotlib Turbo',
        isBuiltIn: false,
        mode: 'continuous',
        discreteSteps: 18,
        points: [
          { id: 'tb0', pos: 0.0, color: '#30123b' },
          { id: 'tb1', pos: 0.2, color: '#4662d7' },
          { id: 'tb2', pos: 0.4, color: '#36aaf9' },
          { id: 'tb3', pos: 0.55, color: '#1ae4b6' },
          { id: 'tb4', pos: 0.7, color: '#a2fc3c' },
          { id: 'tb5', pos: 0.85, color: '#faba39' },
          { id: 'tb6', pos: 1.0, color: '#7a0403' },
        ],
        opacityPoints: [
          { id: 'tbo0', pos: 0.0, alpha: 0.08 },
          { id: 'tbo1', pos: 0.35, alpha: 0.45 },
          { id: 'tbo2', pos: 0.75, alpha: 0.88 },
          { id: 'tbo3', pos: 1.0, alpha: 1.0 },
        ],
      },
    },
  },
  {
    id: 'msg_pal_sambv_br',
    channelId: 'ch_palettes',
    author: 'meso_dylan',
    role: 'Storm Chaser',
    roleColor: '#34d399',
    avatarBg: '#047857',
    timestamp: 'Today at 16:04',
    body: '**Wx Tools SamBV Reflectivity Proxy (SAMBV BR)** — modeled cleanly for chaser reflectivity slices: keeps sub-20 dBZ inflow clean in deep slate-teal while snapping 50–75 dBZ hail cores into bright yellow, orange, crimson, magenta, and pure white.',
    paletteAttachment: {
      id: 'pal_sambv_br',
      title: 'SamBV Base Reflectivity (SAMBV BR)',
      subtitle: 'High-Contrast Chaser Radar Reflectivity (10–75 dBZ)',
      targetVar: 'dbz',
      recommendedMin: 10,
      recommendedMax: 75,
      tags: ['SamBV', 'Reflectivity', 'dBZ'],
      colorTable: {
        id: 'cord_sambv_br',
        name: 'SamBV Base Reflectivity',
        isBuiltIn: false,
        mode: 'continuous',
        discreteSteps: 18,
        points: [
          { id: 'sb0', pos: 0.0, color: '#1c3554' },
          { id: 'sb1', pos: 0.18, color: '#1f78b4' },
          { id: 'sb2', pos: 0.32, color: '#21d04b' },
          { id: 'sb3', pos: 0.46, color: '#0f7a29' },
          { id: 'sb4', pos: 0.58, color: '#fce816' },
          { id: 'sb5', pos: 0.70, color: '#ff7f00' },
          { id: 'sb6', pos: 0.80, color: '#e31a1c' },
          { id: 'sb7', pos: 0.88, color: '#99000d' },
          { id: 'sb8', pos: 0.94, color: '#f425b8' },
          { id: 'sb9', pos: 1.0, color: '#ffffff' },
        ],
        opacityPoints: [
          { id: 'sbo0', pos: 0.0, alpha: 0.04 },
          { id: 'sbo1', pos: 0.28, alpha: 0.35 },
          { id: 'sbo2', pos: 0.68, alpha: 0.84 },
          { id: 'sbo3', pos: 1.0, alpha: 1.0 },
        ],
      },
    },
  },
  {
    id: 'msg_pal_sambv_bv',
    channelId: 'ch_palettes',
    author: 'meso_dylan',
    role: 'Storm Chaser',
    roleColor: '#34d399',
    avatarBg: '#047857',
    timestamp: 'Today at 16:07',
    body: '**Actual Wx Tools SamBV Base Velocity (`-200` to `+200 MPH` = `-89` to `+89 m/s`)** — verified exact 27-stop SamBV ramp! Includes `#FFDCDC` -> `#FF14B4` -> `#69028E` -> `#2FD7E1` -> `#21FD32` extreme inbound, muted `#6A7D69`/`#826A78` zero gate, and `#F20106` -> `#FF8ED4` -> `#FFDDB0` -> `#FF9756` -> `#2D0000` extreme outbound.',
    paletteAttachment: {
      id: 'pal_sambv_bv',
      title: 'Wx Tools SamBV Base Velocity (Exact 200 MPH)',
      subtitle: 'Exact SamBV Gate-to-Gate Velocity (-89 to +89 m/s / ±200 MPH)',
      targetVar: 'vinterp',
      recommendedMin: -89,
      recommendedMax: 89,
      tags: ['SamBV', '±200 MPH', 'vinterp'],
      colorTable: {
        id: 'cord_sambv_bv',
        name: 'SamBV Base Velocity (±200 MPH)',
        isBuiltIn: false,
        mode: 'continuous',
        discreteSteps: 24,
        points: [
          { id: 'sv0', pos: 0.0, color: '#ffdcdc' },
          { id: 'sv1', pos: 0.15, color: '#ff14b4' },
          { id: 'sv2', pos: 0.20, color: '#fa0482' },
          { id: 'sv3', pos: 0.25, color: '#69028e' },
          { id: 'sv4', pos: 0.28, color: '#19018e' },
          { id: 'sv5', pos: 0.31, color: '#2fd7e1' },
          { id: 'sv6', pos: 0.33, color: '#37e2e5' },
          { id: 'sv7', pos: 0.37, color: '#b4f0f3' },
          { id: 'sv8', pos: 0.38, color: '#21fd32' },
          { id: 'sv9', pos: 0.40, color: '#0af823' },
          { id: 'sv10', pos: 0.44, color: '#0f6314' },
          { id: 'sv11', pos: 0.47, color: '#487047' },
          { id: 'sv12', pos: 0.49, color: '#6a7d69' },
          { id: 'sv13', pos: 0.50, color: '#826a78' },
          { id: 'sv14', pos: 0.51, color: '#7a3039' },
          { id: 'sv15', pos: 0.53, color: '#690000' },
          { id: 'sv16', pos: 0.57, color: '#f20106' },
          { id: 'sv17', pos: 0.60, color: '#f93a54' },
          { id: 'sv18', pos: 0.62, color: '#ff8ed4' },
          { id: 'sv19', pos: 0.64, color: '#ff9dce' },
          { id: 'sv20', pos: 0.66, color: '#ffddb0' },
          { id: 'sv21', pos: 0.68, color: '#ffe6a9' },
          { id: 'sv22', pos: 0.72, color: '#ff9756' },
          { id: 'sv23', pos: 0.76, color: '#fe8950' },
          { id: 'sv24', pos: 0.85, color: '#610602' },
          { id: 'sv25', pos: 0.92, color: '#3c0000' },
          { id: 'sv26', pos: 1.0, color: '#2d0000' },
        ],
        opacityPoints: [
          { id: 'svo0', pos: 0.0, alpha: 0.98 },
          { id: 'svo1', pos: 0.46, alpha: 0.35 },
          { id: 'svo2', pos: 0.50, alpha: 0.10 },
          { id: 'svo3', pos: 0.54, alpha: 0.35 },
          { id: 'svo4', pos: 1.0, alpha: 0.98 },
        ],
      },
    },
  },
  {
    id: 'msg_pal_awips_n0q',
    channelId: 'ch_palettes',
    author: 'radar_nws_ops',
    role: 'Radar Analyst',
    roleColor: '#38bdf8',
    avatarBg: '#0369a1',
    timestamp: 'Today at 16:12',
    body: '**Official AWIPS-II Classic Reflectivity (N0Q / 0 to 75 dBZ)** — straight off the NWS forecast office D-2D workstation! Exact `#744EAD -> #00938D -> #969153 -> #4361A2 -> #35D55B -> #1D6809 -> #FFE200 -> #FF8000 -> #FF0000 -> #FFFFFF -> #E10BE3` progression.',
    paletteAttachment: {
      id: 'pal_awips_n0q',
      title: 'AWIPS-II Classic Reflectivity (N0Q)',
      subtitle: 'Exact NWS WFO D-2D Standard Reflectivity Table (0–75 dBZ)',
      targetVar: 'dbz',
      recommendedMin: 0,
      recommendedMax: 75,
      tags: ['AWIPS', 'NWS N0Q', 'dBZ'],
      colorTable: {
        id: 'cord_awips_n0q',
        name: 'AWIPS-II N0Q Reflectivity',
        isBuiltIn: false,
        mode: 'continuous',
        discreteSteps: 18,
        points: [
          { id: 'aw0', pos: 0.0, color: '#744ead' },
          { id: 'aw1', pos: 0.08, color: '#00938d' },
          { id: 'aw2', pos: 0.15, color: '#969153' },
          { id: 'aw3', pos: 0.21, color: '#cccfb4' },
          { id: 'aw4', pos: 0.28, color: '#4361a2' },
          { id: 'aw5', pos: 0.36, color: '#35d55b' },
          { id: 'aw6', pos: 0.44, color: '#11d518' },
          { id: 'aw7', pos: 0.52, color: '#1d6809' },
          { id: 'aw8', pos: 0.61, color: '#ffe200' },
          { id: 'aw9', pos: 0.70, color: '#ff8000' },
          { id: 'aw10', pos: 0.79, color: '#ff0000' },
          { id: 'aw11', pos: 0.86, color: '#d40000' },
          { id: 'aw12', pos: 0.91, color: '#ffffff' },
          { id: 'aw13', pos: 0.95, color: '#e10be3' },
          { id: 'aw14', pos: 0.98, color: '#6300d6' },
          { id: 'aw15', pos: 1.0, color: '#012020' },
        ],
        opacityPoints: [
          { id: 'awo0', pos: 0.0, alpha: 0.03 },
          { id: 'awo1', pos: 0.25, alpha: 0.34 },
          { id: 'awo2', pos: 0.68, alpha: 0.82 },
          { id: 'awo3', pos: 1.0, alpha: 1.0 },
        ],
      },
    },
  },
  {
    id: 'msg_pal_awips_srm',
    channelId: 'ch_palettes',
    author: 'radar_nws_ops',
    role: 'Radar Analyst',
    roleColor: '#38bdf8',
    avatarBg: '#0369a1',
    timestamp: 'Today at 16:15',
    body: '**Official AWIPS-II Storm-Relative Velocity (SRM)** — authentic `#800080 -> #0000FF -> #00FFFF -> #3CB371 -> #696969 -> #7CFC00 -> #FFFF00 -> #FF8C00 -> #FF0000 -> #FF00FF` table for mesocyclone gate-to-gate shear!',
    paletteAttachment: {
      id: 'pal_awips_srm',
      title: 'AWIPS-II Storm-Relative Velocity (SRM)',
      subtitle: 'Official NWS AWIPS Velocity Table (-50 to +50 m/s)',
      targetVar: 'vinterp',
      recommendedMin: -50,
      recommendedMax: 50,
      tags: ['AWIPS', 'SRM', 'vinterp'],
      colorTable: {
        id: 'cord_awips_srm',
        name: 'AWIPS-II SRM Velocity',
        isBuiltIn: false,
        mode: 'continuous',
        discreteSteps: 18,
        points: [
          { id: 'as0', pos: 0.0, color: '#800080' },
          { id: 'as1', pos: 0.12, color: '#0000ff' },
          { id: 'as2', pos: 0.24, color: '#1e90ff' },
          { id: 'as3', pos: 0.34, color: '#00ffff' },
          { id: 'as4', pos: 0.42, color: '#008b8b' },
          { id: 'as5', pos: 0.47, color: '#3cb371' },
          { id: 'as6', pos: 0.50, color: '#696969' },
          { id: 'as7', pos: 0.55, color: '#7cfc00' },
          { id: 'as8', pos: 0.66, color: '#ffff00' },
          { id: 'as9', pos: 0.76, color: '#ffd700' },
          { id: 'as10', pos: 0.84, color: '#ff8c00' },
          { id: 'as11', pos: 0.91, color: '#ff0000' },
          { id: 'as12', pos: 0.96, color: '#b22222' },
          { id: 'as13', pos: 1.0, color: '#ff00ff' },
        ],
        opacityPoints: [
          { id: 'aso0', pos: 0.0, alpha: 0.95 },
          { id: 'aso1', pos: 0.50, alpha: 0.12 },
          { id: 'aso2', pos: 1.0, alpha: 0.95 },
        ],
      },
    },
  },
  {
    id: 'msg_pal_awips_ir',
    channelId: 'ch_palettes',
    author: 'sat_anvil',
    role: 'Satellite Obs',
    roleColor: '#a78bfa',
    avatarBg: '#5b21b6',
    timestamp: 'Today at 16:18',
    body: '**AWIPS GOES-16 Enhanced IR Cloud Top** — tailored for `qc + qi` volume rendering so towering overshooting tops glow magenta-white inside a cyan-yellow anvil shield.',
    paletteAttachment: {
      id: 'pal_awips_ir',
      title: 'AWIPS Enhanced IR Cloud-Top',
      subtitle: 'AWIPS Satellite Anvil Curve for qc+qi (0.08–4.0 g/kg)',
      targetVar: 'qcqi',
      recommendedMin: 0.08,
      recommendedMax: 4.0,
      tags: ['AWIPS', 'GOES IR', 'qc+qi'],
      colorTable: {
        id: 'cord_awips_ir',
        name: 'AWIPS Enhanced IR',
        isBuiltIn: false,
        mode: 'continuous',
        discreteSteps: 16,
        points: [
          { id: 'ai0', pos: 0.0, color: '#cbd5e1' },
          { id: 'ai1', pos: 0.25, color: '#38bdf8' },
          { id: 'ai2', pos: 0.45, color: '#22c55e' },
          { id: 'ai3', pos: 0.65, color: '#fde047' },
          { id: 'ai4', pos: 0.82, color: '#ef4444' },
          { id: 'ai5', pos: 0.92, color: '#d946ef' },
          { id: 'ai6', pos: 1.0, color: '#ffffff' },
        ],
        opacityPoints: [
          { id: 'aio0', pos: 0.0, alpha: 0.02 },
          { id: 'aio1', pos: 0.16, alpha: 0.42 },
          { id: 'aio2', pos: 0.65, alpha: 0.86 },
          { id: 'aio3', pos: 1.0, alpha: 1.0 },
        ],
      },
    },
  },
  {
    id: 'msg_pal_radaromega_br',
    channelId: 'ch_palettes',
    author: 'kessler_kid',
    role: 'CM1 Maintainer',
    roleColor: '#38bdf8',
    avatarBg: '#0e7490',
    timestamp: 'Today at 16:22',
    body: '**RadarOmega HD Base Reflectivity** — deep oceanic blue low-end transition (`#0B1F3A -> #0284C7`) into saturated lime, gold, scarlet, and violet-white hail cores.',
    paletteAttachment: {
      id: 'pal_radaromega_br',
      title: 'RadarOmega HD Base Reflectivity',
      subtitle: 'High-Definition Reflectivity Table (10–75 dBZ)',
      targetVar: 'dbz',
      recommendedMin: 10,
      recommendedMax: 75,
      tags: ['RadarOmega', 'HD BR', 'dBZ'],
      colorTable: {
        id: 'cord_radaromega_br',
        name: 'RadarOmega HD BR',
        isBuiltIn: false,
        mode: 'continuous',
        discreteSteps: 18,
        points: [
          { id: 'ro0', pos: 0.0, color: '#0b1f3a' },
          { id: 'ro1', pos: 0.20, color: '#0284c7' },
          { id: 'ro2', pos: 0.36, color: '#16a34a' },
          { id: 'ro3', pos: 0.54, color: '#eab308' },
          { id: 'ro4', pos: 0.72, color: '#ea580c' },
          { id: 'ro5', pos: 0.85, color: '#b91c1c' },
          { id: 'ro6', pos: 0.94, color: '#a21caf' },
          { id: 'ro7', pos: 1.0, color: '#fdf4ff' },
        ],
        opacityPoints: [
          { id: 'roo0', pos: 0.0, alpha: 0.04 },
          { id: 'roo1', pos: 0.30, alpha: 0.36 },
          { id: 'roo2', pos: 0.72, alpha: 0.85 },
          { id: 'roo3', pos: 1.0, alpha: 1.0 },
        ],
      },
    },
  },

  // CM1 Sim Vids & Renders Server (#supercell-timelapses, #tornado-vortex-clips, #render-discussion)
  {
    id: 'msg_vid_moore',
    channelId: 'ch_vids_supercell',
    author: 'kessler_kid',
    role: 'CM1 Maintainer',
    roleColor: '#38bdf8',
    avatarBg: '#0e7490',
    timestamp: 'Today at 15:10',
    body: 'Rendered the full 60-minute **2013 Moore EF5** run in the 180×180 km domain using VisItor 3D (`qc+qi` Contour + `SAMBV BR` dBZ Volume + surface `vinterp` slice). Zero boundary clipping!',
    videoAttachment: {
      id: 'vid_moore_timelapse',
      title: '2013 Moore EF5 Supercell — 60 Min VisItor 3D Timelapse',
      subtitle: '180×180×22 km Domain · 400m dx · Cloud Contour + Surface Velocity Slice',
      durationSec: 24,
      resolution: '1440p',
      fps: 60,
      presetType: 'supercell_classic',
      tags: ['Moore EF5', 'VisItor 3D', '60fps'],
      simSpecs: '450×450×58 · Morrison ptype=5 · 24 .nc frames',
      linkedSetupId: 'att_moore_ef5',
      linkedPaletteId: 'pal_sambv_br',
    },
  },
  {
    id: 'msg_vid_lp',
    channelId: 'ch_vids_supercell',
    author: 'dryline_chaser',
    role: 'Field Obs',
    roleColor: '#fb923c',
    avatarBg: '#9a3412',
    timestamp: 'Today at 15:42',
    body: 'Check out the sculpted updraft striations on this **West Texas LP Dryline** render — high cloud base (`2.2 km`), tilted barber-pole vault, and crisp overshooting dome.',
    videoAttachment: {
      id: 'vid_lp_barberpole',
      title: 'West Texas LP Dryline Barber-Pole Supercell Render',
      subtitle: '173×173×22 km Domain · 360m dx · Sculpted qc+qi Isosurface',
      durationSec: 18,
      resolution: '1080p',
      fps: 60,
      presetType: 'lp_barberpole',
      tags: ['LP Dryline', 'Barber-Pole', 'qc+qi'],
      simSpecs: '480×480×56 · LCL 2.2km · 20 .nc frames',
      linkedSetupId: 'att_lp_dryline',
      linkedPaletteId: 'pal_awips_ir',
    },
  },
  {
    id: 'msg_vid_derecho',
    channelId: 'ch_vids_supercell',
    author: 'bow_echo_99',
    role: 'Mesoscale Lead',
    roleColor: '#22d3ee',
    avatarBg: '#155e75',
    timestamp: 'Today at 16:02',
    body: '220 km wide-domain **Midwest Derecho Bow Echo** flythrough with **AWIPS N0Q** reflectivity + cold-pool surge.',
    videoAttachment: {
      id: 'vid_derecho_bow',
      title: 'Midwest Derecho Bow Echo & Rear-Inflow Jet Loop',
      subtitle: '220×220×22 km Domain · 500m dx · AWIPS N0Q Reflectivity',
      durationSec: 20,
      resolution: '1440p',
      fps: 60,
      presetType: 'derecho_bow',
      tags: ['Bow Echo', 'Derecho', 'AWIPS N0Q'],
      simSpecs: '440×440×54 · iinit=3 Line Forcing · 25 .nc frames',
      linkedSetupId: 'att_derecho_qlcs',
      linkedPaletteId: 'pal_awips_n0q',
    },
  },
  {
    id: 'msg_vid_bridgecreek',
    channelId: 'ch_vids_tornado',
    author: 'tornado_numerics',
    role: 'GPU Modeler',
    roleColor: '#38bdf8',
    avatarBg: '#0369a1',
    timestamp: 'Today at 15:25',
    body: '175m LES **Bridge Creek–Moore** tornado vortex tube spin-up! Iso-contoured `zvort >= 0.015 s^-1` in Orf Flame underneath the translucent `qc+qi` wall cloud.',
    videoAttachment: {
      id: 'vid_bridgecreek_zvort',
      title: '1999 Bridge Creek 175m LES — ZVort Vortex Tube Spin-Up',
      subtitle: '157.5×157.5×22 km Domain · zvort Contour + SAMBV Velocity',
      durationSec: 22,
      resolution: '4K',
      fps: 60,
      presetType: 'wedge_zvort',
      tags: ['Bridge Creek', 'zvort', 'Tornado LES'],
      simSpecs: '900×900×60 · dz_bot=65m · Orf ZVort Contour',
      linkedSetupId: 'att_bridgecreek',
      linkedPaletteId: 'pal_orf_zvort',
    },
  },
  {
    id: 'msg_vid_elreno',
    channelId: 'ch_vids_tornado',
    author: 'vortex_les_pro',
    role: 'LES Admin',
    roleColor: '#f59e0b',
    avatarBg: '#92400e',
    timestamp: 'Today at 16:11',
    body: 'Multi-vortex **2013 El Reno** RFD wrap & suction-spot vorticity burst inside the 176 km box — peak `wmax` crossed 51 m/s.',
    videoAttachment: {
      id: 'vid_elreno_wedge',
      title: '2013 El Reno Multiple-Vortex ZVort Core & RFD Wrap',
      subtitle: '176×176×23 km Domain · 220m LES · SAMBV BV Slice',
      durationSec: 26,
      resolution: '4K',
      fps: 60,
      presetType: 'wedge_zvort',
      tags: ['El Reno', 'Multi-Vortex', 'SAMBV BV'],
      simSpecs: '800×800×60 · ptype=5 · 48 .nc frames',
      linkedSetupId: 'att_elreno_les',
      linkedPaletteId: 'pal_sambv_bv',
    },
  },
  {
    id: 'msg_vid_chat_1',
    channelId: 'ch_vids_chat',
    author: 'vortex_les_pro',
    role: 'LES Admin',
    roleColor: '#f59e0b',
    avatarBg: '#92400e',
    timestamp: 'Today at 15:50',
    body: 'Pro tip for recording clean CM1 sim vids: switch VisItor backdrop to VisIt Sky or Dark Lab, hide the grid cage when capturing high-angle flybys, and export PNG sequences across every .nc frame!',
  },
  {
    id: 'msg_vid_chat_2',
    channelId: 'ch_vids_chat',
    author: 'meso_dylan',
    role: 'Storm Chaser',
    roleColor: '#34d399',
    avatarBg: '#047857',
    timestamp: 'Today at 15:56',
    body: 'Anyone else pairing `SAMBV BV` with `Contour -> zvort` at 0.35 opacity on the clouds? Makes the mesocyclone rotation pop right off the screen.',
  },

  // Vortex LES #general
  {
    id: 'msg_les_gen_1',
    channelId: 'ch_les_general',
    author: 'vortex_les_pro',
    role: 'LES Admin',
    roleColor: '#f59e0b',
    avatarBg: '#92400e',
    timestamp: 'Today at 13:02',
    body: 'Welcome to Vortex LES #general! When your sounding has strong 0–1 km SRH + low LCL (like Bridge Creek, Moore, or El Reno), watch the `zvort` contour extend all the way down onto the `z = 0` ground plane once the hook wraps up.',
  },
  {
    id: 'msg_les_gen_2',
    channelId: 'ch_les_general',
    author: 'tornado_numerics',
    role: 'GPU Modeler',
    roleColor: '#38bdf8',
    avatarBg: '#0369a1',
    timestamp: 'Today at 13:18',
    body: 'Pair `Contour -> zvort` at `0.015 s^-1` with the `SAMBV BV` or `AWIPS SRM` surface `vinterp` slice — you can literally see the tornado debris ball in `dbz` right inside the surface velocity couplet.',
  },

  // Sounding & SHARPpy Vault #general
  {
    id: 'msg_obs_gen_1',
    channelId: 'ch_obs_general',
    author: 'ou_raob_bot',
    role: 'Sounding Bot',
    roleColor: '#a78bfa',
    avatarBg: '#5b21b6',
    timestamp: 'Today at 11:40',
    body: 'Welcome to Sounding Vault #general! Every RAOB or CM1 sounding produces a distinct storm structure — low-shear pulse storms stay upright, high-LCL Inverted-V profiles trigger radial microbursts, and high-STP curved hodographs spin up tornadic hook echoes.',
  },
  {
    id: 'msg_obs_gen_2',
    channelId: 'ch_obs_general',
    author: 'dryline_chaser',
    role: 'Field Obs',
    roleColor: '#fb923c',
    avatarBg: '#9a3412',
    timestamp: 'Today at 12:04',
    body: 'Grab any `%RAW%` sounding in #sharppy-raob-archive or inspect it in SHARPvue to check LCL height, 0–6 km bulk shear, and 0–1 km SRH before running `.\\cm1.exe` in StormShell.',
  },

  // CM1 Sim Vids #general
  {
    id: 'msg_vids_gen_1',
    channelId: 'ch_vids_general',
    author: 'kessler_kid',
    role: 'CM1 Maintainer',
    roleColor: '#38bdf8',
    avatarBg: '#0e7490',
    timestamp: 'Today at 14:45',
    body: 'Welcome to CM1 Sim Vids #general! Drop in to chat about hook-echo morphology, BWER vaults, or click any video in #supercell-timelapses and #tornado-vortex-clips to load its exact setup and radar palette.',
  },
  {
    id: 'msg_vids_gen_2',
    channelId: 'ch_vids_general',
    author: 'bow_echo_99',
    role: 'Mesoscale Lead',
    roleColor: '#22d3ee',
    avatarBg: '#155e75',
    timestamp: 'Today at 15:12',
    body: 'Also try scrubbing the `Radar dBZ` preset on mature supercells now — the FFD kidney core, weak echo region notch, and wrapping hook look straight off WSR-88D.',
  },
];

