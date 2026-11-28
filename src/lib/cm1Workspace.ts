import type { CM1Dataset } from '../types/cm1';
import type {
  CustomVirtualFile,
  DownloadedVirtualFile,
  LabNoteEntry,
  PrecompiledCM1Profile,
  VFileEntry,
  VirtualDriveInfo,
} from '../types/os';

export const THIS_PC_ROOT = 'This PC';
export const DRIVE_C = 'C:/';
export const DRIVE_D = 'D:/';
export const DRIVE_E = 'E:/';

export const USER_HOME = 'C:/Users/Researcher';
export const USER_DESKTOP = 'C:/Users/Researcher/Desktop';
export const USER_DOCS = 'C:/Users/Researcher/Documents';
export const USER_NOTES_DIR = 'C:/Users/Researcher/Documents/Research Notes';
export const USER_DOWNLOADS = 'C:/Users/Researcher/Downloads';
export const USER_PICTURES = 'C:/Users/Researcher/Pictures';
export const PROGRAM_FILES = 'C:/Program Files';
export const ATMOS_SYS = 'C:/AtmosOS';

export const CM1_BASE = 'C:/CM1';
export const CM1_ROOT = 'C:/CM1/cm1r21.1';
export const CM1_SRC = 'C:/CM1/cm1r21.1/src';
export const CM1_RUN = 'C:/CM1/cm1r21.1/run';
export const CM1_OUT = 'C:/CM1/cm1r21.1/run/cm1out';
export const CM1_DOWNLOADS = 'C:/CM1/cm1r21.1/Downloads';

const GB = 1024 * 1024 * 1024;
const TB = 1024 * GB;

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${Math.max(0, Math.round(bytes))} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < GB) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes < TB) return `${(bytes / GB).toFixed(1)} GB`;
  return `${(bytes / TB).toFixed(2)} TB`;
}

export const DEFAULT_MAKEFILE_TEXT = `# CM1r21.1 Workstation Build Makefile
# Precompiled binary target: run/cm1.exe

SHELL = /bin/sh

# Intel oneAPI Fortran (ifx) + OpenMP + NetCDF4
FC      = mpif90 -fc=ifx
OPTS    = -O3 -march=native -fp-model fast=1 -qopenmp -DNETCDF -DMPI
CPP     = cpp -C -P -traditional -Wno-invalid-pp-token

NETCDF_INC = -I/opt/netcdf-fortran/include
NETCDF_LIB = -L/opt/netcdf-fortran/lib -lnetcdff -lnetcdf

SRC = param.F constants.F cm1.F init3d.F solve1.F solve2.F \\
      morrison.F goddard.F kessler.F writeout_nc.F

OBJS = $(SRC:.F=.o)

all: ../run/cm1.exe

../run/cm1.exe: $(OBJS)
\t$(FC) $(OPTS) $(OBJS) $(NETCDF_LIB) -o ../run/cm1.exe
\t@echo "Built precompiled CM1 executable: ../run/cm1.exe"

clean:
\trm -f *.o *.mod ../run/cm1.exe
`;

export const DEFAULT_PARAM_F_TEXT = `!----------------------------------------------------------------------
!  CM1r21.1 - Compile-time parameter overrides (src/param.F)
!  Note: Most domain & physics options are controlled at runtime via
!  run/namelist.input without recompiling cm1.exe.
!----------------------------------------------------------------------
      module param_module
      implicit none

      integer, parameter :: sp = selected_real_kind(6, 37)
      integer, parameter :: dp = selected_real_kind(15, 307)

      ! Precompiled floating-point working precision
      integer, parameter :: wp = sp

      ! Microphysics species count (qv, qc, qr, qi, qs, qg)
      integer, parameter :: maxq = 12
      integer, parameter :: maxvars = 64

      ! Default terrain & stretched-grid support flags
      logical, parameter :: allow_terrain = .true.
      logical, parameter :: allow_adapt_dt = .true.

      end module param_module
`;

export const DEFAULT_SHARPPY_OBS_TEXT = `%TITLE%
KOUN  130520/1800  (2013 Moore OK EF5 Pre-Storm Environment)
%RAW%
LEVEL   HGHT    TEMP    DWPT    WDIR    WSPD
----------------------------------------------
1000.00   315.0   29.60   22.10   150.0   15.4
 975.00   540.0   26.90   21.20   165.0   21.0
 925.00   995.0   22.80   19.10   192.0   27.8
 850.00  1720.0   17.80   13.80   215.0   29.5
 700.00  3290.0    7.50    1.20   246.0   37.2
 500.00  5860.0  -12.20  -23.50   256.0   57.4
 300.00  9520.0  -38.80  -51.00   262.0   72.1
 200.00 12210.0  -56.20  -68.00   266.0   68.5
 150.00 14050.0  -64.10  -75.00   268.0   54.5
 100.00 16580.0  -69.50  -80.00   270.0   35.0
%END%
`;

export const DEFAULT_README_TEXT = `CM1 Emulator — Local Simulation Workstation (CM1r21.1)
================================================

Directory Structure:
  src/param.F            Compile-time array & precision settings
  Makefile               Compiler & NetCDF4 linkage configuration
  run/cm1.exe            Precompiled CM1 binary (configure via NamelistPad)
  run/namelist.input     Active runtime namelist (&param0..&param11)
  run/input_sounding     Active CM1 thermodynamic & wind profile
  run/sharppy_obs.txt    SHARPpy %RAW% observation profile
  run/cm1out/            NetCDF-3/4 model output directory

Quick Workflow:
  1. Grab a preset or community setup in StormCord, or edit namelist.input &
     input_sounding inside NamelistPad / SHARPvue.
  2. Open StormShell and run ".\\cm1.exe" (or "mpirun -np 8 .\\cm1.exe").
  3. Watch real-time timestep diagnostics, hit Stop Sim anytime, and open any
     generated cm1out_XXXXXX.nc directly in VisItor 3D.
`;

