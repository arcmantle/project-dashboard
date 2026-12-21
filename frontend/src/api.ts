import type {
  DashboardResponse,
  EditorConfig,
  FileSystemListResponse,
  ProjectGroup,
  ProjectType,
  ProjectView,
  SshHostEntry
} from './types';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.error || `Request failed (${response.status})`) as Error & {
      fallbackUri?: string;
    };
    err.fallbackUri = data.fallbackUri;
    throw err;
  }

  return data as T;
}

export const api = {
  getDashboard: () => request<DashboardResponse>('/api/dashboard'),

  createGroup: (name: string) =>
    request<ProjectGroup>('/api/groups', {
      method: 'POST',
      body: JSON.stringify({ name })
    }),

  updateGroup: (id: string, patch: Partial<Pick<ProjectGroup, 'name' | 'collapsed' | 'order'>>) =>
    request<ProjectGroup>(`/api/groups/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(patch)
    }),

  deleteGroup: (id: string) =>
    request<void>(`/api/groups/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }),

  reorderGroups: (groupIds: string[]) =>
    request<ProjectGroup[]>('/api/groups/reorder', {
      method: 'PUT',
      body: JSON.stringify({ groupIds })
    }),

  reorderProjects: (groups: Array<{ groupId: string; projectIds: string[] }>) =>
    request<void>('/api/projects/reorder', {
      method: 'PUT',
      body: JSON.stringify({ groups })
    }),

  createProject: (payload: {
    groupId: string;
    name: string;
    type: ProjectType;
    path: string;
    sshHost?: string | null;
    color?: string;
    editorId?: string | null;
  }) =>
    request<ProjectView>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  updateProject: (
    id: string,
    patch: Partial<{
      groupId: string;
      name: string;
      type: ProjectType;
      path: string;
      sshHost: string | null;
      color: string;
      editorId: string | null;
      order: number;
    }>
  ) =>
    request<ProjectView>(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(patch)
    }),

  deleteProject: (id: string) =>
    request<void>(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }),

  openProject: (id: string, editorId?: string | null) =>
    request<{ opened: boolean; editor: string; project: string }>(
      `/api/projects/${encodeURIComponent(id)}/open`,
      {
        method: 'POST',
        body: JSON.stringify({ editorId: editorId || null })
      }
    ),

  updateSettings: (payload: { defaultEditorId?: string; editors?: EditorConfig[] }) =>
    request<{ defaultEditorId: string; editors: EditorConfig[] }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),

  listFs: (path: string | null, mode: 'folder' | 'file') => {
    const params = new URLSearchParams({ mode });
    if (path) {
      params.set('path', path);
    }
    return request<FileSystemListResponse>(`/api/fs/list?${params.toString()}`);
  },

  listSshHosts: () => request<SshHostEntry[]>('/api/ssh/hosts')
};
