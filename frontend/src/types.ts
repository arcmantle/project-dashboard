export type ProjectType = 'folder' | 'workspace' | 'ssh';

export interface EditorConfig {
  id: string;
  name: string;
  command: string;
  folderArgs: string;
  workspaceArgs: string;
  sshArgs: string;
  supportsSsh: boolean;
}

export interface ProjectGroup {
  id: string;
  name: string;
  collapsed: boolean;
  order: number;
}

export interface ProjectView {
  id: string;
  groupId: string;
  name: string;
  type: ProjectType;
  path: string;
  sshHost: string | null;
  color: string;
  editorId: string | null;
  order: number;
  isGitRepo: boolean;
  gitBranch: string | null;
  exists: boolean;
}

export interface DashboardResponse {
  defaultEditorId: string;
  editors: EditorConfig[];
  groups: ProjectGroup[];
  projects: ProjectView[];
  storePath: string;
}

export interface FileSystemEntry {
  name: string;
  fullPath: string;
  isDirectory: boolean;
  isWorkspaceFile: boolean;
  isGitRepo: boolean;
}

export interface FileSystemListResponse {
  currentPath: string;
  parentPath: string | null;
  homePath: string;
  entries: FileSystemEntry[];
}

export interface SshHostEntry {
  alias: string;
  hostName: string | null;
  user: string | null;
}

export const ACCENT_COLORS = [
  '#d6ad4f',
  '#60a5fa',
  '#6ee7a8',
  '#fb923c',
  '#ff9b91',
  '#c084fc',
  '#f472b6',
  '#38bdf8'
];