export interface WorkspaceFilesState {
  namelistText: string;
  soundingText: string;
  sharppyText: string;
  makefileText: string;
  paramFText: string;
  precompiled: PrecompiledCM1Profile;
}

const ARCHIVE_SOUNDING_MOORE = `%TITLE%
KOUN  130520/1800  (2013 Moore OK EF5 Tornado Environment)
%RAW%
LEVEL   HGHT    TEMP    DWPT    WDIR    WSPD
----------------------------------------------
1000.00   315.0   29.60   22.10   150.0   15.4
 925.00   995.0   22.80   19.10   192.0   27.8
 850.00  1720.0   17.80   13.80   215.0   29.5
 700.00  3290.0    7.50    1.20   246.0   37.2
 500.00  5860.0  -12.20  -23.50   256.0   57.4
 300.00  9520.0  -38.80  -51.00   262.0   72.1
 200.00 12210.0  -56.20  -68.00   266.0   68.5
%END%
`;

const ARCHIVE_SOUNDING_BRIDGE_CREEK = `%TITLE%
KOUN  990503/2300  (1999 Bridge Creek - Moore OK F5)
%RAW%
LEVEL   HGHT    TEMP    DWPT    WDIR    WSPD
----------------------------------------------
 975.00   340.0   28.80   21.50   145.0   18.0
 925.00   820.0   23.50   19.00   178.0   31.0
 850.00  1540.0   18.40   13.60   208.0   36.0
 700.00  3160.0    8.20   -2.40   238.0   42.0
 500.00  5780.0  -13.60  -26.00   252.0   58.0
 300.00  9450.0  -40.20  -53.00   259.0   76.0
%END%
`;

const ARCHIVE_SOUNDING_DODGE_CITY = `%TITLE%
KDDC  160524/2200  (2016 Dodge City KS Cyclic Supercells)
%RAW%
LEVEL   HGHT    TEMP    DWPT    WDIR    WSPD
----------------------------------------------
 925.00   790.0   27.40   19.80   152.0   19.0
 850.00  1510.0   21.20   16.20   188.0   32.0
 700.00  3140.0    9.10   -4.00   232.0   38.5
 500.00  5760.0  -14.50  -28.00   248.0   52.0
 300.00  9410.0  -41.00  -55.00   255.0   68.0
%END%
`;

