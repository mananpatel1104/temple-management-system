import { verifiedAuthPreview } from '@config/env';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { ModuleKey, RoleKey } from '@modules/roles-permissions/types/roles.types';
import { authorizationService } from '@modules/roles-permissions/services/authorizationService';
import { authService } from '../services/authService';
import type {
  EditorLoginRequest,
  EditorSession,
  RegisterRequest,
  StoredMember,
} from '../types/auth.types';

interface AuthContextValue {
  /** The registered devotee identity (null until FR-AUTH-003/004/005 registration completes). */
  member: StoredMember | null;
  /** The active PIN-authenticated editor session, if any (FR-AUTH-007). */
  editorSession: EditorSession | null;
  /** True once legacy registration is complete — gates personal/editor routes. */
  isRegistered: boolean;
  /** True while an editor is currently PIN-authenticated ("Editor Mode"). */
  isEditorMode: boolean;
  /** The effective UI role: editor session role, ordinary devotee, or null for guests. Never trust the role stored in a local member record. */
  effectiveRole: RoleKey | null;
  activateNotifications: (memberId: string, code: string) => Promise<StoredMember>;
  register: (request: RegisterRequest) => Promise<StoredMember>;
  loginEditor: (request: EditorLoginRequest) => Promise<EditorSession>;
  exitEditorMode: () => void;
  logout: () => void;
  hasPermission: (moduleKey: ModuleKey, action: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [member, setMember] = useState<StoredMember | null>(() =>
    authService.getStoredMember(),
  );
  const [editorSession, setEditorSession] = useState<EditorSession | null>(() =>
    authService.getStoredMember() ? authService.getEditorSession() : null,
  );

  const register = useCallback(async (request: RegisterRequest) => {
    const stored = await authService.register(request);
    setEditorSession(null);
    setMember(stored);
    return stored;
  }, []);

  const activateNotifications = useCallback(async (memberId: string, code: string) => {
    const stored = await authService.activateNotifications(memberId, code);
    setEditorSession(null);
    setMember(stored);
    return stored;
  }, []);

  const loginEditor = useCallback(async (request: EditorLoginRequest) => {
    const session = await authService.loginEditor(request);
    setEditorSession(session);
    return session;
  }, []);

  const exitEditorMode = useCallback(() => {
    authService.exitEditorMode();
    setEditorSession(null);
  }, []);

  const logout = useCallback(() => {
    authService.logout();
    setEditorSession(null);
    setMember(null);
  }, []);

  // Expire privileged in-memory UI and encrypted editor snapshots as well as local sessions.
  useEffect(() => {
    if (!editorSession) return;
    const check = () => {
      if (Date.parse(editorSession.expiresAt) <= Date.now()) exitEditorMode();
    };
    const timer = window.setTimeout(check, Math.max(0, Date.parse(editorSession.expiresAt) - Date.now()));
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [editorSession, exitEditorMode]);

  useEffect(() => {
    if (verifiedAuthPreview) {
      authService.logout();
      return;
    }
    const sync = (event: StorageEvent) => {
      if (event.key === null || event.key === 'ssm.member' || event.key === 'ssm.editorSession') {
        const currentMember = authService.getStoredMember();
        setMember(currentMember);
        setEditorSession(currentMember ? authService.getEditorSession() : null);
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  const effectiveRole: RoleKey | null = editorSession?.role ?? (member ? 'devotee' : null);

  const hasPermission = useCallback(
    (moduleKey: ModuleKey, action: string) =>
      authorizationService.can(effectiveRole, moduleKey, action),
    [effectiveRole],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      member,
      editorSession,
      isRegistered: member !== null,
      isEditorMode: editorSession !== null,
      effectiveRole,
      register,
      activateNotifications,
      loginEditor,
      exitEditorMode,
      logout,
      hasPermission,
    }),
    [member, editorSession, effectiveRole, register, activateNotifications, loginEditor, exitEditorMode, logout, hasPermission],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// Context providers intentionally co-locate their consumer hook.
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
