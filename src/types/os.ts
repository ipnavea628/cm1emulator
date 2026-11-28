import type { CM1Dataset } from './cm1';
import type { ColorTable, VisItVariable } from './visit';

export type OSAppId =
  | 'explorer'
  | 'editor'
  | 'shell'
  | 'discord'
  | 'sharpvue'
  | 'visitor'
  | 'browser'
  | 'sysmon'
  | 'notes';

export interface OSWindowState {
  id: OSAppId;
  title: string;
  isOpen: boolean;
  isMinimized: boolean;
  isMaximized: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
}

export type VFileKind =
  | 'folder'
  | 'drive'
  | 'namelist'
  | 'sounding'
  | 'sharppy'
  | 'palette'
  | 'fortran'
  | 'makefile'
  | 'binary'
  | 'netcdf'
  | 'text'
  | 'app'
  | 'config'
  | 'image'
  | 'archive';

export interface DownloadedVirtualFile {
  id: string;
  name: string;
  kind: 'namelist' | 'sounding' | 'sharppy' | 'palette';
  content: string;
  sourceTitle: string;
  downloadedAt: string;
}

export interface CustomVirtualFile {
  id: string;
  name: string;
  parentPath: string;
  kind: 'folder' | 'text' | 'namelist' | 'sounding';
  content?: string;
  createdAt: string;
}

export interface VirtualDriveBreakdown {
  label: string;
  bytes: number;
  color: string;
}

export interface VirtualDriveInfo {
  id: string;
  letter: string;
  name: string;
  path: string;
  filesystem: 'NTFS' | 'ReFS';
  driveType: string;
  totalBytes: number;
  usedBytes: number;
  freeBytes: number;
  usedPct: number;
  breakdown: VirtualDriveBreakdown[];
}

export interface VFileEntry {
  path: string; // e.g. 'C:/CM1/cm1r21.1/run/namelist.input'
  name: string;
  parentPath: string;
  kind: VFileKind;
  sizeLabel: string;
  sizeBytes?: number;
  modifiedAt: string;
  content?: string;
  datasetRef?: CM1Dataset;
  timestepIdx?: number;
  isDownloaded?: boolean;
  downloadedId?: string;
  isCustom?: boolean;
  customId?: string;
  launchAppId?: OSAppId;
  driveLetter?: string;
}

export interface PrecompiledCM1Profile {
  version: string;
  compiler: 'ifx' | 'gfortran' | 'nvfortran';
  optFlags: string;
  precision: 'single32' | 'double64';
  mpiRanks: number;
  ompThreads: number;
  netcdfFormat: 'netcdf4-classic' | 'netcdf3' | 'cdf5';
  timeAccel: number;
}

export interface StormCordAttachment {
  id: string;
  title: string;
  subtitle: string;
  tags: string[];
  namelistText: string;
  soundingText: string;
  soundingFormat: 'cm1' | 'sharppy';
}

export interface StormCordPaletteAttachment {
  id: string;
  title: string;
  subtitle: string;
  targetVar: VisItVariable;
  recommendedMin: number;
  recommendedMax: number;
  tags: string[];
  colorTable: ColorTable;
}

export interface StormCordVideoAttachment {
  id: string;
  title: string;
  subtitle: string;
  durationSec: number;
  resolution: string;
  fps: number;
  presetType: 'supercell_classic' | 'wedge_zvort' | 'derecho_bow' | 'lp_barberpole';
  tags: string[];
  simSpecs: string;
  linkedSetupId?: string;
  linkedPaletteId?: string;
}

export interface StormCordMessage {
  id: string;
  channelId: string;
  author: string;
  role: string;
  roleColor: string;
  avatarBg: string;
  timestamp: string;
  body: string;
  attachment?: StormCordAttachment;
  paletteAttachment?: StormCordPaletteAttachment;
  videoAttachment?: StormCordVideoAttachment;
}

export interface StormCordChannel {
  id: string;
  serverId: string;
  name: string;
  topic: string;
  isChatChannel?: boolean;
  isVideoChannel?: boolean;
}

export interface StormCordServer {
  id: string;
  name: string;
  initials: string;
  accent: string;
  icon: 'stormlab' | 'vortex' | 'sounding' | 'simvids';
}

export interface LabNoteEntry {
  id: string;
  title: string;
  category: 'Run Log' | 'Sounding' | 'VisIt Recipe';
  updatedAt: string;
  pinned?: boolean;
  body: string;
  snapshotMeta?: string;
}
