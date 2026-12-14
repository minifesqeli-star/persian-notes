import { api } from './client';
import type { DesignConstraints, NoteDesign } from '@/types';

export interface ThemeInput {
  name: string;
  description: string;
  design: NoteDesign;
  includeText?: boolean;
  constraints?: DesignConstraints;
}

export interface DesignTheme extends ThemeInput {
  _id: string;
  version: number;
  schemaVersion: number;
  compatible?: boolean;
  basedOnPreset?: string;
  updatedAt: string;
}
const path = '/design-themes';
type Result = { theme: DesignTheme };
export interface UndoTheme { noteId:string; backupId:string; revision:number }
export const themeApi = {
  apply: (theme:DesignTheme, data:{noteId:string;revision:number;paths:string[];full:boolean;positions?:{x:number;y:number}[]}) =>
    api<Omit<UndoTheme,'noteId'>>(path+'/'+theme._id+'/apply',{method:'POST',body:{...data,version:theme.version}}),
  undo: (body:UndoTheme) => api<void>(path+'/undo',{method:'POST',body}),
  list: () => api<{ themes: DesignTheme[] }>(path),
  create: (body: ThemeInput) => api<Result>(path, { method: 'POST', body }),
  update: (theme: DesignTheme, patch: ThemeInput | Pick<ThemeInput,'name' | 'description'>) =>
    api<Result>(path + '/' + theme._id, { method: 'PATCH', body: { ...patch, version: theme.version } }),
  copy: (theme: DesignTheme, name: string) => api<Result>(path + '/' + theme._id + '/duplicate',
    { method: 'POST', body: { name, version: theme.version } }),
  history: (t:DesignTheme) => api<{history:DesignTheme[]}>(path + '/' + t._id + '/history'),
  restore: (t:DesignTheme, restoreVersion:number) => api<Result>(path + '/' + t._id + '/restore',
    { method:'POST',body:{version:t.version,restoreVersion} }),
  remove: (theme: DesignTheme) => api<void>(path + '/' + theme._id,
    { method: 'DELETE', body: { version: theme.version } }),
};