export function buildVirtualFS(
  files: WorkspaceFilesState,
  simDataset: CM1Dataset | null,
  importedDatasets: CM1Dataset[],
  downloadedFiles: DownloadedVirtualFile[] = [],
  customFiles: CustomVirtualFile[] = [],
  labNotes: LabNoteEntry[] = []
): VFileEntry[] {
  const ncCount = (simDataset?.timesteps.length ?? 0) + importedDatasets.length;
  const entries: VFileEntry[] = [
    // ========================
    // Top-Level Drives (This PC)
    // ========================
    {
      path: DRIVE_C,
      name: 'CM1 Emulator (C:)',
      parentPath: THIS_PC_ROOT,
      kind: 'drive',
      sizeLabel: '1.00 TB NVMe',
      sizeBytes: 1 * TB,
      modifiedAt: 'System Boot',
      driveLetter: 'C:',
    },
    {
      path: DRIVE_D,
      name: 'SimArchive (D:)',
      parentPath: THIS_PC_ROOT,
      kind: 'drive',
      sizeLabel: '4.00 TB RAID-0',
      sizeBytes: 4 * TB,
      modifiedAt: 'High-Speed Scratch',
      driveLetter: 'D:',
    },
    {
      path: DRIVE_E,
      name: 'ObsVault (E:)',
      parentPath: THIS_PC_ROOT,
      kind: 'drive',
      sizeLabel: '512 GB Archive',
      sizeBytes: 512 * GB,
      modifiedAt: 'Removable / Obs',
      driveLetter: 'E:',
    },

    // ========================
    // C:/ Root Directories
    // ========================
    {
      path: CM1_BASE,
      name: 'CM1',
      parentPath: DRIVE_C,
      kind: 'folder',
      sizeLabel: '1 item',
      modifiedAt: 'Today',
    },
    {
      path: PROGRAM_FILES,
      name: 'Program Files',
      parentPath: DRIVE_C,
      kind: 'folder',
      sizeLabel: '7 apps',
      modifiedAt: 'System',
    },
    {
      path: 'C:/Users',
      name: 'Users',
      parentPath: DRIVE_C,
      kind: 'folder',
      sizeLabel: '1 profile',
      modifiedAt: 'System',
    },
    {
      path: ATMOS_SYS,
      name: 'AtmosOS',
      parentPath: DRIVE_C,
      kind: 'folder',
      sizeLabel: 'System32',
      modifiedAt: 'OS Kernel',
    },
    {
      path: 'C:/AtmosOS/System32',
      name: 'System32',
      parentPath: ATMOS_SYS,
      kind: 'folder',
      sizeLabel: '5 files',
      modifiedAt: 'OS Core',
    },

    // ========================
    // C:/AtmosOS/System32
    // ========================
    {
      path: 'C:/AtmosOS/System32/atmos_kernel.sys',
      name: 'atmos_kernel.sys',
      parentPath: 'C:/AtmosOS/System32',
      kind: 'config',
      sizeLabel: '148.2 MB',
      sizeBytes: Math.round(148.2 * 1024 * 1024),
      modifiedAt: 'OS Build 24H2',
      content:
        'CM1 Emulator Kernel v24.11\nScheduler: Real-Time MPI + WebGL2 Raymarch Compositor\nAudio Subsystem: WebAudio PC Switch Synth\nFilesystem: Virtual NTFS/ReFS Multi-Drive Driver',
    },
    {
      path: 'C:/AtmosOS/System32/webgl2_raymarch.dll',
      name: 'webgl2_raymarch.dll',
      parentPath: 'C:/AtmosOS/System32',
      kind: 'config',
      sizeLabel: '64.5 MB',
      sizeBytes: Math.round(64.5 * 1024 * 1024),
      modifiedAt: 'GPU Driver',
      content: 'GLSL ES 3.00 Volumetric Raymarcher & Marching Tetrahedra Isosurface Driver',
    },
    {
      path: 'C:/AtmosOS/System32/netcdf4_io.dll',
      name: 'netcdf4_io.dll',
      parentPath: 'C:/AtmosOS/System32',
      kind: 'config',
      sizeLabel: '38.4 MB',
      sizeBytes: Math.round(38.4 * 1024 * 1024),
      modifiedAt: 'I/O Library',
      content: 'NetCDF-3 / CDF-5 / HDF5 Classic Unidata Binary Stream Parser',
    },
    {
      path: 'C:/AtmosOS/System32/openmpi_core.dll',
      name: 'openmpi_core.dll',
      parentPath: 'C:/AtmosOS/System32',
      kind: 'config',
      sizeLabel: '82.0 MB',
      sizeBytes: Math.round(82.0 * 1024 * 1024),
      modifiedAt: 'MPI Runtime',
      content: `Active MPI Ranks: ${files.precompiled.mpiRanks}\nOpenMP Threads/Rank: ${files.precompiled.ompThreads}\nCompiler: ${files.precompiled.compiler}`,
    },
    {
      path: 'C:/AtmosOS/System32/boot_config.ini',
      name: 'boot_config.ini',
      parentPath: 'C:/AtmosOS/System32',
      kind: 'config',
      sizeLabel: '1.2 KB',
      sizeBytes: 1240,
      modifiedAt: 'Boot Config',
      content:
        '[CM1Emulator]\nHostname=CM1-EMULATOR-01\nMemory=64GB DDR5-6000\nBootDrive=C:\\\nScratchRaid=D:\\\nObsArchive=E:\\\nDefaultViewer=VisItor 3D',
    },

    // ========================
    // C:/Program Files
    // ========================
    {
      path: `${PROGRAM_FILES}/VisItor 3D`,
      name: 'VisItor 3D',
      parentPath: PROGRAM_FILES,
      kind: 'folder',
      sizeLabel: '2 items',
      modifiedAt: 'Installed',
    },
    {
      path: `${PROGRAM_FILES}/VisItor 3D/visitor3d.exe`,
      name: 'visitor3d.exe',
      parentPath: `${PROGRAM_FILES}/VisItor 3D`,
      kind: 'app',
      sizeLabel: '412.0 MB',
      sizeBytes: Math.round(412 * 1024 * 1024),
      modifiedAt: 'LLNL VisIt Port',
      launchAppId: 'visitor',
      content: 'VisItor 3D — Interactive CM1 Volumetric, Isosurface, ThreeSlice & 3D Annotation Suite.',
    },
    {
      path: `${PROGRAM_FILES}/VisItor 3D/color_tables.cfg`,
      name: 'color_tables.cfg',
      parentPath: `${PROGRAM_FILES}/VisItor 3D`,
      kind: 'config',
      sizeLabel: '48.6 KB',
      sizeBytes: 49760,
      modifiedAt: 'Synced',
      content: 'Built-in + StormCord Palettes: NEXRAD WSR-88D, AWIPS N0Q/SRM, SamBV, Vorticity ORF, Cloud/Ice.',
    },
    {
      path: `${PROGRAM_FILES}/SHARPvue`,
      name: 'SHARPvue',
      parentPath: PROGRAM_FILES,
      kind: 'folder',
      sizeLabel: '1 item',
      modifiedAt: 'Installed',
    },
    {
      path: `${PROGRAM_FILES}/SHARPvue/sharpvue.exe`,
      name: 'sharpvue.exe',
      parentPath: `${PROGRAM_FILES}/SHARPvue`,
      kind: 'app',
      sizeLabel: '186.4 MB',
      sizeBytes: Math.round(186.4 * 1024 * 1024),
      modifiedAt: 'Installed',
      launchAppId: 'sharpvue',
      content: 'SHARPvue — Skew-T Log-P Thermodynamic & Bunkers Storm-Relative Hodograph Analyzer.',
    },
    {
      path: `${PROGRAM_FILES}/StormShell`,
      name: 'StormShell',
      parentPath: PROGRAM_FILES,
      kind: 'folder',
      sizeLabel: '1 item',
      modifiedAt: 'Installed',
    },
    {
      path: `${PROGRAM_FILES}/StormShell/stormshell.exe`,
      name: 'stormshell.exe',
      parentPath: `${PROGRAM_FILES}/StormShell`,
      kind: 'app',
      sizeLabel: '94.2 MB',
      sizeBytes: Math.round(94.2 * 1024 * 1024),
      modifiedAt: 'Installed',
      launchAppId: 'shell',
      content: 'Windows StormShell — CM1r21.1 MPI Execution Terminal & Live NetCDF Output Streamer.',
    },
    {
      path: `${PROGRAM_FILES}/StormCord`,
      name: 'StormCord',
      parentPath: PROGRAM_FILES,
      kind: 'folder',
      sizeLabel: '1 item',
      modifiedAt: 'Installed',
    },
    {
      path: `${PROGRAM_FILES}/StormCord/stormcord.exe`,
      name: 'stormcord.exe',
      parentPath: `${PROGRAM_FILES}/StormCord`,
      kind: 'app',
      sizeLabel: '245.0 MB',
      sizeBytes: Math.round(245 * 1024 * 1024),
      modifiedAt: 'Installed',
      launchAppId: 'discord',
      content: 'StormCord — StormLab CM1 Community, Shared Namelists, Soundings, Palettes & Sim Videos.',
    },
    {
      path: `${PROGRAM_FILES}/NamelistPad`,
      name: 'NamelistPad',
      parentPath: PROGRAM_FILES,
      kind: 'folder',
      sizeLabel: '1 item',
      modifiedAt: 'Installed',
    },
    {
      path: `${PROGRAM_FILES}/NamelistPad/namelistpad.exe`,
      name: 'namelistpad.exe',
      parentPath: `${PROGRAM_FILES}/NamelistPad`,
      kind: 'app',
      sizeLabel: '112.0 MB',
      sizeBytes: Math.round(112 * 1024 * 1024),
      modifiedAt: 'Installed',
      launchAppId: 'editor',
      content: 'NamelistPad — Fortran Namelist, Input Sounding, Makefile & CM1 Binary Profile Editor.',
    },
    {
      path: `${PROGRAM_FILES}/Skygle Browser`,
      name: 'Skygle Browser',
      parentPath: PROGRAM_FILES,
      kind: 'folder',
      sizeLabel: '1 item',
      modifiedAt: 'Installed',
    },
    {
      path: `${PROGRAM_FILES}/Skygle Browser/skygle.exe`,
      name: 'skygle.exe',
      parentPath: `${PROGRAM_FILES}/Skygle Browser`,
      kind: 'app',
      sizeLabel: '318.5 MB',
      sizeBytes: Math.round(318.5 * 1024 * 1024),
      modifiedAt: 'Installed',
      launchAppId: 'browser',
      content: 'Skygle Browser — Atmospheric Science Search Portal & StormTube Video Hub.',
    },
    {
      path: `${PROGRAM_FILES}/Task Manager`,
      name: 'Task Manager',
      parentPath: PROGRAM_FILES,
      kind: 'folder',
      sizeLabel: '1 item',
      modifiedAt: 'Installed',
    },
    {
      path: `${PROGRAM_FILES}/Task Manager/taskmgr.exe`,
      name: 'taskmgr.exe',
      parentPath: `${PROGRAM_FILES}/Task Manager`,
      kind: 'app',
      sizeLabel: '24.8 MB',
      sizeBytes: Math.round(24.8 * 1024 * 1024),
      modifiedAt: 'Installed',
      launchAppId: 'sysmon',
      content: 'CM1 Emulator Task Manager — Real-Time CPU, WebGL2 GPU, Memory & MPI Rank Monitor.',
    },

    // ========================
    // C:/Users/Researcher
    // ========================
    {
      path: USER_HOME,
      name: 'Researcher',
      parentPath: 'C:/Users',
      kind: 'folder',
      sizeLabel: '4 folders',
      modifiedAt: 'Today',
    },
    {
      path: USER_DESKTOP,
      name: 'Desktop',
      parentPath: USER_HOME,
      kind: 'folder',
      sizeLabel: '4 shortcuts',
      modifiedAt: 'Today',
    },
    {
      path: USER_DOCS,
      name: 'Documents',
      parentPath: USER_HOME,
      kind: 'folder',
      sizeLabel: '2 items',
      modifiedAt: 'Today',
    },
    {
      path: USER_NOTES_DIR,
      name: 'Research Notes',
      parentPath: USER_DOCS,
      kind: 'folder',
      sizeLabel: `${labNotes.length} notes`,
      modifiedAt: 'LabNotes',
    },
    {
      path: USER_DOWNLOADS,
      name: 'Downloads',
      parentPath: USER_HOME,
      kind: 'folder',
      sizeLabel: `${downloadedFiles.length + 1} items`,
      modifiedAt: 'Today',
    },
    {
      path: USER_PICTURES,
      name: 'Pictures',
      parentPath: USER_HOME,
      kind: 'folder',
      sizeLabel: '2 items',
      modifiedAt: 'Today',
    },

    // Desktop shortcuts
    {
      path: `${USER_DESKTOP}/VisItor 3D.lnk`,
      name: 'VisItor 3D.lnk',
      parentPath: USER_DESKTOP,
      kind: 'app',
      sizeLabel: '2 KB',
      sizeBytes: 2048,
      modifiedAt: 'Shortcut',
      launchAppId: 'visitor',
      content: 'Desktop Shortcut -> C:\\Program Files\\VisItor 3D\\visitor3d.exe',
    },
    {
      path: `${USER_DESKTOP}/StormShell.lnk`,
      name: 'StormShell.lnk',
      parentPath: USER_DESKTOP,
      kind: 'app',
      sizeLabel: '2 KB',
      sizeBytes: 2048,
      modifiedAt: 'Shortcut',
      launchAppId: 'shell',
      content: 'Desktop Shortcut -> C:\\Program Files\\StormShell\\stormshell.exe',
    },
    {
      path: `${USER_DESKTOP}/SHARPvue.lnk`,
      name: 'SHARPvue.lnk',
      parentPath: USER_DESKTOP,
      kind: 'app',
      sizeLabel: '2 KB',
      sizeBytes: 2048,
      modifiedAt: 'Shortcut',
      launchAppId: 'sharpvue',
      content: 'Desktop Shortcut -> C:\\Program Files\\SHARPvue\\sharpvue.exe',
    },
    {
      path: `${USER_DESKTOP}/workstation_specs.txt`,
      name: 'workstation_specs.txt',
      parentPath: USER_DESKTOP,
      kind: 'text',
      sizeLabel: '512 B',
      sizeBytes: 512,
      modifiedAt: 'System',
      content:
        'CM1 Emulator Mesoscale Workstation\nCPU: 16-Thread Workstation Processor\nRAM: 64.0 GB DDR5\nNVMe C:\\: 1.00 TB System & CM1 Workspace\nRAID D:\\: 4.00 TB Case Archive & Sim Scratch\nVault E:\\: 512 GB SPC Soundings & NEXRAD Level-II',
    },

    // Documents & Research Notes
    {
      path: `${USER_DOCS}/cm1_best_practices.txt`,
      name: 'cm1_best_practices.txt',
      parentPath: USER_DOCS,
      kind: 'text',
      sizeLabel: '680 B',
      sizeBytes: 680,
      modifiedAt: 'Guide',
      content:
        'CM1 Supercell Simulation Tips:\n- Domain width >= 160-200 km keeps cold pool & anvil inside lateral bounds.\n- Set ptype=5 (Morrison 2-moment) for realistic hail/cloud-ice anvil differentiation.\n- Use StormShell ".\\cm1.exe" then explicitly open or load cm1out_*.nc in VisItor 3D.',
    },
    ...labNotes.map((note) => {
      const safeName = note.title.replace(/[^a-z0-9._-]+/gi, '_') + '.md';
      return {
        path: `${USER_NOTES_DIR}/${safeName}`,
        name: safeName,
        parentPath: USER_NOTES_DIR,
        kind: 'text' as const,
        sizeLabel: `${note.body.length} B`,
        sizeBytes: note.body.length,
        modifiedAt: note.updatedAt,
        content: `# ${note.title}\nCategory: ${note.category}\n${note.snapshotMeta ? `Meta: ${note.snapshotMeta}\n` : ''}\n${note.body}`,
        launchAppId: 'notes' as const,
      };
    }),

    // User Pictures
    {
      path: `${USER_PICTURES}/supercell_dusk_wallpaper.jpg`,
      name: 'supercell_dusk_wallpaper.jpg',
      parentPath: USER_PICTURES,
      kind: 'image',
      sizeLabel: '4.2 MB',
      sizeBytes: Math.round(4.2 * 1024 * 1024),
      modifiedAt: 'Wallpaper',
      content: 'CM1 Emulator Desktop Wallpaper (16:9 Plains Supercell at Dusk).',
    },
    {
      path: `${USER_PICTURES}/visitor_captures_readme.txt`,
      name: 'visitor_captures_readme.txt',
      parentPath: USER_PICTURES,
      kind: 'text',
      sizeLabel: '340 B',
      sizeBytes: 340,
      modifiedAt: 'Info',
      content:
        'Use the Camera (Save PNG) button inside VisItor 3D to export high-resolution PNG snapshots of your 3D storms, slices, and floating volume markers.',
    },

    // User Downloads mirror + readme
    {
      path: `${USER_DOWNLOADS}/stormcord_sync_info.txt`,
      name: 'stormcord_sync_info.txt',
      parentPath: USER_DOWNLOADS,
      kind: 'text',
      sizeLabel: '280 B',
      sizeBytes: 280,
      modifiedAt: 'Info',
      content:
        'Files downloaded from StormCord (namelists, soundings, color palettes) appear both here and in C:\\CM1\\cm1r21.1\\Downloads for quick replacement into run\\.',
    },

    // ========================
    // C:/CM1/cm1r21.1 (Full CM1 Workspace)
    // ========================
    {
      path: CM1_ROOT,
      name: 'cm1r21.1',
      parentPath: CM1_BASE,
      kind: 'folder',
      sizeLabel: '5 items',
      modifiedAt: 'Today',
    },
    {
      path: CM1_SRC,
      name: 'src',
      parentPath: CM1_ROOT,
      kind: 'folder',
      sizeLabel: '1 item',
      modifiedAt: 'Today',
    },
    {
      path: CM1_RUN,
      name: 'run',
      parentPath: CM1_ROOT,
      kind: 'folder',
      sizeLabel: '5 items',
      modifiedAt: 'Today',
    },
    {
      path: CM1_DOWNLOADS,
      name: 'Downloads',
      parentPath: CM1_ROOT,
      kind: 'folder',
      sizeLabel: `${downloadedFiles.length} file${downloadedFiles.length === 1 ? '' : 's'}`,
      modifiedAt: 'StormCord',
    },
    {
      path: `${CM1_ROOT}/Makefile`,
      name: 'Makefile',
      parentPath: CM1_ROOT,
      kind: 'makefile',
      sizeLabel: `${files.makefileText.length} B`,
      sizeBytes: files.makefileText.length,
      modifiedAt: 'Today',
      content: files.makefileText,
    },
    {
      path: `${CM1_ROOT}/README.TXT`,
      name: 'README.TXT',
      parentPath: CM1_ROOT,
      kind: 'text',
      sizeLabel: `${DEFAULT_README_TEXT.length} B`,
      sizeBytes: DEFAULT_README_TEXT.length,
      modifiedAt: 'Today',
      content: DEFAULT_README_TEXT,
    },
    {
      path: `${CM1_SRC}/param.F`,
      name: 'param.F',
      parentPath: CM1_SRC,
      kind: 'fortran',
      sizeLabel: `${files.paramFText.length} B`,
      sizeBytes: files.paramFText.length,
      modifiedAt: 'Today',
      content: files.paramFText,
    },
    {
      path: `${CM1_RUN}/cm1.exe`,
      name: 'cm1.exe',
      parentPath: CM1_RUN,
      kind: 'binary',
      sizeLabel: `${files.precompiled.compiler} · ${files.precompiled.mpiRanks} ranks`,
      sizeBytes: Math.round(48.6 * 1024 * 1024),
      modifiedAt: 'Precompiled',
    },
    {
      path: `${CM1_RUN}/namelist.input`,
      name: 'namelist.input',
      parentPath: CM1_RUN,
      kind: 'namelist',
      sizeLabel: `${files.namelistText.length} B`,
      sizeBytes: files.namelistText.length,
      modifiedAt: 'Active',
      content: files.namelistText,
    },
    {
      path: `${CM1_RUN}/input_sounding`,
      name: 'input_sounding',
      parentPath: CM1_RUN,
      kind: 'sounding',
      sizeLabel: `${files.soundingText.length} B`,
      sizeBytes: files.soundingText.length,
      modifiedAt: 'Active',
      content: files.soundingText,
    },
    {
      path: `${CM1_RUN}/sharppy_obs.txt`,
      name: 'sharppy_obs.txt',
      parentPath: CM1_RUN,
      kind: 'sharppy',
      sizeLabel: `${files.sharppyText.length} B`,
      sizeBytes: files.sharppyText.length,
      modifiedAt: 'Ready',
      content: files.sharppyText,
    },
    {
      path: CM1_OUT,
      name: 'cm1out',
      parentPath: CM1_RUN,
      kind: 'folder',
      sizeLabel: `${ncCount} .nc files`,
      modifiedAt: 'Output',
    },

    // ========================
    // D:/ SimArchive (4 TB RAID-0)
    // ========================
    {
      path: 'D:/Historical_Cases',
      name: 'Historical_Cases',
      parentPath: DRIVE_D,
      kind: 'folder',
      sizeLabel: '3 cases',
      modifiedAt: 'Archive',
    },
    {
      path: 'D:/CM1_Scratch',
      name: 'CM1_Scratch',
      parentPath: DRIVE_D,
      kind: 'folder',
      sizeLabel: simDataset ? `${simDataset.timesteps.length} active chunks` : 'Idle',
      modifiedAt: 'Scratch RAID',
    },
    {
      path: 'D:/VisItor_Exports',
      name: 'VisItor_Exports',
      parentPath: DRIVE_D,
      kind: 'folder',
      sizeLabel: '1 item',
      modifiedAt: 'Exports',
    },
    {
      path: 'D:/Historical_Cases/2013_Moore_EF5_Summary.txt',
      name: '2013_Moore_EF5_Summary.txt',
      parentPath: 'D:/Historical_Cases',
      kind: 'text',
      sizeLabel: '1.4 KB',
      sizeBytes: 1420,
      modifiedAt: 'Case Study',
      content:
        'Case: 20 May 2013 Moore, OK EF5 Tornadic Supercell\nDomain Recommendation: 200x200x20 km, dx=250m\nEnvironment: MLCAPE ~4200 J/kg, 0-3km SRH 410 m2/s2\nSee E:\\SPC_Soundings\\KOUN_130520_18Z.txt to load sounding in SHARPvue.',
    },
    {
      path: 'D:/Historical_Cases/2011_El_Reno_Archive.tar.zst',
      name: '2011_El_Reno_Archive.tar.zst',
      parentPath: 'D:/Historical_Cases',
      kind: 'archive',
      sizeLabel: '482.5 GB',
      sizeBytes: Math.round(482.5 * GB),
      modifiedAt: 'Case Archive',
      content: 'Compressed NetCDF-4 multi-member ensemble archive for 24 May 2011 El Reno - Piedmont EF5.',
    },
    {
      path: 'D:/Historical_Cases/2022_Andover_Ensemble.tar.zst',
      name: '2022_Andover_Ensemble.tar.zst',
      parentPath: 'D:/Historical_Cases',
      kind: 'archive',
      sizeLabel: '294.0 GB',
      sizeBytes: Math.round(294.0 * GB),
      modifiedAt: 'Case Archive',
      content: 'Compressed CM1r21 high-resolution 125m LES ensemble for 29 Apr 2022 Andover, KS EF3.',
    },
    {
      path: 'D:/CM1_Scratch/domain_cache.bin',
      name: 'domain_cache.bin',
      parentPath: 'D:/CM1_Scratch',
      kind: 'config',
      sizeLabel: simDataset ? `${Math.max(2, simDataset.timesteps.length * 1.4).toFixed(1)} GB` : '512.0 MB',
      sizeBytes: simDataset
        ? Math.round(simDataset.timesteps.length * 1.4 * GB)
        : 512 * 1024 * 1024,
      modifiedAt: simDataset ? 'Active Sim Cache' : 'Standby',
      content: simDataset
        ? `Active CM1 MPI memory-mapped scratch buffer (${simDataset.grid.nx}x${simDataset.grid.ny}x${simDataset.grid.nz}, ${simDataset.timesteps.length} output frames).`
        : 'Pre-allocated CM1 MPI scratch buffer (idle).',
    },
    {
      path: 'D:/VisItor_Exports/export_manifest.txt',
      name: 'export_manifest.txt',
      parentPath: 'D:/VisItor_Exports',
      kind: 'text',
      sizeLabel: '420 B',
      sizeBytes: 420,
      modifiedAt: 'Manifest',
      content: 'VisItor 3D Export Manifest\nSupported Outputs: PNG Viewport Snapshots, 1D Lineout CSV Profiles, NetCDF-3 / Share URLs.',
    },

    // ========================
    // E:/ ObsVault (512 GB Archive)
    // ========================
    {
      path: 'E:/SPC_Soundings',
      name: 'SPC_Soundings',
      parentPath: DRIVE_E,
      kind: 'folder',
      sizeLabel: '3 profiles',
      modifiedAt: 'NOAA/SPC',
    },
    {
      path: 'E:/NEXRAD_Level2',
      name: 'NEXRAD_Level2',
      parentPath: DRIVE_E,
      kind: 'folder',
      sizeLabel: '2 volumes',
      modifiedAt: 'WSR-88D',
    },
    {
      path: 'E:/Color_Palettes',
      name: 'Color_Palettes',
      parentPath: DRIVE_E,
      kind: 'folder',
      sizeLabel: '2 specs',
      modifiedAt: 'Reference',
    },
    {
      path: 'E:/SPC_Soundings/KOUN_130520_18Z.txt',
      name: 'KOUN_130520_18Z.txt',
      parentPath: 'E:/SPC_Soundings',
      kind: 'sharppy',
      sizeLabel: `${ARCHIVE_SOUNDING_MOORE.length} B`,
      sizeBytes: ARCHIVE_SOUNDING_MOORE.length,
      modifiedAt: '2013-05-20',
      content: ARCHIVE_SOUNDING_MOORE,
    },
    {
      path: 'E:/SPC_Soundings/KOUN_990503_23Z.txt',
      name: 'KOUN_990503_23Z.txt',
      parentPath: 'E:/SPC_Soundings',
      kind: 'sharppy',
      sizeLabel: `${ARCHIVE_SOUNDING_BRIDGE_CREEK.length} B`,
      sizeBytes: ARCHIVE_SOUNDING_BRIDGE_CREEK.length,
      modifiedAt: '1999-05-03',
      content: ARCHIVE_SOUNDING_BRIDGE_CREEK,
    },
    {
      path: 'E:/SPC_Soundings/KDDC_160524_22Z.txt',
      name: 'KDDC_160524_22Z.txt',
      parentPath: 'E:/SPC_Soundings',
      kind: 'sharppy',
      sizeLabel: `${ARCHIVE_SOUNDING_DODGE_CITY.length} B`,
      sizeBytes: ARCHIVE_SOUNDING_DODGE_CITY.length,
      modifiedAt: '2016-05-24',
      content: ARCHIVE_SOUNDING_DODGE_CITY,
    },
    {
      path: 'E:/NEXRAD_Level2/KTLX_20130520_2005Z.ar2v',
      name: 'KTLX_20130520_2005Z.ar2v',
      parentPath: 'E:/NEXRAD_Level2',
      kind: 'archive',
      sizeLabel: '98.4 GB',
      sizeBytes: Math.round(98.4 * GB),
      modifiedAt: 'Radar Archive',
      content: 'WSR-88D Level-II Base Data Bundle (KTLX Twin Lakes OK Supercell Archive).',
    },
    {
      path: 'E:/NEXRAD_Level2/KFDR_20110524_2110Z.ar2v',
      name: 'KFDR_20110524_2110Z.ar2v',
      parentPath: 'E:/NEXRAD_Level2',
      kind: 'archive',
      sizeLabel: '96.0 GB',
      sizeBytes: Math.round(96.0 * GB),
      modifiedAt: 'Radar Archive',
      content: 'WSR-88D Level-II Base Data Bundle (KFDR Frederick OK Violent Tornado Archive).',
    },
    {
      path: 'E:/Color_Palettes/WSR88D_Reference.txt',
      name: 'WSR88D_Reference.txt',
      parentPath: 'E:/Color_Palettes',
      kind: 'text',
      sizeLabel: '620 B',
      sizeBytes: 620,
      modifiedAt: 'Reference',
      content:
        'AWIPS-II / NWS WSR-88D & SamBV Palette Standards:\n- N0Q Base Reflectivity: -30 to +85 dBZ\n- SRM / Base Velocity: -64 to +64 m/s (green inbound / red outbound / purple RF folding)\n- SamBV Radial Velocity: -200 to +200 MPH\nDownload live palettes inside StormCord -> #color-palettes.',
    },
    {
      path: 'E:/Color_Palettes/Orf_Vorticity_Spec.txt',
      name: 'Orf_Vorticity_Spec.txt',
      parentPath: 'E:/Color_Palettes',
      kind: 'text',
      sizeLabel: '480 B',
      sizeBytes: 480,
      modifiedAt: 'Reference',
      content:
        'Vertical Vorticity (zvort) Isosurface & Volume Palette:\n- Threshold: >= 0.012 s^-1 highlights mesocyclone & low-level tornado vortex core.\n- Recommended VisItor 3D pairing: White translucent qc+qi cloud contour + Crimson/Amber zvort core.',
    },
  ];

  // Add live simulation outputs first
  if (simDataset) {
    simDataset.timesteps.forEach((ts, idx) => {
      const padded = String(ts.fileNumber ?? idx + 1).padStart(6, '0');
      const vCount = simDataset.grid.nx * simDataset.grid.ny * simDataset.grid.nz;
      const bytes = Math.max(1024 * 1024, vCount * 6 * 4);
      const mb = Math.max(1, Math.round(bytes / (1024 * 1024)));
      entries.push({
        path: `${CM1_OUT}/cm1out_${padded}.nc`,
        name: `cm1out_${padded}.nc`,
        parentPath: CM1_OUT,
        kind: 'netcdf',
        sizeLabel: `${mb} MB · t=${Math.round(ts.timeSec)}s`,
        sizeBytes: bytes,
        modifiedAt: 'Sim Output',
        datasetRef: simDataset,
        timestepIdx: idx,
      });
    });
  }

  // Add user-imported .nc files
  importedDatasets.forEach((ds) => {
    const cleanName = ds.name.endsWith('.nc') ? ds.name : `${ds.name}.nc`;
    const vCount = ds.grid.nx * ds.grid.ny * ds.grid.nz * Math.max(1, ds.timesteps.length);
    const bytes = Math.max(2 * 1024 * 1024, vCount * 6 * 4);
    entries.push({
      path: `${CM1_OUT}/${cleanName}`,
      name: cleanName,
      parentPath: CM1_OUT,
      kind: 'netcdf',
      sizeLabel: `${ds.grid.nx}×${ds.grid.ny}×${ds.grid.nz} · ${ds.timesteps.length}t`,
      sizeBytes: bytes,
      modifiedAt: 'Imported',
      datasetRef: ds,
      timestepIdx: Math.max(0, ds.timesteps.length - 1),
    });
  });

  // Add virtual StormCord downloads inside C:/CM1/cm1r21.1/Downloads AND mirror in C:/Users/Researcher/Downloads
  downloadedFiles.forEach((df) => {
    entries.push({
      path: `${CM1_DOWNLOADS}/${df.name}`,
      name: df.name,
      parentPath: CM1_DOWNLOADS,
      kind: df.kind,
      sizeLabel: `${df.content.length} B`,
      sizeBytes: df.content.length,
      modifiedAt: df.downloadedAt,
      content: df.content,
      isDownloaded: true,
      downloadedId: df.id,
    });
    entries.push({
      path: `${USER_DOWNLOADS}/${df.name}`,
      name: df.name,
      parentPath: USER_DOWNLOADS,
      kind: df.kind,
      sizeLabel: `${df.content.length} B`,
      sizeBytes: df.content.length,
      modifiedAt: df.downloadedAt,
      content: df.content,
      isDownloaded: true,
      downloadedId: df.id,
    });
  });

  // Add user-created custom folders & files
  customFiles.forEach((cf) => {
    const fullPath = cf.parentPath.endsWith('/')
      ? `${cf.parentPath}${cf.name}`
      : `${cf.parentPath}/${cf.name}`;
    const bytes = cf.kind === 'folder' ? 0 : (cf.content?.length ?? 0);
    entries.push({
      path: fullPath,
      name: cf.name,
      parentPath: cf.parentPath,
      kind: cf.kind,
      sizeLabel: cf.kind === 'folder' ? 'Folder' : formatBytes(bytes),
      sizeBytes: bytes,
      modifiedAt: cf.createdAt,
      content: cf.content,
      isCustom: true,
      customId: cf.id,
    });
  });

  return entries;
}

export function computeDriveCapacities(
  entries: VFileEntry[],
  simDataset: CM1Dataset | null,
  importedDatasets: CM1Dataset[]
): VirtualDriveInfo[] {
  // C: 1.00 TB NVMe System & CM1 Drive
  const cTotal = 1 * TB;
  const cSystemBase = 118.4 * GB; // CM1 Emulator + Intel oneAPI + VisItor + Program Files
  let cNetcdfBytes = 0;
  let cUserDocsBytes = 0;

  entries.forEach((e) => {
    if (!e.path.startsWith('C:/') || e.kind === 'drive' || e.kind === 'folder') return;
    const sz = e.sizeBytes ?? 0;
    if (e.kind === 'netcdf') cNetcdfBytes += sz;
    else if (e.isDownloaded || e.isCustom || e.path.startsWith(USER_HOME)) cUserDocsBytes += sz;
  });

  // Scale NetCDF display impact realistically on disk (each CM1 3D multi-variable frame ~ 120-450 MB full float64)
  const simFrameCount = simDataset?.timesteps.length ?? 0;
  const impFrameCount = importedDatasets.reduce((sum, d) => sum + d.timesteps.length, 0);
  const cNetcdfDiskBytes = Math.max(cNetcdfBytes, (simFrameCount + impFrameCount) * 320 * 1024 * 1024);
  const cUsed = Math.min(cTotal, cSystemBase + cNetcdfDiskBytes + cUserDocsBytes);

  // D: 4.00 TB SimArchive RAID-0
  const dTotal = 4 * TB;
  const dArchiveBase = 1.42 * TB; // Historical Cases & Multi-member Ensembles
  let dScratchBytes = 0;
  entries.forEach((e) => {
    if (!e.path.startsWith('D:/') || e.kind === 'drive' || e.kind === 'folder') return;
    if (e.path.startsWith('D:/CM1_Scratch') || e.isCustom) {
      dScratchBytes += e.sizeBytes ?? 0;
    }
  });
  const dUsed = Math.min(dTotal, dArchiveBase + dScratchBytes);

  // E: 512 GB ObsVault Archive
  const eTotal = 512 * GB;
  const eObsBase = 194.4 * GB; // NEXRAD Level-II + SPC Soundings
  let eCustomBytes = 0;
  entries.forEach((e) => {
    if (!e.path.startsWith('E:/') || e.kind === 'drive' || e.kind === 'folder') return;
    if (e.isCustom) eCustomBytes += e.sizeBytes ?? 0;
  });
  const eUsed = Math.min(eTotal, eObsBase + eCustomBytes);

  return [
    {
      id: 'C:',
      letter: 'C:',
      name: 'CM1 Emulator (C:)',
      path: DRIVE_C,
      filesystem: 'NTFS',
      driveType: 'NVMe PCIe 4.0 SSD',
      totalBytes: cTotal,
      usedBytes: cUsed,
      freeBytes: Math.max(0, cTotal - cUsed),
      usedPct: Math.min(100, (cUsed / cTotal) * 100),
      breakdown: [
        { label: 'CM1 Emulator & Apps', bytes: cSystemBase, color: '#0078D4' },
        { label: `CM1 NetCDF (.nc × ${simFrameCount + impFrameCount})`, bytes: cNetcdfDiskBytes, color: '#10B981' },
        { label: 'Users, Notes & Downloads', bytes: Math.max(48 * 1024 * 1024, cUserDocsBytes), color: '#F59E0B' },
      ],
    },
    {
      id: 'D:',
      letter: 'D:',
      name: 'SimArchive (D:)',
      path: DRIVE_D,
      filesystem: 'ReFS',
      driveType: 'RAID-0 Scratch Array',
      totalBytes: dTotal,
      usedBytes: dUsed,
      freeBytes: Math.max(0, dTotal - dUsed),
      usedPct: Math.min(100, (dUsed / dTotal) * 100),
      breakdown: [
        { label: 'Historical CM1 Archives', bytes: dArchiveBase, color: '#8B5CF6' },
        { label: 'Active Sim Scratch & Custom', bytes: dScratchBytes, color: '#06B6D4' },
      ],
    },
    {
      id: 'E:',
      letter: 'E:',
      name: 'ObsVault (E:)',
      path: DRIVE_E,
      filesystem: 'NTFS',
      driveType: 'Obs & Radar Vault',
      totalBytes: eTotal,
      usedBytes: eUsed,
      freeBytes: Math.max(0, eTotal - eUsed),
      usedPct: Math.min(100, (eUsed / eTotal) * 100),
      breakdown: [
        { label: 'NEXRAD Level-II & SPC Obs', bytes: eObsBase, color: '#EC4899' },
        { label: 'User Added Files', bytes: eCustomBytes, color: '#F59E0B' },
      ],
    },
  ];
}
